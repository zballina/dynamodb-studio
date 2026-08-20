use super::mutation_service::MutationService;
use super::operation_registry::OperationRegistry;
use crate::domain::error::AppError;
use crate::domain::operation::{OperationProgress, OperationStatus};
use crate::infrastructure::filesystem::import::FileImporter;
use std::time::Instant;
use tauri::{AppHandle, Emitter};

#[derive(Clone)]
pub struct ImportService {
    mutation_service: MutationService,
    operation_registry: OperationRegistry,
}

impl ImportService {
    pub fn new(mutation_service: MutationService, operation_registry: OperationRegistry) -> Self {
        Self {
            mutation_service,
            operation_registry,
        }
    }

    pub async fn import_file(
        &self,
        app: AppHandle,
        operation_id: String,
        profile: String,
        region: String,
        table_name: String,
        file_path: String,
        format: String,
        _batch_size: u32,
    ) -> Result<usize, AppError> {
        let token = self.operation_registry.register(&operation_id).await;
        let start_time = Instant::now();

        let items = FileImporter::parse_file(&file_path, &format)?;
        let total_items = items.len();

        let mut processed = 0;

        for chunk in items.chunks(25) {
            if token.is_cancelled() {
                let progress = OperationProgress {
                    operation_id: operation_id.clone(),
                    operation_type: "Import".to_string(),
                    table_name: table_name.clone(),
                    status: OperationStatus::Cancelled,
                    items_processed: processed as u64,
                    pages_processed: (processed / 25) as u64,
                    total_items_estimated: Some(total_items as u64),
                    consumed_capacity: 0.0,
                    elapsed_time_ms: start_time.elapsed().as_millis() as u64,
                    message: Some("Import was cancelled by user".to_string()),
                    error: None,
                };
                let _ = app.emit("operation-progress", &progress);
                self.operation_registry.unregister(&operation_id).await;
                return Err(AppError::Cancelled { operation_id });
            }

            self.mutation_service.batch_write(&profile, &region, &table_name, chunk, &[]).await?;
            processed += chunk.len();

            let progress = OperationProgress {
                operation_id: operation_id.clone(),
                operation_type: "Import".to_string(),
                table_name: table_name.clone(),
                status: if processed < total_items { OperationStatus::Running } else { OperationStatus::Completed },
                items_processed: processed as u64,
                pages_processed: (processed / 25) as u64,
                total_items_estimated: Some(total_items as u64),
                consumed_capacity: 0.0,
                elapsed_time_ms: start_time.elapsed().as_millis() as u64,
                message: Some(format!("Imported {} of {} items...", processed, total_items)),
                error: None,
            };
            let _ = app.emit("operation-progress", &progress);
        }

        self.operation_registry.unregister(&operation_id).await;
        Ok(processed)
    }
}
