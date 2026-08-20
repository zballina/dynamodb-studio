use super::ast::{ComparisonOp, Expr, PathSegment};
use super::function_registry::FunctionRegistry;
use crate::domain::error::AppError;
use crate::metadata::table_metadata::TableMetadata;
use crate::models::dynamodb_value::DynamoValue;

#[derive(Debug, Clone)]
pub struct KeyClause {
    pub attribute_name: String,
    pub operator: String,
    pub value: Option<DynamoValue>,
    pub value2: Option<DynamoValue>, // for BETWEEN
    pub original_expr: Expr,
}

#[derive(Debug, Clone)]
pub struct SemanticAnalysis {
    pub key_clauses: Vec<KeyClause>,
    pub filter_exprs: Vec<Expr>,
    pub matched_partition_key: Option<String>,
    pub matched_sort_key: Option<String>,
    pub matched_index_name: Option<String>,
    pub matched_index_type: Option<String>, // "GSI", "LSI"
    pub is_query_eligible: bool,
    pub is_get_item_eligible: bool,
    pub reasons: Vec<String>,
    pub warnings: Vec<String>,
}

pub struct SemanticAnalyzer<'a> {
    metadata: &'a TableMetadata,
}

impl<'a> SemanticAnalyzer<'a> {
    pub fn new(metadata: &'a TableMetadata) -> Self {
        Self { metadata }
    }

    pub fn analyze(&self, expr: &Expr) -> Result<SemanticAnalysis, AppError> {
        let mut reasons = Vec::new();
        let mut warnings = Vec::new();

        // 1. Flatten top-level AND conjunctions
        let mut conjunctions = Vec::new();
        self.flatten_and(expr, &mut conjunctions);

        // 2. Validate all function calls inside AST
        self.validate_functions(expr)?;

        // 3. Extract key candidate clauses
        let mut key_clauses = Vec::new();
        let mut filter_exprs = Vec::new();

        for conj in conjunctions {
            if let Some(clause) = self.extract_key_clause(&conj) {
                key_clauses.push(clause);
            } else {
                filter_exprs.push(conj);
            }
        }

        // 4. Try matching Base Table Primary Key
        let pk_name = &self.metadata.partition_key;
        let sk_name = self.metadata.sort_key.as_deref();

        let pk_clause_idx = key_clauses.iter().position(|c| c.attribute_name == *pk_name && c.operator == "=");
        let sk_clause_idx = sk_name.and_then(|sk| key_clauses.iter().position(|c| c.attribute_name == sk));

        if let Some(pk_idx) = pk_clause_idx {
            let pk = &key_clauses[pk_idx];
            reasons.push(format!("✓ Partition key '{}' equality condition detected", pk.attribute_name));

            let matched_sk = if let Some(sk_idx) = sk_clause_idx {
                let sk = &key_clauses[sk_idx];
                reasons.push(format!("✓ Sort key '{}' condition ('{}') detected", sk.attribute_name, sk.operator));
                Some(sk.attribute_name.clone())
            } else {
                if let Some(sk) = sk_name {
                    reasons.push(format!("ℹ Sort key '{}' not specified in key condition (Query will fetch matching partition items)", sk));
                }
                None
            };

            let is_get_item = if sk_name.is_some() {
                sk_clause_idx.map(|idx| key_clauses[idx].operator == "=" && key_clauses[idx].value.is_some()).unwrap_or(false) && pk.value.is_some() && filter_exprs.is_empty()
            } else {
                pk.value.is_some() && filter_exprs.is_empty()
            };

            return Ok(SemanticAnalysis {
                key_clauses,
                filter_exprs,
                matched_partition_key: Some(pk_name.clone()),
                matched_sort_key: matched_sk,
                matched_index_name: None,
                matched_index_type: None,
                is_query_eligible: true,
                is_get_item_eligible: is_get_item,
                reasons,
                warnings,
            });
        }

        // 5. Try matching GSIs
        for gsi in &self.metadata.global_secondary_indexes {
            let gsi_pk = &gsi.partition_key;
            let gsi_sk = gsi.sort_key.as_deref();

            let pk_idx_opt = key_clauses.iter().position(|c| c.attribute_name == *gsi_pk && c.operator == "=");
            let sk_idx_opt = gsi_sk.and_then(|sk| key_clauses.iter().position(|c| c.attribute_name == sk));

            if let Some(pk_idx) = pk_idx_opt {
                let pk = &key_clauses[pk_idx];
                reasons.push(format!("✓ GSI '{}' partition key '{}' equality condition detected", gsi.index_name, pk.attribute_name));
                let matched_sk = if let Some(sk_idx) = sk_idx_opt {
                    let sk = &key_clauses[sk_idx];
                    reasons.push(format!("✓ GSI '{}' sort key '{}' condition ('{}') detected", gsi.index_name, sk.attribute_name, sk.operator));
                    Some(sk.attribute_name.clone())
                } else {
                    None
                };

                return Ok(SemanticAnalysis {
                    key_clauses,
                    filter_exprs,
                    matched_partition_key: Some(gsi_pk.clone()),
                    matched_sort_key: matched_sk,
                    matched_index_name: Some(gsi.index_name.clone()),
                    matched_index_type: Some("GSI".to_string()),
                    is_query_eligible: true,
                    is_get_item_eligible: false,
                    reasons,
                    warnings,
                });
            }
        }

        // 6. No valid partition key equality found -> Fallback to Scan
        reasons.push(format!("✗ No equality condition found for table partition key '{}' or any GSI", pk_name));
        warnings.push("This expression cannot be executed as a Query. A Scan operation will be performed instead.".to_string());

        // In Scan, all clauses are part of FilterExpression
        let mut all_filters = filter_exprs;
        for kc in key_clauses.iter() {
            all_filters.push(kc.original_expr.clone());
        }

        Ok(SemanticAnalysis {
            key_clauses,
            filter_exprs: all_filters,
            matched_partition_key: None,
            matched_sort_key: None,
            matched_index_name: None,
            matched_index_type: None,
            is_query_eligible: false,
            is_get_item_eligible: false,
            reasons,
            warnings,
        })
    }

