use crate::models::dynamodb_value::DynamoValue;
use std::collections::HashMap;

pub type DynamoItem = HashMap<String, DynamoValue>;
