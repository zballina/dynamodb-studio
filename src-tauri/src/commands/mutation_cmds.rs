use crate::application::mutation_service::MutationService;
use crate::domain::error::AppError;
use crate::models::api_models::{BatchWritePayload, DeleteItemPayload, PutItemPayload, UpdateItemPayload};
use tauri::{command, State};

#[command]
pub async fn put_item(
    payload: PutItemPayload,
    mutation_service: State<'_, MutationService>,
) -> Result<(), AppError> {
    mutation_service
        .put_item(
            &payload.connection_profile,
            &payload.region,
            &payload.table_name,
            &payload.item,
            payload.condition_expression.as_deref(),
        )
        .await
}

#[command]
pub async fn update_item(
    payload: UpdateItemPayload,
    mutation_service: State<'_, MutationService>,
) -> Result<(), AppError> {
    mutation_service
        .update_item(
            &payload.connection_profile,
            &payload.region,
            &payload.table_name,
            &payload.key,
            &payload.update_expression,
            payload.condition_expression.as_deref(),
            payload.expression_attribute_names.as_ref(),
            payload.expression_attribute_values.as_ref(),
        )
        .await
}

#[command]
pub async fn delete_item(
    payload: DeleteItemPayload,
    mutation_service: State<'_, MutationService>,
) -> Result<(), AppError> {
    mutation_service
        .delete_item(
            &payload.connection_profile,
            &payload.region,
            &payload.table_name,
            &payload.key,
            payload.condition_expression.as_deref(),
        )
        .await
}

#[command]
pub async fn batch_write(
    payload: BatchWritePayload,
    mutation_service: State<'_, MutationService>,
) -> Result<usize, AppError> {
    mutation_service
        .batch_write(
            &payload.connection_profile,
            &payload.region,
            &payload.table_name,
            &payload.put_items,
            &payload.delete_keys,
        )
        .await
}
