use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TableSummary {
    pub name: String,
    pub status: String,
    pub item_count: Option<i64>,
    pub size_bytes: Option<i64>,
    pub partition_key: String,
    pub sort_key: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KeySchemaElement {
    pub attribute_name: String,
    pub key_type: String, // "HASH" or "RANGE"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AttributeDefinition {
    pub attribute_name: String,
    pub attribute_type: String, // "S", "N", "B"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProvisionedThroughputSummary {
    pub read_capacity_units: i64,
    pub write_capacity_units: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BillingModeSummary {
    pub mode: String, // "PAY_PER_REQUEST" or "PROVISIONED"
    pub provisioned_throughput: Option<ProvisionedThroughputSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TtlDescription {
    pub status: String,
    pub attribute_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StreamSpecificationSummary {
    pub stream_enabled: bool,
    pub stream_view_type: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TagInfo {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContinuousBackupsSummary {
    pub point_in_time_recovery_status: String, // "ENABLED" | "DISABLED"
    pub earliest_restorable_date_time: Option<String>,
    pub latest_restorable_date_time: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackupInfo {
    pub backup_arn: String,
    pub backup_name: String,
    pub table_name: String,
    pub backup_status: String,
    pub backup_size_bytes: Option<i64>,
    pub backup_creation_date_time: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct S3ExportSummary {
    pub export_arn: String,
    pub export_status: String,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
    pub s3_bucket: Option<String>,
    pub s3_prefix: Option<String>,
    pub export_format: Option<String>,
    pub billed_bytes_exported: Option<i64>,
    pub item_count: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KinesisDestinationSummary {
    pub stream_arn: String,
    pub destination_status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LambdaTriggerSummary {
    pub uuid: String,
    pub function_arn: String,
    pub state: String,
    pub batch_size: Option<i32>,
    pub last_modified: Option<String>,
}
