use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Debug, Error, Serialize, Deserialize, Clone)]
#[serde(tag = "type", content = "payload")]
pub enum AppError {
    #[error("Authentication error: {message}")]
    AuthenticationError {
        message: String,
        details: Option<String>,
    },

    #[error("Authorization error: {message}")]
    AuthorizationError {
        message: String,
        details: Option<String>,
    },

    #[error("AWS error ({code:?}): {message}")]
    AwsError {
        code: Option<String>,
        message: String,
        retryable: bool,
    },

    #[error("Validation error: {message}")]
    ValidationError {
        field: Option<String>,
        message: String,
    },

    #[error("Parser error at line {line}, col {col}: {message}")]
    ParserError {
        message: String,
        line: usize,
        col: usize,
    },

    #[error("Planning error: {message}")]
    PlanningError {
        message: String,
        details: Option<String>,
    },

    #[error("Serialization error: {message}")]
    SerializationError {
        message: String,
    },

    #[error("FileSystem error: {message}")]
    FileSystemError {
        message: String,
    },

    #[error("Operation cancelled: {operation_id}")]
    Cancelled {
        operation_id: String,
    },

    #[error("Internal error: {message}")]
    InternalError {
        message: String,
    },
}

impl From<serde_json::Error> for AppError {
    fn from(err: serde_json::Error) -> Self {
        AppError::SerializationError {
            message: err.to_string(),
        }
    }
}

impl From<std::io::Error> for AppError {
    fn from(err: std::io::Error) -> Self {
        AppError::FileSystemError {
            message: err.to_string(),
        }
    }
}
