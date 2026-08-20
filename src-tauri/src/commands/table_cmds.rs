use crate::application::operation_registry::OperationRegistry;
use crate::application::table_service::TableService;
use crate::domain::error::AppError;
use crate::domain::operation::{OperationProgress, OperationStatus};
use crate::domain::table::{
    BackupInfo, ContinuousBackupsSummary, KinesisDestinationSummary, LambdaTriggerSummary,
    S3ExportSummary, TableSummary, TagInfo,
};
use crate::infrastructure::aws::dynamodb::DynamoDbClientWrapper;
use crate::metadata::table_metadata::TableMetadata;
use crate::models::api_models::*;
use std::time::Instant;
use tauri::{command, AppHandle, Emitter, State};

#[command]
pub async fn list_tables(
    profile: String,
    region: String,
    start_table: Option<String>,
    limit: Option<i32>,
    table_service: State<'_, TableService>,
) -> Result<(Vec<TableSummary>, Option<String>), AppError> {
    table_service.list_tables(&profile, &region, start_table, limit).await
}

#[command]
pub async fn get_table_metadata(
    profile: String,
    region: String,
    table_name: String,
    force_refresh: Option<bool>,
    table_service: State<'_, TableService>,
) -> Result<TableMetadata, AppError> {
    table_service
        .get_table_metadata(&profile, &region, &table_name, force_refresh.unwrap_or(false))
        .await
}

#[command]
pub async fn refresh_table_metadata(
    profile: String,
    region: String,
    table_name: String,
    table_service: State<'_, TableService>,
) -> Result<TableMetadata, AppError> {
    table_service
        .get_table_metadata(&profile, &region, &table_name, true)
        .await
}

#[command]
pub async fn delete_table(
    payload: DeleteTablePayload,
    table_service: State<'_, TableService>,
) -> Result<(), AppError> {
    DynamoDbClientWrapper::delete_table(
        &payload.connection_profile,
        &payload.region,
        &payload.table_name,
    )
    .await?;
    table_service
        .invalidate_cache(&payload.connection_profile, &payload.region, &payload.table_name)
        .await;
    Ok(())
}

#[command]
pub async fn update_billing_mode(
    payload: UpdateBillingModePayload,
    table_service: State<'_, TableService>,
) -> Result<(), AppError> {
    DynamoDbClientWrapper::update_billing_mode(
        &payload.connection_profile,
        &payload.region,
        &payload.table_name,
        &payload.billing_mode,
        payload.read_capacity_units,
        payload.write_capacity_units,
    )
    .await?;
    table_service
        .invalidate_cache(&payload.connection_profile, &payload.region, &payload.table_name)
        .await;
    Ok(())
}

#[command]
pub async fn update_warm_throughput(
    payload: UpdateWarmThroughputPayload,
    table_service: State<'_, TableService>,
) -> Result<(), AppError> {
    DynamoDbClientWrapper::update_warm_throughput(
        &payload.connection_profile,
        &payload.region,
        &payload.table_name,
        payload.read_units_per_second,
        payload.write_units_per_second,
    )
    .await?;
    table_service
        .invalidate_cache(&payload.connection_profile, &payload.region, &payload.table_name)
        .await;
    Ok(())
}

#[command]
pub async fn update_deletion_protection(
    payload: UpdateDeletionProtectionPayload,
    table_service: State<'_, TableService>,
) -> Result<(), AppError> {
    DynamoDbClientWrapper::update_deletion_protection(
        &payload.connection_profile,
        &payload.region,
        &payload.table_name,
        payload.deletion_protection_enabled,
    )
    .await?;
    table_service
        .invalidate_cache(&payload.connection_profile, &payload.region, &payload.table_name)
        .await;
    Ok(())
}

