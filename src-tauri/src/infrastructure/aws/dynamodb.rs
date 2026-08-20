use super::config::AwsClientFactory;
use crate::domain::error::AppError;
use crate::domain::index::{IndexMetadata, ProjectionInfo};
use crate::domain::query::{ConsumedCapacitySummary, QueryResult};
use crate::domain::table::{
    AttributeDefinition, BackupInfo, BillingModeSummary, ContinuousBackupsSummary, KeySchemaElement,
    KinesisDestinationSummary, LambdaTriggerSummary, ProvisionedThroughputSummary, S3ExportSummary,
    StreamSpecificationSummary, TableSummary, TagInfo, TtlDescription,
};
use crate::metadata::table_metadata::TableMetadata;
use crate::models::dynamodb_value::DynamoValue;
use aws_sdk_dynamodb::types::{
    AttributeDefinition as AwsAttrDef, BillingMode,
    CreateGlobalSecondaryIndexAction, DeleteGlobalSecondaryIndexAction, DeleteRequest,
    ExportFormat, GlobalSecondaryIndexUpdate, KeySchemaElement as AwsKeySchema, KeyType,
    Projection, ProjectionType, ProvisionedThroughput, PutRequest, ReturnConsumedCapacity,
    ScalarAttributeType, StreamSpecification, StreamViewType, Tag, TimeToLiveSpecification,
    UpdateGlobalSecondaryIndexAction, WarmThroughput, WriteRequest,
};
use aws_sdk_lambda::types::EventSourcePosition;
use std::collections::HashMap;
use std::time::Instant;

pub struct DynamoDbClientWrapper;

impl DynamoDbClientWrapper {
    pub async fn list_tables(
        profile: &str,
        region: &str,
        exclusive_start_table_name: Option<String>,
        limit: Option<i32>,
    ) -> Result<(Vec<TableSummary>, Option<String>), AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        let mut all_table_names: Vec<String> = Vec::new();
        let mut last_eval_name = exclusive_start_table_name;
        let mut final_last_name = None;