    fn flatten_and(&self, expr: &Expr, list: &mut Vec<Expr>) {
        match expr {
            Expr::And(left, right) => {
                self.flatten_and(left, list);
                self.flatten_and(right, list);
            }
            other => list.push(other.clone()),
        }
    }

    fn validate_functions(&self, expr: &Expr) -> Result<(), AppError> {
        match expr {
            Expr::FunctionCall { name, args } => {
                if let Some(doc) = FunctionRegistry::find(name) {
                    if args.len() < doc.min_args || args.len() > doc.max_args {
                        return Err(AppError::ValidationError {
                            field: Some(name.clone()),
                            message: format!(
                                "Function '{}' expects between {} and {} arguments, but got {}",
                                name, doc.min_args, doc.max_args, args.len()
                            ),
                        });
                    }
                } else {
                    return Err(AppError::ValidationError {
                        field: Some(name.clone()),
                        message: format!("Unknown function '{}' in DynamoDB expression", name),
                    });
                }
                for arg in args {
                    self.validate_functions(arg)?;
                }
                Ok(())
            }
            Expr::And(l, r) | Expr::Or(l, r) => {
                self.validate_functions(l)?;
                self.validate_functions(r)?;
                Ok(())
            }
            Expr::Not(inner) => self.validate_functions(inner),
            Expr::Comparison { left, right, .. } => {
                self.validate_functions(left)?;
                self.validate_functions(right)?;
                Ok(())
            }
            Expr::Between { expr, low, high } => {
                self.validate_functions(expr)?;
                self.validate_functions(low)?;
                self.validate_functions(high)?;
                Ok(())
            }
            Expr::In { expr, list } => {
                self.validate_functions(expr)?;
                for item in list {
                    self.validate_functions(item)?;
                }
                Ok(())
            }
            _ => Ok(()),
        }
    }

    fn extract_key_clause(&self, expr: &Expr) -> Option<KeyClause> {
        match expr {
            Expr::Comparison { left, op, right } => {
                let left_attr = self.extract_attribute_name(left);
                let right_attr = self.extract_attribute_name(right);

                if let Some(attr) = left_attr {
                    let val = self.extract_literal_value(right);
                    return Some(KeyClause {
                        attribute_name: attr,
                        operator: op.as_str().to_string(),
                        value: val,
                        value2: None,
                        original_expr: expr.clone(),
                    });
                } else if let Some(attr) = right_attr {
                    let val = self.extract_literal_value(left);
                    // Flip op if attribute is on the right side
                    let flipped_op = match op {
                        ComparisonOp::Eq => "=",
                        ComparisonOp::Neq => "<>",
                        ComparisonOp::Lt => ">",
                        ComparisonOp::Lte => ">=",
                        ComparisonOp::Gt => "<",
                        ComparisonOp::Gte => "<=",
                    };
                    return Some(KeyClause {
                        attribute_name: attr,
                        operator: flipped_op.to_string(),
                        value: val,
                        value2: None,
                        original_expr: expr.clone(),
                    });
                }
                None
            }
            Expr::Between { expr: target, low, high } => {
                if let Some(attr) = self.extract_attribute_name(target) {
                    let low_val = self.extract_literal_value(low);
                    let high_val = self.extract_literal_value(high);
                    return Some(KeyClause {
                        attribute_name: attr,
                        operator: "BETWEEN".to_string(),
                        value: low_val,
                        value2: high_val,
                        original_expr: expr.clone(),
                    });
                }
                None
            }
            Expr::FunctionCall { name, args } if name.to_lowercase() == "begins_with" && args.len() == 2 => {
                if let Some(attr) = self.extract_attribute_name(&args[0]) {
                    let prefix_val = self.extract_literal_value(&args[1]);
                    return Some(KeyClause {
                        attribute_name: attr,
                        operator: "begins_with".to_string(),
                        value: prefix_val,
                        value2: None,
                        original_expr: expr.clone(),
                    });
                }
                None
            }
            _ => None,
        }
    }

    fn extract_attribute_name(&self, expr: &Expr) -> Option<String> {
        match expr {
            Expr::AttributePath(segments) => {
                if segments.len() == 1 {
                    if let PathSegment::Attribute(attr) = &segments[0] {
                        return Some(attr.clone());
                    }
                }
                None
            }
            _ => None,
        }
    }

    fn extract_literal_value(&self, expr: &Expr) -> Option<DynamoValue> {
        match expr {
            Expr::Literal(val) => Some(val.clone()),
            _ => None,
        }
    }
}
