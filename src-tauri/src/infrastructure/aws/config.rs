use aws_config::Region;
use aws_sdk_dynamodb::config::Builder as DynamoConfigBuilder;
use aws_sdk_dynamodb::Client as DynamoClient;
use aws_sdk_lambda::Client as LambdaClient;
use aws_sdk_sts::Client as StsClient;

pub struct AwsClientFactory;

impl AwsClientFactory {
    pub async fn create_sdk_config(profile: &str, region: &str) -> aws_config::SdkConfig {
        let mut loader = aws_config::from_env()
            .region(Region::new(region.to_string()));

        if !profile.is_empty() && profile != "default" {
            loader = loader.profile_name(profile);
        }

        loader.load().await
    }

    pub async fn create_dynamodb_client(profile: &str, region: &str) -> DynamoClient {
        let sdk_config = Self::create_sdk_config(profile, region).await;
        let mut config_builder = DynamoConfigBuilder::from(&sdk_config);

        // Check for localstack / custom endpoint override
        if let Ok(endpoint) = std::env::var("DYNAMODB_ENDPOINT_URL") {
            if !endpoint.is_empty() {
                config_builder = config_builder.endpoint_url(endpoint);
            }
        }

        DynamoClient::from_conf(config_builder.build())
    }

    pub async fn create_lambda_client(profile: &str, region: &str) -> LambdaClient {
        let sdk_config = Self::create_sdk_config(profile, region).await;
        LambdaClient::new(&sdk_config)
    }

    pub async fn create_sts_client(profile: &str, region: &str) -> StsClient {
        let sdk_config = Self::create_sdk_config(profile, region).await;
        StsClient::new(&sdk_config)
    }
}