#[command]
pub async fn update_time_to_live(
    payload: UpdateTtlPayload,
    table_service: State<'_, TableService>,
) -> Result<(), AppError> {
    DynamoDbClientWrapper::update_time_to_live(
        &payload.connection_profile,
        &payload.region,
        &payload.table_name,
        payload.enabled,
        &payload.attribute_name,
    )
    .await?;
    table_service
        .invalidate_cache(&payload.connection_profile, &payload.region, &payload.table_name)
        .await;
    Ok(())
}

#[command]
pub async fn list_tags(
    profile: String,
    region: String,
    resource_arn: String,
) -> Result<Vec<TagInfo>, AppError> {
    DynamoDbClientWrapper::list_tags_of_resource(&profile, &region, &resource_arn).await
}

#[command]
pub async fn tag_resource(payload: TagResourcePayload) -> Result<(), AppError> {
    DynamoDbClientWrapper::tag_resource(
        &payload.connection_profile,
        &payload.region,
        &payload.resource_arn,
        &payload.tags,
    )
    .await
}

#[command]
pub async fn untag_resource(payload: UntagResourcePayload) -> Result<(), AppError> {
    DynamoDbClientWrapper::untag_resource(
        &payload.connection_profile,
        &payload.region,
        &payload.resource_arn,
        &payload.tag_keys,
    )
    .await
}

#[command]
pub async fn create_gsi(
    payload: CreateGsiPayload,
    table_service: State<'_, TableService>,
) -> Result<(), AppError> {
    DynamoDbClientWrapper::create_global_secondary_index(
        &payload.connection_profile,
        &payload.region,
        &payload.table_name,
        &payload.index_name,
        &payload.partition_key,
        &payload.partition_key_type,
        payload.sort_key.as_deref(),
        payload.sort_key_type.as_deref(),
        &payload.projection_type,
        payload.non_key_attributes.as_deref(),
        payload.read_capacity_units,
        payload.write_capacity_units,
    )
    .await?;
    table_service
        .invalidate_cache(&payload.connection_profile, &payload.region, &payload.table_name)
        .await;
    Ok(())
}

#[command]
pub async fn delete_gsi(
    payload: DeleteGsiPayload,
    table_service: State<'_, TableService>,
) -> Result<(), AppError> {
    DynamoDbClientWrapper::delete_global_secondary_index(
        &payload.connection_profile,
        &payload.region,
        &payload.table_name,
        &payload.index_name,
    )
    .await?;
    table_service
        .invalidate_cache(&payload.connection_profile, &payload.region, &payload.table_name)
        .await;
    Ok(())
}

#[command]
pub async fn update_gsi_capacity(
    payload: UpdateGsiCapacityPayload,
    table_service: State<'_, TableService>,
) -> Result<(), AppError> {
    DynamoDbClientWrapper::update_global_secondary_index_capacity(
        &payload.connection_profile,
        &payload.region,
        &payload.table_name,
        &payload.index_name,
        payload.read_capacity_units,
        payload.write_capacity_units,
    )
    .await?;
    table_service
        .invalidate_cache(&payload.connection_profile, &payload.region, &payload.table_name)
        .await;
    Ok(())
}

#[command]
pub async fn describe_continuous_backups(
    profile: String,
    region: String,
    table_name: String,
) -> Result<ContinuousBackupsSummary, AppError> {
    DynamoDbClientWrapper::describe_continuous_backups(&profile, &region, &table_name).await
}

#[command]
pub async fn update_continuous_backups(
    payload: UpdatePitrPayload,
) -> Result<(), AppError> {
    DynamoDbClientWrapper::update_continuous_backups(
        &payload.connection_profile,
        &payload.region,
        &payload.table_name,
        payload.enabled,
    )
    .await
}

#[command]
pub async fn create_backup(
    payload: CreateBackupPayload,
) -> Result<BackupInfo, AppError> {
    DynamoDbClientWrapper::create_backup(
        &payload.connection_profile,
        &payload.region,
        &payload.table_name,
        &payload.backup_name,
    )
    .await
}

#[command]
pub async fn list_backups(
    profile: String,
    region: String,
    table_name: String,
) -> Result<Vec<BackupInfo>, AppError> {
    DynamoDbClientWrapper::list_backups(&profile, &region, &table_name).await
}

