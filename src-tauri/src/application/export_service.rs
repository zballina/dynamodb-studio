use super::operation_registry::OperationRegistry;
use super::query_service::QueryService;
use crate::domain::error::AppError;
use crate::domain::operation::{OperationProgress, OperationStatus};
use crate::infrastructure::filesystem::export::FileExporter;
use std::time::Instant;
use tauri::{AppHandle, Emitter};

#[derive(Clone)]
pub struct ExportService {
    query_service: QueryService,
    operation_registry: OperationRegistry,
}

impl ExportService {
    pub fn new(query_service: QueryService, operation_registry: OperationRegistry) -> Self {
        Self {
            query_service,
            operation_registry,
        }
    }

    pub async fn export_table_background(
        &self,
        app: AppHandle,
        operation_id: String,
        profile: String,
        region: String,
        table_name: String,
        file_path: String,
        format: String,
        page_size: u32,
        filter_expression: Option<String>,
    ) -> Result<(), AppError> {
        let query_svc = self.query_service.clone();
        let registry = self.operation_registry.clone();
        let op_id = operation_id.clone();

        tokio::spawn(async move {
            let start = Instant::now();
            match query_svc
                .execute_full_scan_background(
                    app.clone(),
                    op_id.clone(),
                    profile,
                    region,
                    table_name.clone(),
                    page_size,
                    filter_expression,
                )
                .await
            {
                Ok(items) => {
                    if let Err(e) = FileExporter::export_items(&items, &file_path, &format) {
                        let progress = OperationProgress {
                            operation_id: op_id.clone(),
                            operation_type: "Export".to_string(),
                            table_name,
                            status: OperationStatus::Failed,
                            items_processed: items.len() as u64,
                            pages_processed: 0,
                            total_items_estimated: None,
                            consumed_capacity: 0.0,
                            elapsed_time_ms: start.elapsed().as_millis() as u64,
                            message: Some(format!("Export file write failed: {}", e)),
                            error: Some(e.to_string()),
                        };
                        let _ = app.emit("operation-progress", &progress);
                    } else {
                        let progress = OperationProgress {
                            operation_id: op_id.clone(),
                            operation_type: "Export".to_string(),
                            table_name,
                            status: OperationStatus::Completed,
                            items_processed: items.len() as u64,
                            pages_processed: 0,
                            total_items_estimated: None,
                            consumed_capacity: 0.0,
                            elapsed_time_ms: start.elapsed().as_millis() as u64,
                            message: Some(format!(
                                "Export completed: {} items saved to {}",
                                items.len(),
                                file_path
                            )),
                            error: None,
                        };
                        let _ = app.emit("operation-progress", &progress);
                    }
                }
                Err(e) => {
                    let progress = OperationProgress {
                        operation_id: op_id.clone(),
                        operation_type: "Export".to_string(),
                        table_name,
                        status: OperationStatus::Failed,
                        items_processed: 0,
                        pages_processed: 0,
                        total_items_estimated: None,
                        consumed_capacity: 0.0,
                        elapsed_time_ms: start.elapsed().as_millis() as u64,
                        message: Some(format!("Export failed: {}", e)),
                        error: Some(e.to_string()),
                    };
                    let _ = app.emit("operation-progress", &progress);
                }
            }
            registry.unregister(&op_id).await;
        });

        Ok(())
    }
}
