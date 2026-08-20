use crate::application::operation_registry::OperationRegistry;
use tauri::{command, State};

#[command]
pub async fn cancel_operation(
    operation_id: String,
    registry: State<'_, OperationRegistry>,
) -> Result<bool, String> {
    Ok(registry.cancel(&operation_id).await)
}