#[command]
pub async fn restore_table_from_backup(
    payload: RestoreBackupPayload,
) -> Result<(), AppError> {
    DynamoDbClientWrapper::restore_table_from_backup(
        &payload.connection_profile,
        &payload.region,
        &payload.target_table_name,
        &payload.backup_arn,
    )
    .await
}

#[command]
pub async fn export_table_to_s3(
    payload: ExportToS3Payload,
) -> Result<String, AppError> {
    DynamoDbClientWrapper::export_table_to_point_in_time(
        &payload.connection_profile,
        &payload.region,
        &payload.table_arn,
        &payload.s3_bucket,
        payload.s3_prefix.as_deref(),
        payload.export_format.as_deref(),
    )
    .await
}

#[command]
pub async fn list_s3_exports(
    profile: String,
    region: String,
    table_arn: String,
) -> Result<Vec<S3ExportSummary>, AppError> {
    DynamoDbClientWrapper::list_s3_exports(&profile, &region, &table_arn).await
}

#[command]
pub async fn update_table_stream(
    payload: UpdateStreamPayload,
    table_service: State<'_, TableService>,
) -> Result<(), AppError> {
    DynamoDbClientWrapper::update_table_stream(
        &payload.connection_profile,
        &payload.region,
        &payload.table_name,
        payload.stream_enabled,
        payload.stream_view_type.as_deref(),
    )
    .await?;
    table_service
        .invalidate_cache(&payload.connection_profile, &payload.region, &payload.table_name)
        .await;
    Ok(())
}

#[command]
pub async fn enable_kinesis_streaming(
    payload: ManageKinesisPayload,
) -> Result<(), AppError> {
    DynamoDbClientWrapper::enable_kinesis_streaming(
        &payload.connection_profile,
        &payload.region,
        &payload.table_name,
        &payload.stream_arn,
    )
    .await
}

#[command]
pub async fn disable_kinesis_streaming(
    payload: ManageKinesisPayload,
) -> Result<(), AppError> {
    DynamoDbClientWrapper::disable_kinesis_streaming(
        &payload.connection_profile,
        &payload.region,
        &payload.table_name,
        &payload.stream_arn,
    )
    .await
}

#[command]
pub async fn describe_kinesis_streaming(
    profile: String,
    region: String,
    table_name: String,
) -> Result<Vec<KinesisDestinationSummary>, AppError> {
    DynamoDbClientWrapper::describe_kinesis_streaming(&profile, &region, &table_name).await
}

#[command]
pub async fn list_lambda_triggers(
    profile: String,
    region: String,
    stream_arn: String,
) -> Result<Vec<LambdaTriggerSummary>, AppError> {
    DynamoDbClientWrapper::list_lambda_triggers(&profile, &region, &stream_arn).await
}

#[command]
pub async fn create_lambda_trigger(
    payload: CreateLambdaTriggerPayload,
) -> Result<String, AppError> {
    DynamoDbClientWrapper::create_lambda_trigger(
        &payload.connection_profile,
        &payload.region,
        &payload.stream_arn,
        &payload.function_name,
        payload.batch_size,
        payload.starting_position.as_deref(),
    )
    .await
}

#[command]
pub async fn delete_lambda_trigger(
    payload: DeleteLambdaTriggerPayload,
) -> Result<(), AppError> {
    DynamoDbClientWrapper::delete_lambda_trigger(
        &payload.connection_profile,
        &payload.region,
        &payload.uuid,
    )
    .await
}

