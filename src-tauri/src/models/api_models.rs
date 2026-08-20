use super::dynamodb_value::DynamoValue;
use crate::domain::table::{BackupInfo, ContinuousBackupsSummary, KinesisDestinationSummary, LambdaTriggerSummary, S3ExportSummary, TableSummary, TagInfo};
use crate::metadata::table_metadata::TableMetadata;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ListTablesResponse {
    pub tables: Vec<TableSummary>,
    pub next_token: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GetTableMetadataResponse {
    pub metadata: TableMetadata,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecuteQueryPayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub index_name: Option<String>,
    pub expression: Option<String>,
    pub limit: u32,
    pub exclusive_start_key: Option<HashMap<String, DynamoValue>>,
    pub consistent_read: Option<bool>,
    pub scan_index_forward: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecuteScanPayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub index_name: Option<String>,
    pub filter_expression: Option<String>,
    pub limit: u32,
    pub exclusive_start_key: Option<HashMap<String, DynamoValue>>,
    pub consistent_read: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GetItemPayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub key: HashMap<String, DynamoValue>,
    pub consistent_read: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PutItemPayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub item: HashMap<String, DynamoValue>,
    pub condition_expression: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateItemPayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub key: HashMap<String, DynamoValue>,
    pub update_expression: String,
    pub condition_expression: Option<String>,
    pub expression_attribute_names: Option<HashMap<String, String>>,
    pub expression_attribute_values: Option<HashMap<String, DynamoValue>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeleteItemPayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub key: HashMap<String, DynamoValue>,
    pub condition_expression: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchWritePayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub put_items: Vec<HashMap<String, DynamoValue>>,
    pub delete_keys: Vec<HashMap<String, DynamoValue>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportPayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub file_path: String,
    pub format: String, // "JSON", "DYNAMODB_JSON", "CSV"
    pub page_size: u32,
    pub filter_expression: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportPayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub file_path: String,
    pub format: String, // "JSON", "DYNAMODB_JSON", "CSV"
    pub batch_size: u32,
}

// -------------------------------------------------------------------------
// Table Administrative & Extended Operation Payloads
// -------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeleteTablePayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateBillingModePayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub billing_mode: String, // "PAY_PER_REQUEST" or "PROVISIONED"
    pub read_capacity_units: Option<i64>,
    pub write_capacity_units: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateWarmThroughputPayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub read_units_per_second: Option<i64>,
    pub write_units_per_second: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateDeletionProtectionPayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub deletion_protection_enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateTtlPayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub enabled: bool,
    pub attribute_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TagResourcePayload {
    pub connection_profile: String,
    pub region: String,
    pub resource_arn: String,
    pub tags: Vec<TagInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UntagResourcePayload {
    pub connection_profile: String,
    pub region: String,
    pub resource_arn: String,
    pub tag_keys: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateGsiPayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub index_name: String,
    pub partition_key: String,
    pub partition_key_type: String, // "S", "N", "B"
    pub sort_key: Option<String>,
    pub sort_key_type: Option<String>,
    pub projection_type: String, // "ALL", "KEYS_ONLY", "INCLUDE"
    pub non_key_attributes: Option<Vec<String>>,
    pub read_capacity_units: Option<i64>,
    pub write_capacity_units: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeleteGsiPayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub index_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateGsiCapacityPayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub index_name: String,
    pub read_capacity_units: i64,
    pub write_capacity_units: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdatePitrPayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateBackupPayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub backup_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RestoreBackupPayload {
    pub connection_profile: String,
    pub region: String,
    pub target_table_name: String,
    pub backup_arn: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportToS3Payload {
    pub connection_profile: String,
    pub region: String,
    pub table_arn: String,
    pub s3_bucket: String,
    pub s3_prefix: Option<String>,
    pub export_format: Option<String>, // "DYNAMODB_JSON" or "ION"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateStreamPayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub stream_enabled: bool,
    pub stream_view_type: Option<String>, // "NEW_IMAGE", "OLD_IMAGE", "NEW_AND_OLD_IMAGES", "KEYS_ONLY"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ManageKinesisPayload {
    pub connection_profile: String,
    pub region: String,
    pub table_name: String,
    pub stream_arn: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateLambdaTriggerPayload {
    pub connection_profile: String,
    pub region: String,
    pub stream_arn: String,
    pub function_name: String,
    pub batch_size: Option<i32>,
    pub starting_position: Option<String>, // "LATEST" or "TRIM_HORIZON"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeleteLambdaTriggerPayload {
    pub connection_profile: String,
    pub region: String,
    pub uuid: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CopyTablePayload {
    pub src_profile: String,
    pub src_region: String,
    pub src_table: String,
    pub dst_profile: String,
    pub dst_region: String,
    pub dst_table: String,
    pub copy_schema: bool,
    pub copy_data: bool,
    pub batch_size: Option<u32>,
}
