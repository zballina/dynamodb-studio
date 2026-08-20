use crate::application::operation_registry::OperationRegistry;
use crate::application::table_service::TableService;
use crate::domain::error::AppError;
use crate::domain::execution_plan::{ExecutionPlan, OperationType};
use crate::domain::operation::{OperationProgress, OperationStatus};
use crate::domain::query::QueryResult;
use crate::infrastructure::aws::dynamodb::DynamoDbClientWrapper;
use crate::models::dynamodb_value::DynamoValue;
use crate::query_parser::planner::{QueryPlanner, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, MIN_PAGE_SIZE};
use std::collections::HashMap;
use std::time::Instant;
use tauri::{AppHandle, Emitter};

#[derive(Clone)]
pub struct QueryService {
    table_service: TableService,
    operation_registry: OperationRegistry,
}

impl QueryService {
    pub fn new(table_service: TableService, operation_registry: OperationRegistry) -> Self {
        Self {
            table_service,
            operation_registry,
        }
    }

    pub async fn plan_query(
        &self,
        profile: &str,
        region: &str,
        table_name: &str,
        expression: Option<&str>,
        limit: Option<u32>,
        index_name: Option<&str>,
    ) -> Result<ExecutionPlan, AppError> {
        let metadata = self
            .table_service
            .get_table_metadata(profile, region, table_name, false)
            .await?;

        let planner = QueryPlanner::new(&metadata);
        planner.plan(expression, limit, index_name)
    }

    pub async fn execute_planned_operation(
        &self,
        profile: &str,
        region: &str,
        table_name: &str,
        expression: Option<&str>,
        limit: u32,
        index_name: Option<&str>,
        exclusive_start_key: Option<HashMap<String, DynamoValue>>,
        consistent_read: Option<bool>,
        scan_index_forward: Option<bool>,
    ) -> Result<QueryResult, AppError> {
        // Enforce safety limit invariant
        if limit == 0 {
            return Err(AppError::ValidationError {
                field: Some("limit".to_string()),
                message: "Query/Scan limit cannot be 0. A positive finite limit is mandatory.".to_string(),
            });
        }
        let safe_limit = limit.clamp(MIN_PAGE_SIZE, MAX_PAGE_SIZE);

        let plan = self
            .plan_query(profile, region, table_name, expression, Some(safe_limit), index_name)
            .await?;

        match plan.operation_type {
            OperationType::GetItem => {
                if let Some(key_analysis) = &plan.key_schema {
                    let mut key_map = HashMap::new();
                    if let Some(pk_val) = &key_analysis.partition_key_value {
                        key_map.insert(key_analysis.partition_key_name.clone(), pk_val.clone());
                    }
                    if let (Some(sk_name), Some(sk_val)) = (&key_analysis.sort_key_name, &key_analysis.sort_key_value) {
                        key_map.insert(sk_name.clone(), sk_val.clone());
                    }

                    let start_time = Instant::now();
                    let item_opt = DynamoDbClientWrapper::get_item(profile, region, table_name, &key_map, consistent_read).await?;
                    let elapsed = start_time.elapsed().as_millis() as u64;

                    let items = match item_opt {
                        Some(item) => vec![item],
                        None => Vec::new(),
                    };

                    let count = items.len() as i32;
                    return Ok(QueryResult {
                        items,
                        count,
                        scanned_count: count,
                        last_evaluated_key: None,
                        consumed_capacity: None,
                        execution_time_ms: elapsed,
                    });
                }

                // Fallback to query if key condition wasn't fully extractable
                DynamoDbClientWrapper::execute_query(
                    profile,
                    region,
                    table_name,
                    plan.index_name.as_deref(),
                    plan.key_condition_expression.as_deref().unwrap_or(""),
                    plan.filter_expression.as_deref(),
                    &plan.expression_attribute_names,
                    &plan.expression_attribute_values,
                    safe_limit,
                    exclusive_start_key.as_ref(),
                    consistent_read,
                    scan_index_forward,
                ).await
            }
            OperationType::Query => {
                let key_cond = plan.key_condition_expression.as_deref().unwrap_or("");
                DynamoDbClientWrapper::execute_query(
                    profile,
                    region,
                    table_name,
                    plan.index_name.as_deref(),
                    key_cond,
                    plan.filter_expression.as_deref(),
                    &plan.expression_attribute_names,
                    &plan.expression_attribute_values,
                    safe_limit,
                    exclusive_start_key.as_ref(),
                    consistent_read,
                    scan_index_forward,
                ).await
            }
            OperationType::Scan | OperationType::FullScan => {
                DynamoDbClientWrapper::execute_scan(
                    profile,
                    region,
                    table_name,
                    plan.index_name.as_deref(),
                    plan.filter_expression.as_deref(),
                    &plan.expression_attribute_names,
                    &plan.expression_attribute_values,
                    safe_limit,
                    exclusive_start_key.as_ref(),
                    consistent_read,
                ).await
            }
        }
    }