#[command]
pub async fn copy_table(
    app: AppHandle,
    operation_id: String,
    payload: CopyTablePayload,
    operation_registry: State<'_, OperationRegistry>,
) -> Result<(), AppError> {
    let registry = operation_registry.inner().clone();
    let op_id = operation_id.clone();
    let token = registry.register(&op_id).await;

    tokio::spawn(async move {
        let start_time = Instant::now();
        let batch_size = payload.batch_size.unwrap_or(25).clamp(1, 100);

        let mut total_copied = 0u64;
        let mut last_key = None;
        let mut pages = 0u64;

        loop {
            if token.is_cancelled() {
                let progress = OperationProgress {
                    operation_id: op_id.clone(),
                    operation_type: "CopyTable".to_string(),
                    table_name: format!("{} -> {}", payload.src_table, payload.dst_table),
                    status: OperationStatus::Cancelled,
                    items_processed: total_copied,
                    pages_processed: pages,
                    total_items_estimated: None,
                    consumed_capacity: 0.0,
                    elapsed_time_ms: start_time.elapsed().as_millis() as u64,
                    message: Some("Copy operation cancelled by user".to_string()),
                    error: None,
                };
                let _ = app.emit("operation-progress", &progress);
                registry.unregister(&op_id).await;
                return;
            }

            // Scan batch from source
            let scan_result = match DynamoDbClientWrapper::execute_scan(
                &payload.src_profile,
                &payload.src_region,
                &payload.src_table,
                None,
                None,
                &std::collections::HashMap::new(),
                &std::collections::HashMap::new(),
                batch_size,
                last_key.as_ref(),
                None,
            ).await {
                Ok(res) => res,
                Err(e) => {
                    let progress = OperationProgress {
                        operation_id: op_id.clone(),
                        operation_type: "CopyTable".to_string(),
                        table_name: format!("{} -> {}", payload.src_table, payload.dst_table),
                        status: OperationStatus::Failed,
                        items_processed: total_copied,
                        pages_processed: pages,
                        total_items_estimated: None,
                        consumed_capacity: 0.0,
                        elapsed_time_ms: start_time.elapsed().as_millis() as u64,
                        message: Some(format!("Copy error: {}", e)),
                        error: Some(e.to_string()),
                    };
                    let _ = app.emit("operation-progress", &progress);
                    registry.unregister(&op_id).await;
                    return;
                }
            };

            let items = scan_result.items;
            pages += 1;

            if !items.is_empty() {
                // Batch write to destination
                if let Err(e) = DynamoDbClientWrapper::batch_write(
                    &payload.dst_profile,
                    &payload.dst_region,
                    &payload.dst_table,
                    &items,
                    &[],
                ).await {
                    let progress = OperationProgress {
                        operation_id: op_id.clone(),
                        operation_type: "CopyTable".to_string(),
                        table_name: format!("{} -> {}", payload.src_table, payload.dst_table),
                        status: OperationStatus::Failed,
                        items_processed: total_copied,
                        pages_processed: pages,
                        total_items_estimated: None,
                        consumed_capacity: 0.0,
                        elapsed_time_ms: start_time.elapsed().as_millis() as u64,
                        message: Some(format!("Destination write error: {}", e)),
                        error: Some(e.to_string()),
                    };
                    let _ = app.emit("operation-progress", &progress);
                    registry.unregister(&op_id).await;
                    return;
                }
                total_copied += items.len() as u64;
            }

            let has_more = scan_result.last_evaluated_key.is_some();
            last_key = scan_result.last_evaluated_key;

            let progress = OperationProgress {
                operation_id: op_id.clone(),
                operation_type: "CopyTable".to_string(),
                table_name: format!("{} -> {}", payload.src_table, payload.dst_table),
                status: if has_more { OperationStatus::Running } else { OperationStatus::Completed },
                items_processed: total_copied,
                pages_processed: pages,
                total_items_estimated: None,
                consumed_capacity: 0.0,
                elapsed_time_ms: start_time.elapsed().as_millis() as u64,
                message: if has_more {
                    Some(format!("Copied {} items so far...", total_copied))
                } else {
                    Some(format!("Table copy completed successfully: {} items copied.", total_copied))
                },
                error: None,
            };
            let _ = app.emit("operation-progress", &progress);

            if !has_more {
                break;
            }
        }

        registry.unregister(&op_id).await;
    });

    Ok(())
}
