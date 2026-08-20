use crate::domain::index::IndexMetadata;
use crate::domain::table::{
    AttributeDefinition, BillingModeSummary, KeySchemaElement, StreamSpecificationSummary,
    TtlDescription,
};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TableMetadata {
    pub table_name: String,
    pub table_arn: Option<String>,
    pub region: String,
    pub table_status: String,
    pub partition_key: String,
    pub partition_key_type: String, // "S", "N", "B"
    pub sort_key: Option<String>,
    pub sort_key_type: Option<String>, // "S", "N", "B"
    pub key_schema: Vec<KeySchemaElement>,
    pub attribute_definitions: Vec<AttributeDefinition>,
    pub global_secondary_indexes: Vec<IndexMetadata>,
    pub local_secondary_indexes: Vec<IndexMetadata>,
    pub billing_mode: BillingModeSummary,
    pub item_count: Option<i64>,
    pub table_size_bytes: Option<i64>,
    pub creation_date_time: Option<String>,
    pub stream_specification: Option<StreamSpecificationSummary>,
    pub ttl: Option<TtlDescription>,
    pub raw_json: Option<String>,
}

impl TableMetadata {
    pub fn get_attribute_type(&self, attr_name: &str) -> Option<&str> {
        self.attribute_definitions
            .iter()
            .find(|a| a.attribute_name == attr_name)
            .map(|a| a.attribute_type.as_str())
    }

    pub fn is_partition_key(&self, attr_name: &str) -> bool {
        self.partition_key == attr_name
    }

    pub fn is_sort_key(&self, attr_name: &str) -> bool {
        self.sort_key.as_deref() == Some(attr_name)
    }

    pub fn find_gsi(&self, index_name: &str) -> Option<&IndexMetadata> {
        self.global_secondary_indexes
            .iter()
            .find(|i| i.index_name == index_name)
    }

    pub fn find_lsi(&self, index_name: &str) -> Option<&IndexMetadata> {
        self.local_secondary_indexes
            .iter()
            .find(|i| i.index_name == index_name)
    }
}
