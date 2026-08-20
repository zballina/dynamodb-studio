use crate::domain::error::AppError;
use crate::infrastructure::aws::dynamodb::DynamoDbClientWrapper;
use crate::models::dynamodb_value::DynamoValue;
use std::collections::HashMap;

#[derive(Clone)]
pub struct MutationService;

impl MutationService {
    pub async fn put_item(
        &self,
        profile: &str,
        region: &str,
        table_name: &str,
        item: &HashMap<String, DynamoValue>,
        condition_expression: Option<&str>,
    ) -> Result<(), AppError> {
        DynamoDbClientWrapper::put_item(profile, region, table_name, item, condition_expression).await
    }

    pub async fn update_item(
        &self,
        profile: &str,
        region: &str,
        table_name: &str,
        key: &HashMap<String, DynamoValue>,
        update_expression: &str,
        condition_expression: Option<&str>,
        expression_attribute_names: Option<&HashMap<String, String>>,
        expression_attribute_values: Option<&HashMap<String, DynamoValue>>,
    ) -> Result<(), AppError> {
        DynamoDbClientWrapper::update_item(
            profile,
            region,
            table_name,
            key,
            update_expression,
            condition_expression,
            expression_attribute_names,
            expression_attribute_values,
        ).await
    }

    pub async fn delete_item(
        &self,
        profile: &str,
        region: &str,
        table_name: &str,
        key: &HashMap<String, DynamoValue>,
        condition_expression: Option<&str>,
    ) -> Result<(), AppError> {
        DynamoDbClientWrapper::delete_item(profile, region, table_name, key, condition_expression).await
    }

    pub async fn batch_write(
        &self,
        profile: &str,
        region: &str,
        table_name: &str,
        put_items: &[HashMap<String, DynamoValue>],
        delete_keys: &[HashMap<String, DynamoValue>],
    ) -> Result<usize, AppError> {
        DynamoDbClientWrapper::batch_write(profile, region, table_name, put_items, delete_keys).await
    }
}
