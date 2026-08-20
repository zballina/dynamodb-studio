use crate::application::connection_service::ConnectionService;
use crate::domain::connection::{AwsProfileInfo, ConnectionStatus};
use crate::domain::error::AppError;
use tauri::command;

#[command]
pub async fn list_profiles() -> Result<Vec<AwsProfileInfo>, AppError> {
    ConnectionService::list_profiles()
}

#[command]
pub async fn test_connection(profile: String, region: String) -> Result<ConnectionStatus, AppError> {
    Ok(ConnectionService::test_connection(&profile, &region).await)
}

#[command]
pub async fn list_regions() -> Result<Vec<String>, AppError> {
    Ok(vec![
        "us-east-1".to_string(),
        "us-east-2".to_string(),
        "us-west-1".to_string(),
        "us-west-2".to_string(),
        "eu-west-1".to_string(),
        "eu-west-2".to_string(),
        "eu-west-3".to_string(),
        "eu-central-1".to_string(),
        "eu-north-1".to_string(),
        "ap-northeast-1".to_string(),
        "ap-northeast-2".to_string(),
        "ap-southeast-1".to_string(),
        "ap-southeast-2".to_string(),
        "ap-south-1".to_string(),
        "sa-east-1".to_string(),
        "ca-central-1".to_string(),
    ])
}
