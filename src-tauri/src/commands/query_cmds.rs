use crate::application::query_service::QueryService;
use crate::domain::error::AppError;
use crate::domain::execution_plan::ExecutionPlan;
use crate::domain::query::QueryResult;
use crate::models::api_models::{ExecuteQueryPayload, ExecuteScanPayload, GetItemPayload};
use crate::models::dynamodb_value::DynamoValue;
use std::collections::HashMap;
use tauri::{command, State};

#[command]
pub async fn plan_query(
    profile: String,
    region: String,
    table_name: String,
    expression: Option<String>,
    limit: Option<u32>,
    index_name: Option<String>,
    query_service: State<'_, QueryService>,
) -> Result<ExecutionPlan, AppError> {
    query_service
        .plan_query(
            &profile,
            &region,
            &table_name,
            expression.as_deref(),
            limit,
            index_name.as_deref(),
        )
        .await
}

#[command]
pub async fn execute_query(
    payload: ExecuteQueryPayload,
    query_service: State<'_, QueryService>,
) -> Result<QueryResult, AppError> {
    query_service
        .execute_planned_operation(
            &payload.connection_profile,
            &payload.region,
            &payload.table_name,
            payload.expression.as_deref(),
            payload.limit,
            payload.index_name.as_deref(),
            payload.exclusive_start_key,
            payload.consistent_read,
            payload.scan_index_forward,
        )
        .await
}

#[command]
pub async fn execute_scan(
    payload: ExecuteScanPayload,
    query_service: State<'_, QueryService>,
) -> Result<QueryResult, AppError> {
    query_service
        .execute_planned_operation(
            &payload.connection_profile,
            &payload.region,
            &payload.table_name,
            payload.filter_expression.as_deref(),
            payload.limit,
            payload.index_name.as_deref(),
            payload.exclusive_start_key,
            payload.consistent_read,
            None,
        )
        .await
}

#[command]
pub async fn get_item(
    payload: GetItemPayload,
    _query_service: State<'_, QueryService>,
) -> Result<Option<HashMap<String, DynamoValue>>, AppError> {
    crate::infrastructure::aws::dynamodb::DynamoDbClientWrapper::get_item(
        &payload.connection_profile,
        &payload.region,
        &payload.table_name,
        &payload.key,
        payload.consistent_read,
    )
    .await
}
