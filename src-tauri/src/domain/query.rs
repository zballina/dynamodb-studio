use crate::models::dynamodb_value::DynamoValue;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsumedCapacitySummary {
    pub table_name: Option<String>,
    pub capacity_units: Option<f64>,
    pub read_capacity_units: Option<f64>,
    pub write_capacity_units: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QueryRequest {
    pub table_name: String,
    pub index_name: Option<String>,
    pub expression: Option<String>,
    pub limit: u32, // MANDATORY: Must be > 0
    pub exclusive_start_key: Option<HashMap<String, DynamoValue>>,
    pub consistent_read: Option<bool>,
    pub scan_index_forward: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QueryResult {
    pub items: Vec<HashMap<String, DynamoValue>>,
    pub count: i32,
    pub scanned_count: i32,
    pub last_evaluated_key: Option<HashMap<String, DynamoValue>>,
    pub consumed_capacity: Option<ConsumedCapacitySummary>,
    pub execution_time_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuerySessionPage {
    pub page_number: usize,
    pub items: Vec<HashMap<String, DynamoValue>>,
    pub count: i32,
    pub scanned_count: i32,
    pub last_evaluated_key: Option<HashMap<String, DynamoValue>>,
    pub consumed_capacity: Option<ConsumedCapacitySummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuerySession {
    pub session_id: String,
    pub table_name: String,
    pub page_size: u32,
    pub current_page_index: usize,
    pub cursor_history: Vec<Option<HashMap<String, DynamoValue>>>,
}
