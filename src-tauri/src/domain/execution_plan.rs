use crate::models::dynamodb_value::DynamoValue;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum OperationType {
    GetItem,
    Query,
    Scan,
    FullScan,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KeyConditionAnalysis {
    pub partition_key_name: String,
    pub partition_key_value: Option<DynamoValue>,
    pub sort_key_name: Option<String>,
    pub sort_key_operator: Option<String>,
    pub sort_key_value: Option<DynamoValue>,
    pub sort_key_value2: Option<DynamoValue>, // for BETWEEN
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionPlan {
    pub operation_type: OperationType,
    pub table_name: String,
    pub index_name: Option<String>,
    pub key_condition_expression: Option<String>,
    pub filter_expression: Option<String>,
    pub projection_expression: Option<String>,
    pub expression_attribute_names: HashMap<String, String>,
    pub expression_attribute_values: HashMap<String, DynamoValue>,
    pub key_schema: Option<KeyConditionAnalysis>,
    pub limit: u32,
    pub reasons: Vec<String>,
    pub warnings: Vec<String>,
    pub is_scan: bool,
    pub scan_requires_confirmation: bool,
    pub estimated_cost_warning: bool,
}
