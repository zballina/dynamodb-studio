use super::config::AwsClientFactory;
use crate::domain::connection::CallerIdentity;
use crate::domain::error::AppError;

pub struct StsService;

impl StsService {
    pub async fn get_caller_identity(profile: &str, region: &str) -> Result<CallerIdentity, AppError> {
        let client = AwsClientFactory::create_sts_client(profile, region).await;

        match client.get_caller_identity().send().await {
            Ok(output) => Ok(CallerIdentity {
                account: output.account().unwrap_or("Unknown").to_string(),
                arn: output.arn().unwrap_or("Unknown").to_string(),
                user_id: output.user_id().unwrap_or("Unknown").to_string(),
            }),
            Err(e) => Err(AppError::AuthenticationError {
                message: format!("Failed to authenticate with AWS Profile '{}': {}", profile, e),
                details: Some(e.to_string()),
            }),
        }
    }
}
