use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FunctionDoc {
    pub name: String,
    pub signature: String,
    pub description: String,
    pub allowed_in_key_condition: bool,
    pub allowed_in_filter: bool,
    pub min_args: usize,
    pub max_args: usize,
}

pub struct FunctionRegistry;

impl FunctionRegistry {
    pub fn get_functions() -> Vec<FunctionDoc> {
        vec![
            FunctionDoc {
                name: "begins_with".to_string(),
                signature: "begins_with(path, :prefix)".to_string(),
                description: "Checks if the attribute value begins with a specified substring or prefix. Allowed in KeyCondition (for Sort Key only) and Filter expressions.".to_string(),
                allowed_in_key_condition: true,
                allowed_in_filter: true,
                min_args: 2,
                max_args: 2,
            },
            FunctionDoc {
                name: "attribute_exists".to_string(),
                signature: "attribute_exists(path)".to_string(),
                description: "Evaluates to true if the item contains the specified attribute.".to_string(),
                allowed_in_key_condition: false,
                allowed_in_filter: true,
                min_args: 1,
                max_args: 1,
            },
            FunctionDoc {
                name: "attribute_not_exists".to_string(),
                signature: "attribute_not_exists(path)".to_string(),
                description: "Evaluates to true if the item does not contain the specified attribute.".to_string(),
                allowed_in_key_condition: false,
                allowed_in_filter: true,
                min_args: 1,
                max_args: 1,
            },
            FunctionDoc {
                name: "attribute_type".to_string(),
                signature: "attribute_type(path, :type)".to_string(),
                description: "Evaluates to true if the attribute is of the specified DynamoDB data type (e.g., 'S', 'N', 'B', 'SS', 'NS', 'BS', 'BOOL', 'NULL', 'L', 'M').".to_string(),
                allowed_in_key_condition: false,
                allowed_in_filter: true,
                min_args: 2,
                max_args: 2,
            },
            FunctionDoc {
                name: "contains".to_string(),
                signature: "contains(path, :operand)".to_string(),
                description: "Evaluates to true if the attribute contains the specified string or set element.".to_string(),
                allowed_in_key_condition: false,
                allowed_in_filter: true,
                min_args: 2,
                max_args: 2,
            },
            FunctionDoc {
                name: "size".to_string(),
                signature: "size(path)".to_string(),
                description: "Returns the size of the attribute in bytes or element count. Used inside comparison expressions, e.g. size(info) > 10.".to_string(),
                allowed_in_key_condition: false,
                allowed_in_filter: true,
                min_args: 1,
                max_args: 1,
            },
        ]
    }

    pub fn find(name: &str) -> Option<FunctionDoc> {
        let name_lower = name.to_lowercase();
        Self::get_functions()
            .into_iter()
            .find(|f| f.name.to_lowercase() == name_lower)
    }
}
