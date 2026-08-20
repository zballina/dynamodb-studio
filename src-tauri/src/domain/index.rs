use super::table::{KeySchemaElement, ProvisionedThroughputSummary};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectionInfo {
    pub projection_type: String, // "ALL", "KEYS_ONLY", "INCLUDE"
    pub non_key_attributes: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IndexMetadata {
    pub index_name: String,
    pub index_type: String, // "GSI" or "LSI"
    pub partition_key: String,
    pub sort_key: Option<String>,
    pub key_schema: Vec<KeySchemaElement>,
    pub projection: ProjectionInfo,
    pub status: Option<String>,
    pub item_count: Option<i64>,
    pub size_bytes: Option<i64>,
    pub provisioned_throughput: Option<ProvisionedThroughputSummary>,
}
