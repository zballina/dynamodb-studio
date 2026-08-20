use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use tokio_util::sync::CancellationToken;

#[derive(Clone, Default)]
pub struct OperationRegistry {
    tokens: Arc<RwLock<HashMap<String, CancellationToken>>>,
}

impl OperationRegistry {
    pub fn new() -> Self {
        Self {
            tokens: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    pub async fn register(&self, operation_id: &str) -> CancellationToken {
        let token = CancellationToken::new();
        let mut write = self.tokens.write().await;
        write.insert(operation_id.to_string(), token.clone());
        token
    }

    pub async fn cancel(&self, operation_id: &str) -> bool {
        let read = self.tokens.read().await;
        if let Some(token) = read.get(operation_id) {
            token.cancel();
            true
        } else {
            false
        }
    }

    pub async fn unregister(&self, operation_id: &str) {
        let mut write = self.tokens.write().await;
        write.remove(operation_id);
    }
}
