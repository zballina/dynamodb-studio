use crate::domain::error::AppError;
use crate::models::dynamodb_value::DynamoValue;
use std::collections::HashMap;
use std::fs::File;
use std::io::BufReader;

pub struct FileImporter;

impl FileImporter {
    pub fn parse_file(
        file_path: &str,
        format: &str,
    ) -> Result<Vec<HashMap<String, DynamoValue>>, AppError> {
        let file = File::open(file_path).map_err(|e| AppError::FileSystemError {
            message: format!("Failed to open import file '{}': {}", file_path, e),
        })?;
        let reader = BufReader::new(file);

        match format.to_uppercase().as_str() {
            "JSON" | "DYNAMODB_JSON" => {
                let val: serde_json::Value = serde_json::from_reader(reader)?;
                let mut items = Vec::new();

                if let Some(arr) = val.as_array() {
                    for item_val in arr {
                        if let Some(obj) = item_val.as_object() {
                            let mut row = HashMap::new();
                            for (k, v) in obj {
                                row.insert(k.clone(), DynamoValue::from_json_value(v));
                            }
                            items.push(row);
                        }
                    }
                } else if let Some(obj) = val.as_object() {
                    let mut row = HashMap::new();
                    for (k, v) in obj {
                        row.insert(k.clone(), DynamoValue::from_json_value(v));
                    }
                    items.push(row);
                } else {
                    return Err(AppError::ValidationError {
                        field: Some("content".to_string()),
                        message: "Expected a JSON object or array of objects".to_string(),
                    });
                }

                Ok(items)
            }
            "CSV" => {
                let mut csv_reader = csv::Reader::from_reader(reader);
                let headers = csv_reader.headers().map_err(|e| AppError::FileSystemError {
                    message: format!("Failed to read CSV headers: {}", e),
                })?.clone();

                let mut items = Vec::new();
                for result in csv_reader.records() {
                    let record = result.map_err(|e| AppError::FileSystemError {
                        message: format!("Failed to read CSV record: {}", e),
                    })?;

                    let mut row = HashMap::new();
                    for (i, field) in record.iter().enumerate() {
                        if let Some(header) = headers.get(i) {
                            if !field.trim().is_empty() {
                                // Try parsing as JSON for structured data or numbers
                                if let Ok(json_val) = serde_json::from_str::<serde_json::Value>(field) {
                                    row.insert(header.to_string(), DynamoValue::from_json_value(&json_val));
                                } else {
                                    row.insert(header.to_string(), DynamoValue::S(field.to_string()));
                                }
                            }
                        }
                    }
                    items.push(row);
                }

                Ok(items)
            }
            _ => Err(AppError::ValidationError {
                field: Some("format".to_string()),
                message: format!("Unsupported import format '{}'", format),
            }),
        }
    }
}
