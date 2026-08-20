use super::alias_builder::AliasBuilder;
use super::ast::Expr;
use super::parser::Parser;
use super::semantic_analyzer::SemanticAnalyzer;
use crate::domain::error::AppError;
use crate::domain::execution_plan::{ExecutionPlan, KeyConditionAnalysis, OperationType};
use crate::metadata::table_metadata::TableMetadata;
use std::collections::HashMap;

pub const MIN_PAGE_SIZE: u32 = 1;
pub const DEFAULT_PAGE_SIZE: u32 = 50;
pub const MAX_PAGE_SIZE: u32 = 500;

pub struct QueryPlanner<'a> {
    metadata: &'a TableMetadata,
}

impl<'a> QueryPlanner<'a> {
    pub fn new(metadata: &'a TableMetadata) -> Self {
        Self { metadata }
    }

    /// Plans the query/scan operation from raw expression string and requested limit
    pub fn plan(
        &self,
        expression_str: Option<&str>,
        requested_limit: Option<u32>,
        explicit_index: Option<&str>,
    ) -> Result<ExecutionPlan, AppError> {
        // Enforce limit rules
        let limit = match requested_limit {
            Some(0) => {
                return Err(AppError::ValidationError {
                    field: Some("limit".to_string()),
                    message: "Query/Scan limit cannot be 0. A positive finite limit is mandatory.".to_string(),
                });
            }
            Some(l) => l.clamp(MIN_PAGE_SIZE, MAX_PAGE_SIZE),
            None => DEFAULT_PAGE_SIZE,
        };

        // If no expression provided, this is a plain Scan with Limit
        let raw_expr = match expression_str {
            Some(s) if !s.trim().is_empty() => s.trim(),
            _ => {
                return Ok(ExecutionPlan {
                    operation_type: OperationType::Scan,
                    table_name: self.metadata.table_name.clone(),
                    index_name: explicit_index.map(String::from),
                    key_condition_expression: None,
                    filter_expression: None,
                    projection_expression: None,
                    expression_attribute_names: HashMap::new(),
                    expression_attribute_values: HashMap::new(),
                    key_schema: None,
                    limit,
                    reasons: vec![
                        "No search expression provided: defaulting to first page Scan.".to_string(),
                        format!("Applied safety limit of {} items.", limit),
                    ],
                    warnings: vec![
                        "Executing Scan operation. DynamoDB will evaluate table records up to page limit.".to_string(),
                    ],
                    is_scan: true,
                    scan_requires_confirmation: false,
                    estimated_cost_warning: self.metadata.table_size_bytes.map(|s| s > 50_000_000).unwrap_or(false),
                });
            }
        };

        // Parse expression into AST
        let ast = Parser::parse_from_str(raw_expr)?;

        // Run Semantic Analysis
        let analyzer = SemanticAnalyzer::new(self.metadata);
        let analysis = analyzer.analyze(&ast)?;

        let mut alias_builder = AliasBuilder::new();

        if analysis.is_query_eligible {
            // Build KeyConditionExpression
            let key_exprs: Vec<Expr> = analysis.key_clauses.iter().map(|c| c.original_expr.clone()).collect();
            let combined_key_ast = if key_exprs.len() == 1 {
                key_exprs[0].clone()
            } else {
                let mut iter = key_exprs.into_iter();
                let first = iter.next().unwrap();
                iter.fold(first, |acc, next| Expr::And(Box::new(acc), Box::new(next)))
            };

            let key_condition_str = alias_builder.build_aliased_expression(&combined_key_ast);

            // Build FilterExpression (if any non-key clauses remain)
            let filter_expression_str = if !analysis.filter_exprs.is_empty() {
                let combined_filter_ast = if analysis.filter_exprs.len() == 1 {
                    analysis.filter_exprs[0].clone()
                } else {
                    let mut iter = analysis.filter_exprs.clone().into_iter();
                    let first = iter.next().unwrap();
                    iter.fold(first, |acc, next| Expr::And(Box::new(acc), Box::new(next)))
                };
                Some(alias_builder.build_aliased_expression(&combined_filter_ast))
            } else {
                None
            };

            let (names, values) = alias_builder.into_parts();

            let pk_clause = analysis.key_clauses.iter().find(|c| c.operator == "=");
            let sk_clause = analysis.key_clauses.iter().find(|c| c.operator != "=" || c.attribute_name != pk_clause.map(|p| p.attribute_name.as_str()).unwrap_or(""));

            let key_analysis = KeyConditionAnalysis {
                partition_key_name: analysis.matched_partition_key.clone().unwrap_or_default(),
                partition_key_value: pk_clause.and_then(|p| p.value.clone()),
                sort_key_name: analysis.matched_sort_key.clone(),
                sort_key_operator: sk_clause.map(|s| s.operator.clone()),
                sort_key_value: sk_clause.and_then(|s| s.value.clone()),
                sort_key_value2: sk_clause.and_then(|s| s.value2.clone()),
            };

            let op_type = if analysis.is_get_item_eligible && explicit_index.is_none() {
                OperationType::GetItem
            } else {
                OperationType::Query
            };

            Ok(ExecutionPlan {
                operation_type: op_type,
                table_name: self.metadata.table_name.clone(),
                index_name: analysis.matched_index_name.or_else(|| explicit_index.map(String::from)),
                key_condition_expression: Some(key_condition_str),
                filter_expression: filter_expression_str,
                projection_expression: None,
                expression_attribute_names: names,
                expression_attribute_values: values,
                key_schema: Some(key_analysis),
                limit,
                reasons: analysis.reasons,
                warnings: analysis.warnings,
                is_scan: false,
                scan_requires_confirmation: false,
                estimated_cost_warning: false,
            })
        } else {
            // Build Scan with FilterExpression
            let filter_expression_str = if !analysis.filter_exprs.is_empty() {
                let combined_filter_ast = if analysis.filter_exprs.len() == 1 {
                    analysis.filter_exprs[0].clone()
                } else {
                    let mut iter = analysis.filter_exprs.clone().into_iter();
                    let first = iter.next().unwrap();
                    iter.fold(first, |acc, next| Expr::And(Box::new(acc), Box::new(next)))
                };
                Some(alias_builder.build_aliased_expression(&combined_filter_ast))
            } else {
                None
            };

            let (names, values) = alias_builder.into_parts();

            Ok(ExecutionPlan {
                operation_type: OperationType::Scan,
                table_name: self.metadata.table_name.clone(),
                index_name: explicit_index.map(String::from),
                key_condition_expression: None,
                filter_expression: filter_expression_str,
                projection_expression: None,
                expression_attribute_names: names,
                expression_attribute_values: values,
                key_schema: None,
                limit,
                reasons: analysis.reasons,
                warnings: analysis.warnings,
                is_scan: true,
                scan_requires_confirmation: true,
                estimated_cost_warning: self.metadata.table_size_bytes.map(|s| s > 50_000_000).unwrap_or(false),
            })
        }
    }
}
