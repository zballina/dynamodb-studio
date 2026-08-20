use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum OperationStatus {
    Created,
    Running,
    Cancelling,
    Cancelled,
    Completed,
    Failed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OperationProgress {
    pub operation_id: String,
    pub operation_type: String, // "FullScan", "Import", "Export", "Query"
    pub table_name: String,
    pub status: OperationStatus,
    pub items_processed: u64,
    pub pages_processed: u64,
    pub total_items_estimated: Option<u64>,
    pub consumed_capacity: f64,
    pub elapsed_time_ms: u64,
    pub message: Option<String>,
    pub error: Option<String>,
}
