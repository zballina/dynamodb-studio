use crate::domain::connection::{AwsProfileInfo, ConnectionStatus};
use crate::domain::error::AppError;
use crate::infrastructure::aws::credentials::ProfileScanner;
use crate::infrastructure::aws::sts::StsService;

pub struct ConnectionService;

impl ConnectionService {
    pub fn list_profiles() -> Result<Vec<AwsProfileInfo>, AppError> {
        ProfileScanner::list_profiles()
    }

    pub async fn test_connection(profile: &str, region: &str) -> ConnectionStatus {
        match StsService::get_caller_identity(profile, region).await {
            Ok(id) => ConnectionStatus {
                connected: true,
                profile: profile.to_string(),
                region: region.to_string(),
                identity: Some(id),
                error: None,
            },
            Err(err) => ConnectionStatus {
                connected: false,
                profile: profile.to_string(),
                region: region.to_string(),
                identity: None,
                error: Some(err.to_string()),
            },
        }
    }
}