        if let Some(explicit_limit) = limit {
            let mut req = client.list_tables().limit(explicit_limit);
            if let Some(start) = last_eval_name {
                req = req.exclusive_start_table_name(start);
            }
            let resp = req.send().await.map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to list tables: {}", e),
                retryable: false,
            })?;
            all_table_names.extend(resp.table_names().iter().map(|s| s.to_string()));
            final_last_name = resp.last_evaluated_table_name().map(|s| s.to_string());
        } else {
            // Auto-paginate through all pages to retrieve all tables
            loop {
                let mut req = client.list_tables().limit(100);
                if let Some(ref start) = last_eval_name {
                    req = req.exclusive_start_table_name(start);
                }
                let resp = req.send().await.map_err(|e| AppError::AwsError {
                    code: None,
                    message: format!("Failed to list tables: {}", e),
                    retryable: false,
                })?;

                let page_names = resp.table_names();
                all_table_names.extend(page_names.iter().map(|s| s.to_string()));

                if let Some(next_start) = resp.last_evaluated_table_name() {
                    last_eval_name = Some(next_start.to_string());
                } else {
                    break;
                }
            }
        }

        // Concurrently describe tables in batches of 20 for maximum speed
        let mut summaries = Vec::with_capacity(all_table_names.len());
        for chunk in all_table_names.chunks(20) {
            let mut join_set = tokio::task::JoinSet::new();
            for name in chunk {
                let client_clone = client.clone();
                let table_name = name.clone();
                join_set.spawn(async move {
                    if let Ok(desc) = client_clone.describe_table().table_name(&table_name).send().await {
                        if let Some(t) = desc.table() {
                            let mut pk = "unknown".to_string();
                            let mut sk = None;
                            for k in t.key_schema() {
                                if k.key_type().as_str() == "HASH" {
                                    pk = k.attribute_name().to_string();
                                } else if k.key_type().as_str() == "RANGE" {
                                    sk = Some(k.attribute_name().to_string());
                                }
                            }
                            return TableSummary {
                                name: table_name,
                                status: t.table_status().map(|s| s.as_str().to_string()).unwrap_or_else(|| "ACTIVE".to_string()),
                                item_count: t.item_count(),
                                size_bytes: t.table_size_bytes(),
                                partition_key: pk,
                                sort_key: sk,
                            };
                        }
                    }

                    TableSummary {
                        name: table_name,
                        status: "ACTIVE".to_string(),
                        item_count: None,
                        size_bytes: None,
                        partition_key: "PK".to_string(),
                        sort_key: None,
                    }
                });
            }

            while let Some(res) = join_set.join_next().await {
                if let Ok(summary) = res {
                    summaries.push(summary);
                }
            }
        }

        // Sort by table name alphabetically
        summaries.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));

        Ok((summaries, final_last_name))
    }

    pub async fn describe_table(
        profile: &str,
        region: &str,
        table_name: &str,
    ) -> Result<TableMetadata, AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        let resp = client
            .describe_table()
            .table_name(table_name)
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to describe table '{}': {}", table_name, e),
                retryable: false,
            })?;

        let table_desc = resp.table().ok_or_else(|| AppError::AwsError {
            code: None,
            message: format!("Table '{}' description not found", table_name),
            retryable: false,
        })?;

        let mut key_schema_elements = Vec::new();
        let mut pk_name = String::new();
        let mut sk_name = None;

        for ks in table_desc.key_schema() {
            let name = ks.attribute_name().to_string();
            let k_type = ks.key_type().as_str().to_string();
            if k_type == "HASH" {
                pk_name = name.clone();
            } else if k_type == "RANGE" {
                sk_name = Some(name.clone());
            }
            key_schema_elements.push(KeySchemaElement {
                attribute_name: name,
                key_type: k_type,
            });
        }

        let mut attr_defs = Vec::new();
        let mut pk_type = "S".to_string();
        let mut sk_type = None;

        for ad in table_desc.attribute_definitions() {
            let name = ad.attribute_name().to_string();
            let a_type = ad.attribute_type().as_str().to_string();
            if name == pk_name {
                pk_type = a_type.clone();
            }
            if Some(&name) == sk_name.as_ref() {
                sk_type = Some(a_type.clone());
            }
            attr_defs.push(AttributeDefinition {
                attribute_name: name,
                attribute_type: a_type,
            });
        }

        let mut gsis = Vec::new();
        for gsi in table_desc.global_secondary_indexes() {
            let mut gsi_pk = String::new();
            let mut gsi_sk = None;
            let mut gsi_keys = Vec::new();

            for ks in gsi.key_schema() {
                let name = ks.attribute_name().to_string();
                let k_type = ks.key_type().as_str().to_string();
                if k_type == "HASH" {
                    gsi_pk = name.clone();
                } else if k_type == "RANGE" {
                    gsi_sk = Some(name.clone());
                }
                gsi_keys.push(KeySchemaElement {
                    attribute_name: name,
                    key_type: k_type,
                });
            }

            let proj = gsi.projection().map(|p| ProjectionInfo {
                projection_type: p.projection_type().map(|s| s.as_str().to_string()).unwrap_or_else(|| "ALL".to_string()),
                non_key_attributes: Some(p.non_key_attributes().to_vec()),
            }).unwrap_or(ProjectionInfo {
                projection_type: "ALL".to_string(),
                non_key_attributes: None,
            });

            let prov = gsi.provisioned_throughput().map(|pt| ProvisionedThroughputSummary {
                read_capacity_units: pt.read_capacity_units().unwrap_or(0),
                write_capacity_units: pt.write_capacity_units().unwrap_or(0),
            });

            gsis.push(IndexMetadata {
                index_name: gsi.index_name().unwrap_or("").to_string(),
                index_type: "GSI".to_string(),
                partition_key: gsi_pk,
                sort_key: gsi_sk,
                key_schema: gsi_keys,
                projection: proj,
                status: gsi.index_status().map(|s| s.as_str().to_string()),
                item_count: gsi.item_count(),
                size_bytes: gsi.index_size_bytes(),
                provisioned_throughput: prov,
            });
        }

        let mut lsis = Vec::new();
        for lsi in table_desc.local_secondary_indexes() {
            let mut lsi_pk = String::new();
            let mut lsi_sk = None;
            let mut lsi_keys = Vec::new();

            for ks in lsi.key_schema() {
                let name = ks.attribute_name().to_string();
                let k_type = ks.key_type().as_str().to_string();
                if k_type == "HASH" {
                    lsi_pk = name.clone();
                } else if k_type == "RANGE" {
                    lsi_sk = Some(name.clone());
                }
                lsi_keys.push(KeySchemaElement {
                    attribute_name: name,
                    key_type: k_type,
                });
            }

            let proj = lsi.projection().map(|p| ProjectionInfo {
                projection_type: p.projection_type().map(|s| s.as_str().to_string()).unwrap_or_else(|| "ALL".to_string()),
                non_key_attributes: Some(p.non_key_attributes().to_vec()),
            }).unwrap_or(ProjectionInfo {
                projection_type: "ALL".to_string(),
                non_key_attributes: None,
            });

            lsis.push(IndexMetadata {
                index_name: lsi.index_name().unwrap_or("").to_string(),
                index_type: "LSI".to_string(),
                partition_key: lsi_pk,
                sort_key: lsi_sk,
                key_schema: lsi_keys,
                projection: proj,
                status: Some("ACTIVE".to_string()),
                item_count: lsi.item_count(),
                size_bytes: lsi.index_size_bytes(),
                provisioned_throughput: None,
            });
        }

        let billing_mode = BillingModeSummary {
            mode: table_desc.billing_mode_summary().and_then(|b| b.billing_mode().map(|s| s.as_str().to_string())).unwrap_or_else(|| "PAY_PER_REQUEST".to_string()),
            provisioned_throughput: table_desc.provisioned_throughput().map(|pt| ProvisionedThroughputSummary {
                read_capacity_units: pt.read_capacity_units().unwrap_or(0),
                write_capacity_units: pt.write_capacity_units().unwrap_or(0),
            }),
        };

        // Query TTL status
        let ttl_desc = match client.describe_time_to_live().table_name(table_name).send().await {
            Ok(ttl_resp) => ttl_resp.time_to_live_description().map(|t| TtlDescription {
                status: t.time_to_live_status().map(|s| s.as_str().to_string()).unwrap_or_else(|| "DISABLED".to_string()),
                attribute_name: t.attribute_name().map(|s| s.to_string()),
            }),
            Err(_) => None,
        };

        let stream_spec = table_desc.stream_specification().map(|ss| StreamSpecificationSummary {
            stream_enabled: ss.stream_enabled(),
            stream_view_type: ss.stream_view_type().map(|s| s.as_str().to_string()),
        });

        let creation_time = table_desc.creation_date_time().map(|d| d.to_string());

        let raw_json = serde_json::to_string_pretty(&serde_json::json!({
            "TableName": table_desc.table_name(),
            "TableArn": table_desc.table_arn(),
            "TableStatus": table_desc.table_status().map(|s| s.as_str()),
            "KeySchema": key_schema_elements,
            "AttributeDefinitions": attr_defs,
            "GlobalSecondaryIndexes": gsis,
            "LocalSecondaryIndexes": lsis,
            "BillingMode": billing_mode,
            "ItemCount": table_desc.item_count(),
            "TableSizeBytes": table_desc.table_size_bytes(),
            "CreationDateTime": creation_time,
            "TimeToLive": ttl_desc,
        })).ok();

        Ok(TableMetadata {
            table_name: table_name.to_string(),
            table_arn: table_desc.table_arn().map(|s| s.to_string()),
            region: region.to_string(),
            table_status: table_desc.table_status().map(|s| s.as_str().to_string()).unwrap_or_else(|| "ACTIVE".to_string()),
            partition_key: pk_name,
            partition_key_type: pk_type,
            sort_key: sk_name,
            sort_key_type: sk_type,
            key_schema: key_schema_elements,
            attribute_definitions: attr_defs,
            global_secondary_indexes: gsis,
            local_secondary_indexes: lsis,
            billing_mode,
            item_count: table_desc.item_count(),
            table_size_bytes: table_desc.table_size_bytes(),
            creation_date_time: creation_time,
            stream_specification: stream_spec,
            ttl: ttl_desc,
            raw_json,
        })
    }

    pub async fn execute_query(
        profile: &str,
        region: &str,
        table_name: &str,
        index_name: Option<&str>,
        key_condition_expression: &str,
        filter_expression: Option<&str>,
        expression_attribute_names: &HashMap<String, String>,
        expression_attribute_values: &HashMap<String, DynamoValue>,
        limit: u32,
        exclusive_start_key: Option<&HashMap<String, DynamoValue>>,
        consistent_read: Option<bool>,
        scan_index_forward: Option<bool>,
    ) -> Result<QueryResult, AppError> {
        if limit == 0 {
            return Err(AppError::ValidationError {
                field: Some("limit".to_string()),
                message: "Query limit must be greater than 0".to_string(),
            });
        }

        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;
        let start_time = Instant::now();

        let mut req = client
            .query()
            .table_name(table_name)
            .key_condition_expression(key_condition_expression)
            .limit(limit as i32)
            .return_consumed_capacity(ReturnConsumedCapacity::Total);

        if let Some(idx) = index_name {
            req = req.index_name(idx);
        }

        if let Some(filt) = filter_expression {
            if !filt.trim().is_empty() {
                req = req.filter_expression(filt);
            }
        }

        for (k, v) in expression_attribute_names {
            req = req.expression_attribute_names(k, v);
        }

        for (k, v) in expression_attribute_values {
            req = req.expression_attribute_values(k, v.to_attribute_value());
        }

        if let Some(start_key) = exclusive_start_key {
            for (k, v) in start_key {
                req = req.exclusive_start_key(k, v.to_attribute_value());
            }
        }

        if let Some(cr) = consistent_read {
            req = req.consistent_read(cr);
        }

        if let Some(sif) = scan_index_forward {
            req = req.scan_index_forward(sif);
        }

        let resp = req.send().await.map_err(|e| AppError::AwsError {
            code: None,
            message: format!("Query execution failed: {}", e),
            retryable: false,
        })?;

        let elapsed = start_time.elapsed().as_millis() as u64;

        let mut items = Vec::new();
        for item_map in resp.items() {
            let mut row = HashMap::new();
            for (k, v) in item_map {
                row.insert(k.clone(), DynamoValue::from_attribute_value(v));
            }
            items.push(row);
        }

        let last_eval_key = resp.last_evaluated_key().map(|m| {
            let mut res = HashMap::new();
            for (k, v) in m {
                res.insert(k.clone(), DynamoValue::from_attribute_value(v));
            }
            res
        });

        let consumed_capacity = resp.consumed_capacity().map(|cc| ConsumedCapacitySummary {
            table_name: cc.table_name().map(|s| s.to_string()),
            capacity_units: cc.capacity_units(),
            read_capacity_units: cc.read_capacity_units(),
            write_capacity_units: cc.write_capacity_units(),
        });

        Ok(QueryResult {
            items,
            count: resp.count(),
            scanned_count: resp.scanned_count(),
            last_evaluated_key: last_eval_key,
            consumed_capacity,
            execution_time_ms: elapsed,
        })
    }

    pub async fn execute_scan(
        profile: &str,
        region: &str,
        table_name: &str,
        index_name: Option<&str>,
        filter_expression: Option<&str>,
        expression_attribute_names: &HashMap<String, String>,
        expression_attribute_values: &HashMap<String, DynamoValue>,
        limit: u32,
        exclusive_start_key: Option<&HashMap<String, DynamoValue>>,
        consistent_read: Option<bool>,
    ) -> Result<QueryResult, AppError> {
        if limit == 0 {
            return Err(AppError::ValidationError {
                field: Some("limit".to_string()),
                message: "Scan limit must be greater than 0".to_string(),
            });
        }

        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;
        let start_time = Instant::now();

        let mut req = client
            .scan()
            .table_name(table_name)
            .limit(limit as i32)
            .return_consumed_capacity(ReturnConsumedCapacity::Total);

        if let Some(idx) = index_name {
            req = req.index_name(idx);
        }

        if let Some(filt) = filter_expression {
            if !filt.trim().is_empty() {
                req = req.filter_expression(filt);
            }
        }

        for (k, v) in expression_attribute_names {
            req = req.expression_attribute_names(k, v);
        }

        for (k, v) in expression_attribute_values {
            req = req.expression_attribute_values(k, v.to_attribute_value());
        }

        if let Some(start_key) = exclusive_start_key {
            for (k, v) in start_key {
                req = req.exclusive_start_key(k, v.to_attribute_value());
            }
        }

        if let Some(cr) = consistent_read {
            req = req.consistent_read(cr);
        }

        let resp = req.send().await.map_err(|e| AppError::AwsError {
            code: None,
            message: format!("Scan execution failed: {}", e),
            retryable: false,
        })?;

        let elapsed = start_time.elapsed().as_millis() as u64;

        let mut items = Vec::new();
        for item_map in resp.items() {
            let mut row = HashMap::new();
            for (k, v) in item_map {
                row.insert(k.clone(), DynamoValue::from_attribute_value(v));
            }
            items.push(row);
        }

        let last_eval_key = resp.last_evaluated_key().map(|m| {
            let mut res = HashMap::new();
            for (k, v) in m {
                res.insert(k.clone(), DynamoValue::from_attribute_value(v));
            }
            res
        });

        let consumed_capacity = resp.consumed_capacity().map(|cc| ConsumedCapacitySummary {
            table_name: cc.table_name().map(|s| s.to_string()),
            capacity_units: cc.capacity_units(),
            read_capacity_units: cc.read_capacity_units(),
            write_capacity_units: cc.write_capacity_units(),
        });

        Ok(QueryResult {
            items,
            count: resp.count(),
            scanned_count: resp.scanned_count(),
            last_evaluated_key: last_eval_key,
            consumed_capacity,
            execution_time_ms: elapsed,
        })
    }

    pub async fn get_item(
        profile: &str,
        region: &str,
        table_name: &str,
        key: &HashMap<String, DynamoValue>,
        consistent_read: Option<bool>,
    ) -> Result<Option<HashMap<String, DynamoValue>>, AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        let mut req = client.get_item().table_name(table_name);
        for (k, v) in key {
            req = req.key(k, v.to_attribute_value());
        }
        if let Some(cr) = consistent_read {
            req = req.consistent_read(cr);
        }

        let resp = req.send().await.map_err(|e| AppError::AwsError {
            code: None,
            message: format!("GetItem failed: {}", e),
            retryable: false,
        })?;

        let item = resp.item().map(|m| {
            let mut res = HashMap::new();
            for (k, v) in m {
                res.insert(k.clone(), DynamoValue::from_attribute_value(v));
            }
            res
        });

        Ok(item)
    }

    pub async fn put_item(
        profile: &str,
        region: &str,
        table_name: &str,
        item: &HashMap<String, DynamoValue>,
        condition_expression: Option<&str>,
    ) -> Result<(), AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        let mut req = client.put_item().table_name(table_name);
        for (k, v) in item {
            req = req.item(k, v.to_attribute_value());
        }
        if let Some(ce) = condition_expression {
            if !ce.trim().is_empty() {
                req = req.condition_expression(ce);
            }
        }

        req.send().await.map_err(|e| AppError::AwsError {
            code: None,
            message: format!("PutItem failed: {}", e),
            retryable: false,
        })?;

        Ok(())
    }

    pub async fn update_item(
        profile: &str,
        region: &str,
        table_name: &str,
        key: &HashMap<String, DynamoValue>,
        update_expression: &str,
        condition_expression: Option<&str>,
        expression_attribute_names: Option<&HashMap<String, String>>,
        expression_attribute_values: Option<&HashMap<String, DynamoValue>>,
    ) -> Result<(), AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        let mut req = client
            .update_item()
            .table_name(table_name)
            .update_expression(update_expression);

        for (k, v) in key {
            req = req.key(k, v.to_attribute_value());
        }

        if let Some(ce) = condition_expression {
            if !ce.trim().is_empty() {
                req = req.condition_expression(ce);
            }
        }

        if let Some(names) = expression_attribute_names {
            for (k, v) in names {
                req = req.expression_attribute_names(k, v);
            }
        }

        if let Some(values) = expression_attribute_values {
            for (k, v) in values {
                req = req.expression_attribute_values(k, v.to_attribute_value());
            }
        }

        req.send().await.map_err(|e| AppError::AwsError {
            code: None,
            message: format!("UpdateItem failed: {}", e),
            retryable: false,
        })?;

        Ok(())
    }

    pub async fn delete_item(
        profile: &str,
        region: &str,
        table_name: &str,
        key: &HashMap<String, DynamoValue>,
        condition_expression: Option<&str>,
    ) -> Result<(), AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        let mut req = client.delete_item().table_name(table_name);
        for (k, v) in key {
            req = req.key(k, v.to_attribute_value());
        }
        if let Some(ce) = condition_expression {
            if !ce.trim().is_empty() {
                req = req.condition_expression(ce);
            }
        }

        req.send().await.map_err(|e| AppError::AwsError {
            code: None,
            message: format!("DeleteItem failed: {}", e),
            retryable: false,
        })?;

        Ok(())
    }

    pub async fn batch_write(
        profile: &str,
        region: &str,
        table_name: &str,
        put_items: &[HashMap<String, DynamoValue>],
        delete_keys: &[HashMap<String, DynamoValue>],
    ) -> Result<usize, AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        let mut write_requests = Vec::new();

        for item in put_items {
            let mut av_item = HashMap::new();
            for (k, v) in item {
                av_item.insert(k.clone(), v.to_attribute_value());
            }
            write_requests.push(
                WriteRequest::builder()
                    .put_request(PutRequest::builder().set_item(Some(av_item)).build().map_err(|e| AppError::InternalError { message: e.to_string() })?)
                    .build(),
            );
        }

        for key in delete_keys {
            let mut av_key = HashMap::new();
            for (k, v) in key {
                av_key.insert(k.clone(), v.to_attribute_value());
            }
            write_requests.push(
                WriteRequest::builder()
                    .delete_request(DeleteRequest::builder().set_key(Some(av_key)).build().map_err(|e| AppError::InternalError { message: e.to_string() })?)
                    .build(),
            );
        }

        let total_requests = write_requests.len();

        // DynamoDB BatchWriteItem processes up to 25 items per request
        for chunk in write_requests.chunks(25) {
            let mut request_items = HashMap::new();
            request_items.insert(table_name.to_string(), chunk.to_vec());

            let mut unprocessed = request_items;
            let mut retries = 0;

            while !unprocessed.is_empty() && retries < 5 {
                let resp = client
                    .batch_write_item()
                    .set_request_items(Some(unprocessed.clone()))
                    .send()
                    .await
                    .map_err(|e| AppError::AwsError {
                        code: None,
                        message: format!("BatchWriteItem failed: {}", e),
                        retryable: true,
                    })?;

                unprocessed = resp.unprocessed_items().unwrap_or(&HashMap::new()).clone();

                if !unprocessed.is_empty() {
                    retries += 1;
                    tokio::time::sleep(tokio::time::Duration::from_millis(100 * (1 << retries))).await;
                }
            }

            if !unprocessed.is_empty() {
                return Err(AppError::AwsError {
                    code: Some("ProvisionedThroughputExceeded".to_string()),
                    message: "BatchWriteItem had unprocessed items after max retries".to_string(),
                    retryable: true,
                });
            }
        }

        Ok(total_requests)
    }

    // -------------------------------------------------------------------------
    // TABLE ADMINISTRATIVE & MANAGEMENT METHODS
    // -------------------------------------------------------------------------

    pub async fn delete_table(profile: &str, region: &str, table_name: &str) -> Result<(), AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;
        client
            .delete_table()
            .table_name(table_name)
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to delete table '{}': {}", table_name, e),
                retryable: false,
            })?;
        Ok(())
    }

    pub async fn update_billing_mode(
        profile: &str,
        region: &str,
        table_name: &str,
        billing_mode: &str,
        rcu: Option<i64>,
        wcu: Option<i64>,
    ) -> Result<(), AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;
        let mut req = client.update_table().table_name(table_name);

        if billing_mode.eq_ignore_ascii_case("PROVISIONED") {
            req = req.billing_mode(BillingMode::Provisioned);
            req = req.provisioned_throughput(
                ProvisionedThroughput::builder()
                    .read_capacity_units(rcu.unwrap_or(5))
                    .write_capacity_units(wcu.unwrap_or(5))
                    .build()
                    .map_err(|e| AppError::InternalError { message: e.to_string() })?,
            );
        } else {
            req = req.billing_mode(BillingMode::PayPerRequest);
        }

        req.send().await.map_err(|e| AppError::AwsError {
            code: None,
            message: format!("Failed to update billing mode: {}", e),
            retryable: false,
        })?;
        Ok(())
    }

    pub async fn update_warm_throughput(
        profile: &str,
        region: &str,
        table_name: &str,
        read_units_per_sec: Option<i64>,
        write_units_per_sec: Option<i64>,
    ) -> Result<(), AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;
        let mut warm_builder = WarmThroughput::builder();
        if let Some(r) = read_units_per_sec {
            warm_builder = warm_builder.read_units_per_second(r);
        }
        if let Some(w) = write_units_per_sec {
            warm_builder = warm_builder.write_units_per_second(w);
        }

        client
            .update_table()
            .table_name(table_name)
            .warm_throughput(warm_builder.build())
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to update warm throughput: {}", e),
                retryable: false,
            })?;
        Ok(())
    }

    pub async fn update_deletion_protection(
        profile: &str,
        region: &str,
        table_name: &str,
        deletion_protection_enabled: bool,
    ) -> Result<(), AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;
        client
            .update_table()
            .table_name(table_name)
            .deletion_protection_enabled(deletion_protection_enabled)
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to update deletion protection: {}", e),
                retryable: false,
            })?;
        Ok(())
    }

    pub async fn update_time_to_live(
        profile: &str,
        region: &str,
        table_name: &str,
        enabled: bool,
        attribute_name: &str,
    ) -> Result<(), AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;
        client
            .update_time_to_live()
            .table_name(table_name)
            .time_to_live_specification(
                TimeToLiveSpecification::builder()
                    .enabled(enabled)
                    .attribute_name(attribute_name)
                    .build()
                    .map_err(|e| AppError::InternalError { message: e.to_string() })?,
            )
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to update TTL: {}", e),
                retryable: false,
            })?;
        Ok(())
    }

    pub async fn list_tags_of_resource(
        profile: &str,
        region: &str,
        resource_arn: &str,
    ) -> Result<Vec<TagInfo>, AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;
        let resp = client
            .list_tags_of_resource()
            .resource_arn(resource_arn)
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to list tags: {}", e),
                retryable: false,
            })?;

        let tags = resp
            .tags()
            .iter()
            .map(|t| TagInfo {
                key: t.key().to_string(),
                value: t.value().to_string(),
            })
            .collect();
        Ok(tags)
    }

    pub async fn tag_resource(
        profile: &str,
        region: &str,
        resource_arn: &str,
        tags: &[TagInfo],
    ) -> Result<(), AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;
        let mut aws_tags = Vec::new();
        for t in tags {
            aws_tags.push(
                Tag::builder()
                    .key(&t.key)
                    .value(&t.value)
                    .build()
                    .map_err(|e| AppError::InternalError { message: e.to_string() })?,
            );
        }

        client
            .tag_resource()
            .resource_arn(resource_arn)
            .set_tags(Some(aws_tags))
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to tag resource: {}", e),
                retryable: false,
            })?;
        Ok(())
    }

    pub async fn untag_resource(
        profile: &str,
        region: &str,
        resource_arn: &str,
        tag_keys: &[String],
    ) -> Result<(), AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;
        client
            .untag_resource()
            .resource_arn(resource_arn)
            .set_tag_keys(Some(tag_keys.to_vec()))
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to untag resource: {}", e),
                retryable: false,
            })?;
        Ok(())
    }

    pub async fn create_global_secondary_index(
        profile: &str,
        region: &str,
        table_name: &str,
        index_name: &str,
        partition_key: &str,
        partition_key_type: &str,
        sort_key: Option<&str>,
        sort_key_type: Option<&str>,
        projection_type: &str,
        non_key_attributes: Option<&[String]>,
        rcu: Option<i64>,
        wcu: Option<i64>,
    ) -> Result<(), AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        let mut key_schema = vec![
            AwsKeySchema::builder()
                .attribute_name(partition_key)
                .key_type(KeyType::Hash)
                .build()
                .map_err(|e| AppError::InternalError { message: e.to_string() })?,
        ];

        let mut attr_defs = vec![
            AwsAttrDef::builder()
                .attribute_name(partition_key)
                .attribute_type(match partition_key_type.to_uppercase().as_str() {
                    "N" => ScalarAttributeType::N,
                    "B" => ScalarAttributeType::B,
                    _ => ScalarAttributeType::S,
                })
                .build()
                .map_err(|e| AppError::InternalError { message: e.to_string() })?,
        ];

        if let Some(sk) = sort_key {
            key_schema.push(
                AwsKeySchema::builder()
                    .attribute_name(sk)
                    .key_type(KeyType::Range)
                    .build()
                    .map_err(|e| AppError::InternalError { message: e.to_string() })?,
            );
            attr_defs.push(
                AwsAttrDef::builder()
                    .attribute_name(sk)
                    .attribute_type(match sort_key_type.unwrap_or("S").to_uppercase().as_str() {
                        "N" => ScalarAttributeType::N,
                        "B" => ScalarAttributeType::B,
                        _ => ScalarAttributeType::S,
                    })
                    .build()
                    .map_err(|e| AppError::InternalError { message: e.to_string() })?,
            );
        }

        let mut proj_builder = Projection::builder();
        match projection_type.to_uppercase().as_str() {
            "KEYS_ONLY" => proj_builder = proj_builder.projection_type(ProjectionType::KeysOnly),
            "INCLUDE" => {
                proj_builder = proj_builder.projection_type(ProjectionType::Include);
                if let Some(attrs) = non_key_attributes {
                    proj_builder = proj_builder.set_non_key_attributes(Some(attrs.to_vec()));
                }
            }
            _ => proj_builder = proj_builder.projection_type(ProjectionType::All),
        }

        let mut create_gsi_builder = CreateGlobalSecondaryIndexAction::builder()
            .index_name(index_name)
            .set_key_schema(Some(key_schema))
            .projection(proj_builder.build());

        if let (Some(r), Some(w)) = (rcu, wcu) {
            create_gsi_builder = create_gsi_builder.provisioned_throughput(
                ProvisionedThroughput::builder()
                    .read_capacity_units(r)
                    .write_capacity_units(w)
                    .build()
                    .map_err(|e| AppError::InternalError { message: e.to_string() })?,
            );
        }

        let update = GlobalSecondaryIndexUpdate::builder()
            .create(create_gsi_builder.build().map_err(|e| AppError::InternalError { message: e.to_string() })?)
            .build();

        client
            .update_table()
            .table_name(table_name)
            .set_attribute_definitions(Some(attr_defs))
            .global_secondary_index_updates(update)
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to create GSI '{}': {}", index_name, e),
                retryable: false,
            })?;

        Ok(())
    }

    pub async fn delete_global_secondary_index(
        profile: &str,
        region: &str,
        table_name: &str,
        index_name: &str,
    ) -> Result<(), AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        let update = GlobalSecondaryIndexUpdate::builder()
            .delete(
                DeleteGlobalSecondaryIndexAction::builder()
                    .index_name(index_name)
                    .build()
                    .map_err(|e| AppError::InternalError { message: e.to_string() })?,
            )
            .build();

        client
            .update_table()
            .table_name(table_name)
            .global_secondary_index_updates(update)
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to delete GSI '{}': {}", index_name, e),
                retryable: false,
            })?;

        Ok(())
    }

    pub async fn update_global_secondary_index_capacity(
        profile: &str,
        region: &str,
        table_name: &str,
        index_name: &str,
        rcu: i64,
        wcu: i64,
    ) -> Result<(), AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        let update = GlobalSecondaryIndexUpdate::builder()
            .update(
                UpdateGlobalSecondaryIndexAction::builder()
                    .index_name(index_name)
                    .provisioned_throughput(
                        ProvisionedThroughput::builder()
                            .read_capacity_units(rcu)
                            .write_capacity_units(wcu)
                            .build()
                            .map_err(|e| AppError::InternalError { message: e.to_string() })?,
                    )
                    .build()
                    .map_err(|e| AppError::InternalError { message: e.to_string() })?,
            )
            .build();

        client
            .update_table()
            .table_name(table_name)
            .global_secondary_index_updates(update)
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to update GSI capacity: {}", e),
                retryable: false,
            })?;

        Ok(())
    }

    pub async fn describe_continuous_backups(
        profile: &str,
        region: &str,
        table_name: &str,
    ) -> Result<ContinuousBackupsSummary, AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        let resp = client
            .describe_continuous_backups()
            .table_name(table_name)
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to describe continuous backups: {}", e),
                retryable: false,
            })?;

        let pitr_status = resp
            .continuous_backups_description()
            .and_then(|cb| cb.point_in_time_recovery_description())
            .and_then(|p| p.point_in_time_recovery_status())
            .map(|s| s.as_str().to_string())
            .unwrap_or_else(|| "DISABLED".to_string());

        let earliest = resp
            .continuous_backups_description()
            .and_then(|cb| cb.point_in_time_recovery_description())
            .and_then(|p| p.earliest_restorable_date_time())
            .map(|d| d.to_string());

        let latest = resp
            .continuous_backups_description()
            .and_then(|cb| cb.point_in_time_recovery_description())
            .and_then(|p| p.latest_restorable_date_time())
            .map(|d| d.to_string());

        Ok(ContinuousBackupsSummary {
            point_in_time_recovery_status: pitr_status,
            earliest_restorable_date_time: earliest,
            latest_restorable_date_time: latest,
        })
    }

    pub async fn update_continuous_backups(
        profile: &str,
        region: &str,
        table_name: &str,
        enabled: bool,
    ) -> Result<(), AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        client
            .update_continuous_backups()
            .table_name(table_name)
            .point_in_time_recovery_specification(
                aws_sdk_dynamodb::types::PointInTimeRecoverySpecification::builder()
                    .point_in_time_recovery_enabled(enabled)
                    .build()
                    .map_err(|e| AppError::InternalError { message: e.to_string() })?,
            )
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to update PITR: {}", e),
                retryable: false,
            })?;

        Ok(())
    }

    pub async fn create_backup(
        profile: &str,
        region: &str,
        table_name: &str,
        backup_name: &str,
    ) -> Result<BackupInfo, AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        let resp = client
            .create_backup()
            .table_name(table_name)
            .backup_name(backup_name)
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to create backup: {}", e),
                retryable: false,
            })?;

        let details = resp
            .backup_details()
            .ok_or_else(|| AppError::InternalError { message: "Missing backup details".to_string() })?;

        Ok(BackupInfo {
            backup_arn: details.backup_arn().to_string(),
            backup_name: details.backup_name().to_string(),
            table_name: table_name.to_string(),
            backup_status: details.backup_status().as_str().to_string(),
            backup_size_bytes: details.backup_size_bytes(),
            backup_creation_date_time: Some(details.backup_creation_date_time().to_string()),
        })
    }

    pub async fn list_backups(
        profile: &str,
        region: &str,
        table_name: &str,
    ) -> Result<Vec<BackupInfo>, AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        let resp = client
            .list_backups()
            .table_name(table_name)
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to list backups: {}", e),
                retryable: false,
            })?;

        let list = resp
            .backup_summaries()
            .iter()
            .map(|b| BackupInfo {
                backup_arn: b.backup_arn().unwrap_or("").to_string(),
                backup_name: b.backup_name().unwrap_or("").to_string(),
                table_name: b.table_name().unwrap_or("").to_string(),
                backup_status: b.backup_status().map(|s| s.as_str().to_string()).unwrap_or_else(|| "AVAILABLE".to_string()),
                backup_size_bytes: b.backup_size_bytes(),
                backup_creation_date_time: b.backup_creation_date_time().map(|d| d.to_string()),
            })
            .collect();

        Ok(list)
    }

    pub async fn restore_table_from_backup(
        profile: &str,
        region: &str,
        target_table_name: &str,
        backup_arn: &str,
    ) -> Result<(), AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        client
            .restore_table_from_backup()
            .target_table_name(target_table_name)
            .backup_arn(backup_arn)
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to restore table from backup: {}", e),
                retryable: false,
            })?;

        Ok(())
    }

    pub async fn export_table_to_point_in_time(
        profile: &str,
        region: &str,
        table_arn: &str,
        s3_bucket: &str,
        s3_prefix: Option<&str>,
        export_format: Option<&str>,
    ) -> Result<String, AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        let mut req = client
            .export_table_to_point_in_time()
            .table_arn(table_arn)
            .s3_bucket(s3_bucket);

        if let Some(prefix) = s3_prefix {
            if !prefix.trim().is_empty() {
                req = req.s3_prefix(prefix);
            }
        }

        if let Some(fmt) = export_format {
            if fmt.eq_ignore_ascii_case("ION") {
                req = req.export_format(ExportFormat::Ion);
            } else {
                req = req.export_format(ExportFormat::DynamodbJson);
            }
        }

        let resp = req.send().await.map_err(|e| AppError::AwsError {
            code: None,
            message: format!("Failed to start S3 export: {}", e),
            retryable: false,
        })?;

        let export_arn = resp
            .export_description()
            .and_then(|d| d.export_arn())
            .unwrap_or("")
            .to_string();

        Ok(export_arn)
    }

    pub async fn list_s3_exports(
        profile: &str,
        region: &str,
        table_arn: &str,
    ) -> Result<Vec<S3ExportSummary>, AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        let resp = client
            .list_exports()
            .table_arn(table_arn)
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to list S3 exports: {}", e),
                retryable: false,
            })?;

        let mut list = Vec::new();
        for exp in resp.export_summaries() {
            list.push(S3ExportSummary {
                export_arn: exp.export_arn().unwrap_or("").to_string(),
                export_status: exp.export_status().map(|s| s.as_str().to_string()).unwrap_or_else(|| "IN_PROGRESS".to_string()),
                start_time: None,
                end_time: None,
                s3_bucket: None,
                s3_prefix: None,
                export_format: None,
                billed_bytes_exported: None,
                item_count: None,
            });
        }

        Ok(list)
    }

    pub async fn update_table_stream(
        profile: &str,
        region: &str,
        table_name: &str,
        stream_enabled: bool,
        stream_view_type: Option<&str>,
    ) -> Result<(), AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        let mut spec_builder = StreamSpecification::builder().stream_enabled(stream_enabled);

        if stream_enabled {
            let view_type = match stream_view_type.unwrap_or("NEW_AND_OLD_IMAGES") {
                "NEW_IMAGE" => StreamViewType::NewImage,
                "OLD_IMAGE" => StreamViewType::OldImage,
                "KEYS_ONLY" => StreamViewType::KeysOnly,
                _ => StreamViewType::NewAndOldImages,
            };
            spec_builder = spec_builder.stream_view_type(view_type);
        }

        client
            .update_table()
            .table_name(table_name)
            .stream_specification(
                spec_builder.build().map_err(|e| AppError::InternalError { message: e.to_string() })?,
            )
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to update DynamoDB stream: {}", e),
                retryable: false,
            })?;

        Ok(())
    }

    pub async fn enable_kinesis_streaming(
        profile: &str,
        region: &str,
        table_name: &str,
        stream_arn: &str,
    ) -> Result<(), AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        client
            .enable_kinesis_streaming_destination()
            .table_name(table_name)
            .stream_arn(stream_arn)
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to enable Kinesis streaming destination: {}", e),
                retryable: false,
            })?;

        Ok(())
    }

    pub async fn disable_kinesis_streaming(
        profile: &str,
        region: &str,
        table_name: &str,
        stream_arn: &str,
    ) -> Result<(), AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        client
            .disable_kinesis_streaming_destination()
            .table_name(table_name)
            .stream_arn(stream_arn)
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to disable Kinesis streaming destination: {}", e),
                retryable: false,
            })?;

        Ok(())
    }

    pub async fn describe_kinesis_streaming(
        profile: &str,
        region: &str,
        table_name: &str,
    ) -> Result<Vec<KinesisDestinationSummary>, AppError> {
        let client = AwsClientFactory::create_dynamodb_client(profile, region).await;

        let resp = client
            .describe_kinesis_streaming_destination()
            .table_name(table_name)
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to describe Kinesis destinations: {}", e),
                retryable: false,
            })?;

        let mut list = Vec::new();
        for dest in resp.kinesis_data_stream_destinations() {
            list.push(KinesisDestinationSummary {
                stream_arn: dest.stream_arn().unwrap_or("").to_string(),
                destination_status: dest.destination_status().map(|s| s.as_str().to_string()).unwrap_or_else(|| "ACTIVE".to_string()),
            });
        }

        Ok(list)
    }

    pub async fn list_lambda_triggers(
        profile: &str,
        region: &str,
        stream_arn: &str,
    ) -> Result<Vec<LambdaTriggerSummary>, AppError> {
        let client = AwsClientFactory::create_lambda_client(profile, region).await;

        let resp = client
            .list_event_source_mappings()
            .event_source_arn(stream_arn)
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to list Lambda event source mappings: {}", e),
                retryable: false,
            })?;

        let mut list = Vec::new();
        for m in resp.event_source_mappings() {
            list.push(LambdaTriggerSummary {
                uuid: m.uuid().unwrap_or("").to_string(),
                function_arn: m.function_arn().unwrap_or("").to_string(),
                state: m.state().unwrap_or("Enabled").to_string(),
                batch_size: m.batch_size(),
                last_modified: m.last_modified().map(|d| d.to_string()),
            });
        }

        Ok(list)
    }

    pub async fn create_lambda_trigger(
        profile: &str,
        region: &str,
        stream_arn: &str,
        function_name: &str,
        batch_size: Option<i32>,
        starting_position: Option<&str>,
    ) -> Result<String, AppError> {
        let client = AwsClientFactory::create_lambda_client(profile, region).await;

        let pos = match starting_position.unwrap_or("LATEST") {
            "TRIM_HORIZON" => EventSourcePosition::TrimHorizon,
            _ => EventSourcePosition::Latest,
        };

        let req = client
            .create_event_source_mapping()
            .event_source_arn(stream_arn)
            .function_name(function_name)
            .starting_position(pos)
            .batch_size(batch_size.unwrap_or(100));

        let resp = req.send().await.map_err(|e| AppError::AwsError {
            code: None,
            message: format!("Failed to create Lambda trigger: {}", e),
            retryable: false,
        })?;

        Ok(resp.uuid().unwrap_or("").to_string())
    }

    pub async fn delete_lambda_trigger(
        profile: &str,
        region: &str,
        uuid: &str,
    ) -> Result<(), AppError> {
        let client = AwsClientFactory::create_lambda_client(profile, region).await;

        client
            .delete_event_source_mapping()
            .uuid(uuid)
            .send()
            .await
            .map_err(|e| AppError::AwsError {
                code: None,
                message: format!("Failed to delete Lambda trigger: {}", e),
                retryable: false,
            })?;

        Ok(())
    }
}
