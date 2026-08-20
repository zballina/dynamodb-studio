use super::table_metadata::TableMetadata;
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

#[derive(Clone, Default)]
pub struct MetadataCache {
    cache: Arc<RwLock<HashMap<String, TableMetadata>>>,
}

impl MetadataCache {
    pub fn new() -> Self {
        Self {
            cache: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    pub async fn get(&self, key: &str) -> Option<TableMetadata> {
        let read = self.cache.read().await;
        read.get(key).cloned()
    }

    pub async fn insert(&self, key: String, metadata: TableMetadata) {
        let mut write = self.cache.write().await;
        write.insert(key, metadata);
    }

    pub async fn invalidate(&self, key: &str) {
        let mut write = self.cache.write().await;
        write.remove(key);
    }

    pub async fn clear(&self) {
        let mut write = self.cache.write().await;
        write.clear();
    }
}
