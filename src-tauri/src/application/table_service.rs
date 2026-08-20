use crate::domain::error::AppError;
use crate::domain::table::TableSummary;
use crate::infrastructure::aws::dynamodb::DynamoDbClientWrapper;
use crate::metadata::metadata_cache::MetadataCache;
use crate::metadata::table_metadata::TableMetadata;

#[derive(Clone)]
pub struct TableService {
    cache: MetadataCache,
}

impl TableService {
    pub fn new(cache: MetadataCache) -> Self {
        Self { cache }
    }

    pub async fn list_tables(
        &self,
        profile: &str,
        region: &str,
        exclusive_start_table_name: Option<String>,
        limit: Option<i32>,
    ) -> Result<(Vec<TableSummary>, Option<String>), AppError> {
        DynamoDbClientWrapper::list_tables(profile, region, exclusive_start_table_name, limit).await
    }

    pub async fn get_table_metadata(
        &self,
        profile: &str,
        region: &str,
        table_name: &str,
        force_refresh: bool,
    ) -> Result<TableMetadata, AppError> {
        let cache_key = format!("{}:{}:{}", profile, region, table_name);

        if !force_refresh {
            if let Some(cached) = self.cache.get(&cache_key).await {
                return Ok(cached);
            }
        }

        let metadata = DynamoDbClientWrapper::describe_table(profile, region, table_name).await?;
        self.cache.insert(cache_key, metadata.clone()).await;

        Ok(metadata)
    }

    pub async fn invalidate_cache(&self, profile: &str, region: &str, table_name: &str) {
        let cache_key = format!("{}:{}:{}", profile, region, table_name);
        self.cache.invalidate(&cache_key).await;
    }
}