    pub async fn execute_full_scan_background(
        &self,
        app: AppHandle,
        operation_id: String,
        profile: String,
        region: String,
        table_name: String,
        page_size: u32,
        filter_expression: Option<String>,
    ) -> Result<Vec<HashMap<String, DynamoValue>>, AppError> {
        let safe_page_size = if page_size == 0 { DEFAULT_PAGE_SIZE } else { page_size.clamp(MIN_PAGE_SIZE, MAX_PAGE_SIZE) };

        let token = self.operation_registry.register(&operation_id).await;
        let start_time = Instant::now();

        let mut all_items = Vec::new();
        let mut last_key = None;
        let mut pages_count = 0u64;
        let mut total_capacity = 0.0f64;

        let plan = self
            .plan_query(&profile, &region, &table_name, filter_expression.as_deref(), Some(safe_page_size), None)
            .await?;

        loop {
            // Check cancellation before next page fetch
            if token.is_cancelled() {
                let progress = OperationProgress {
                    operation_id: operation_id.clone(),
                    operation_type: "FullScan".to_string(),
                    table_name: table_name.clone(),
                    status: OperationStatus::Cancelled,
                    items_processed: all_items.len() as u64,
                    pages_processed: pages_count,
                    total_items_estimated: None,
                    consumed_capacity: total_capacity,
                    elapsed_time_ms: start_time.elapsed().as_millis() as u64,
                    message: Some("Operation was cancelled by user".to_string()),
                    error: None,
                };
                let _ = app.emit("operation-progress", &progress);
                self.operation_registry.unregister(&operation_id).await;
                return Err(AppError::Cancelled { operation_id });
            }

            let result = DynamoDbClientWrapper::execute_scan(
                &profile,
                &region,
                &table_name,
                None,
                plan.filter_expression.as_deref(),
                &plan.expression_attribute_names,
                &plan.expression_attribute_values,
                safe_page_size,
                last_key.as_ref(),
                None,
            ).await?;

            pages_count += 1;
            all_items.extend(result.items);

            if let Some(cap) = result.consumed_capacity {
                if let Some(cu) = cap.capacity_units {
                    total_capacity += cu;
                }
            }

            let has_more = result.last_evaluated_key.is_some();
            last_key = result.last_evaluated_key;

            let progress = OperationProgress {
                operation_id: operation_id.clone(),
                operation_type: "FullScan".to_string(),
                table_name: table_name.clone(),
                status: if has_more { OperationStatus::Running } else { OperationStatus::Completed },
                items_processed: all_items.len() as u64,
                pages_processed: pages_count,
                total_items_estimated: None,
                consumed_capacity: total_capacity,
                elapsed_time_ms: start_time.elapsed().as_millis() as u64,
                message: if has_more {
                    Some(format!("Fetched page {}, {} total items read so far...", pages_count, all_items.len()))
                } else {
                    Some(format!("FullScan finished: {} items read across {} pages.", all_items.len(), pages_count))
                },
                error: None,
            };

            let _ = app.emit("operation-progress", &progress);

            if !has_more {
                break;
            }
        }

        self.operation_registry.unregister(&operation_id).await;
        Ok(all_items)
    }
}
