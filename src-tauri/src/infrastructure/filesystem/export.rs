use crate::domain::error::AppError;
use crate::models::dynamodb_value::DynamoValue;
use std::collections::HashMap;
use std::fs::File;
use std::io::{BufWriter, Write};

pub struct FileExporter;

impl FileExporter {
    pub fn export_items(
        items: &[HashMap<String, DynamoValue>],
        file_path: &str,
        format: &str,
    ) -> Result<(), AppError> {
        let file = File::create(file_path).map_err(|e| AppError::FileSystemError {
            message: format!("Failed to create export file '{}': {}", file_path, e),
        })?;
        let mut writer = BufWriter::new(file);

        match format.to_uppercase().as_str() {
            "JSON" => {
                let json_items: Vec<serde_json::Value> = items
                    .iter()
                    .map(|item| {
                        let mut map = serde_json::Map::new();
                        for (k, v) in item {
                            map.insert(k.clone(), v.to_plain_json());
                        }
                        serde_json::Value::Object(map)
                    })
                    .collect();

                serde_json::to_writer_pretty(&mut writer, &json_items)?;
                writer.flush()?;
            }
            "DYNAMODB_JSON" => {
                let ddb_items: Vec<serde_json::Value> = items
                    .iter()
                    .map(|item| {
                        let mut map = serde_json::Map::new();
                        for (k, v) in item {
                            map.insert(k.clone(), v.to_dynamodb_json());
                        }
                        serde_json::Value::Object(map)
                    })
                    .collect();

                serde_json::to_writer_pretty(&mut writer, &ddb_items)?;
                writer.flush()?;
            }
            "CSV" => {
                // Collect unique header columns
                let mut headers = Vec::new();
                let mut header_set = std::collections::HashSet::new();

                for item in items {
                    for key in item.keys() {
                        if header_set.insert(key.clone()) {
                            headers.push(key.clone());
                        }
                    }
                }

                let mut csv_writer = csv::Writer::from_writer(writer);
                csv_writer.write_record(&headers).map_err(|e| AppError::FileSystemError {
                    message: format!("CSV header write error: {}", e),
                })?;

                for item in items {
                    let mut record = Vec::new();
                    for h in &headers {
                        if let Some(val) = item.get(h) {
                            match val {
                                DynamoValue::S(s) => record.push(s.clone()),
                                DynamoValue::N(n) => record.push(n.clone()),
                                DynamoValue::Bool(b) => record.push(b.to_string()),
                                DynamoValue::Null => record.push("".to_string()),
                                DynamoValue::B(b) => record.push(b.clone()),
                                DynamoValue::Map(_) | DynamoValue::List(_) | DynamoValue::StringSet(_) | DynamoValue::NumberSet(_) | DynamoValue::BinarySet(_) => {
                                    record.push(val.to_plain_json().to_string());
                                }
                            }
                        } else {
                            record.push("".to_string());
                        }
                    }
                    csv_writer.write_record(&record).map_err(|e| AppError::FileSystemError {
                        message: format!("CSV record write error: {}", e),
                    })?;
                }

                csv_writer.flush().map_err(|e| AppError::FileSystemError {
                    message: format!("CSV flush error: {}", e),
                })?;
            }
            _ => {
                return Err(AppError::ValidationError {
                    field: Some("format".to_string()),
                    message: format!("Unsupported export format '{}'. Choose JSON, DYNAMODB_JSON, or CSV", format),
                });
            }
        }

        Ok(())
    }
}
