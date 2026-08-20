use crate::application::export_service::ExportService;
use crate::application::import_service::ImportService;
use crate::domain::error::AppError;
use crate::models::api_models::{ExportPayload, ImportPayload};
use tauri::{command, AppHandle, State};

#[command]
pub async fn export_table(
    app: AppHandle,
    operation_id: String,
    payload: ExportPayload,
    export_service: State<'_, ExportService>,
) -> Result<(), AppError> {
    export_service
        .export_table_background(
            app,
            operation_id,
            payload.connection_profile,
            payload.region,
            payload.table_name,
            payload.file_path,
            payload.format,
            payload.page_size,
            payload.filter_expression,
        )
        .await
}

#[command]
pub async fn import_file(
    app: AppHandle,
    operation_id: String,
    payload: ImportPayload,
    import_service: State<'_, ImportService>,
) -> Result<usize, AppError> {
    import_service
        .import_file(
            app,
            operation_id,
            payload.connection_profile,
            payload.region,
            payload.table_name,
            payload.file_path,
            payload.format,
            payload.batch_size,
        )
        .await
}
