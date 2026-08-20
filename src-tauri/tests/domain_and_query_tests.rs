use dynamodb_studio_lib::domain::execution_plan::OperationType;
use dynamodb_studio_lib::domain::table::{AttributeDefinition, BillingModeSummary, KeySchemaElement};
use dynamodb_studio_lib::domain::index::{IndexMetadata, ProjectionInfo};
use dynamodb_studio_lib::metadata::table_metadata::TableMetadata;
use dynamodb_studio_lib::models::dynamodb_value::DynamoValue;
use dynamodb_studio_lib::query_parser::ast::Expr;
use dynamodb_studio_lib::query_parser::parser::Parser;
use dynamodb_studio_lib::query_parser::planner::QueryPlanner;

fn create_mock_metadata() -> TableMetadata {
    TableMetadata {
        table_name: "users".to_string(),
        table_arn: Some("arn:aws:dynamodb:us-east-1:123456789012:table/users".to_string()),
        region: "us-east-1".to_string(),
        table_status: "ACTIVE".to_string(),
        partition_key: "id".to_string(),
        partition_key_type: "S".to_string(),
        sort_key: Some("created_at".to_string()),
        sort_key_type: Some("N".to_string()),
        key_schema: vec![
            KeySchemaElement {
                attribute_name: "id".to_string(),
                key_type: "HASH".to_string(),
            },
            KeySchemaElement {
                attribute_name: "created_at".to_string(),
                key_type: "RANGE".to_string(),
            },
        ],
        attribute_definitions: vec![
            AttributeDefinition {
                attribute_name: "id".to_string(),
                attribute_type: "S".to_string(),
            },
            AttributeDefinition {
                attribute_name: "created_at".to_string(),
                attribute_type: "N".to_string(),
            },
            AttributeDefinition {
                attribute_name: "email".to_string(),
                attribute_type: "S".to_string(),
            },
        ],
        global_secondary_indexes: vec![IndexMetadata {
            index_name: "EmailIndex".to_string(),
            index_type: "GSI".to_string(),
            partition_key: "email".to_string(),
            sort_key: None,
            key_schema: vec![KeySchemaElement {
                attribute_name: "email".to_string(),
                key_type: "HASH".to_string(),
            }],
            projection: ProjectionInfo {
                projection_type: "ALL".to_string(),
                non_key_attributes: None,
            },
            status: Some("ACTIVE".to_string()),
            item_count: Some(100),
            size_bytes: Some(1024),
            provisioned_throughput: None,
        }],
        local_secondary_indexes: vec![],
        billing_mode: BillingModeSummary {
            mode: "PAY_PER_REQUEST".to_string(),
            provisioned_throughput: None,
        },
        item_count: Some(1000),
        table_size_bytes: Some(50000),
        creation_date_time: Some("2026-01-01T00:00:00Z".to_string()),
        stream_specification: None,
        ttl: None,
        raw_json: None,
    }
}

#[test]
fn test_dynamo_value_number_precision_lossless() {
    let large_number = "900719925474099312345678901234567890.123456789";
    let val = DynamoValue::N(large_number.to_string());

    let json = val.to_dynamodb_json();
    assert_eq!(json["N"], large_number);

    let from_json = DynamoValue::from_json_value(&json);
    assert_eq!(from_json, val);
}

#[test]
fn test_parser_basic_equality() {
    let expr = Parser::parse_from_str("id = 'user-123'").unwrap();
    match expr {
        Expr::Comparison { left, op, right } => {
            assert_eq!(op.as_str(), "=");
            assert_eq!(left.to_expression_string(), "id");
            assert_eq!(right.to_expression_string(), "'user-123'");
        }
        _ => panic!("Expected Comparison"),
    }
}

#[test]
fn test_parser_pk_and_sk_conditions() {
    let expr = Parser::parse_from_str("id = 'u1' AND created_at >= 1700000000").unwrap();
    match expr {
        Expr::And(left, right) => {
            assert_eq!(left.to_expression_string(), "id = 'u1'");
            assert_eq!(right.to_expression_string(), "created_at >= 1700000000");
        }
        _ => panic!("Expected And"),
    }
}

#[test]
fn test_parser_between_and_begins_with() {
    let expr = Parser::parse_from_str("id = 'u1' AND created_at BETWEEN 100 AND 200").unwrap();
    assert!(expr.to_expression_string().contains("BETWEEN"));

    let expr2 = Parser::parse_from_str("begins_with(name, 'John')").unwrap();
    assert_eq!(expr2.to_expression_string(), "begins_with(name, 'John')");
}

#[test]
fn test_planner_detects_getitem() {
    let meta = create_mock_metadata();
    let planner = QueryPlanner::new(&meta);

    let plan = planner.plan(Some("id = 'u1' AND created_at = 12345"), Some(50), None).unwrap();
    assert_eq!(plan.operation_type, OperationType::GetItem);
    assert_eq!(plan.limit, 50);
}

#[test]
fn test_planner_detects_query() {
    let meta = create_mock_metadata();
    let planner = QueryPlanner::new(&meta);

    let plan = planner.plan(Some("id = 'u1' AND created_at > 12345"), Some(50), None).unwrap();
    assert_eq!(plan.operation_type, OperationType::Query);
    assert_eq!(plan.limit, 50);
    assert!(plan.key_condition_expression.is_some());
}

#[test]
fn test_planner_detects_gsi_query() {
    let meta = create_mock_metadata();
    let planner = QueryPlanner::new(&meta);

    let plan = planner.plan(Some("email = 'test@example.com'"), Some(20), None).unwrap();
    assert_eq!(plan.operation_type, OperationType::Query);
    assert_eq!(plan.index_name, Some("EmailIndex".to_string()));
    assert_eq!(plan.limit, 20);
}

#[test]
fn test_planner_fallback_to_scan() {
    let meta = create_mock_metadata();
    let planner = QueryPlanner::new(&meta);

    let plan = planner.plan(Some("status = 'ACTIVE'"), Some(50), None).unwrap();
    assert_eq!(plan.operation_type, OperationType::Scan);
    assert!(plan.is_scan);
    assert!(plan.scan_requires_confirmation);
    assert_eq!(plan.limit, 50);
}

#[test]
fn test_limit_safety_invariant() {
    let meta = create_mock_metadata();
    let planner = QueryPlanner::new(&meta);

    // Limit 0 MUST be rejected with error
    let res_zero = planner.plan(Some("id = 'u1'"), Some(0), None);
    assert!(res_zero.is_err());

    // Limit exceeding MAX_PAGE_SIZE must be clamped
    let plan_large = planner.plan(Some("id = 'u1'"), Some(10000), None).unwrap();
    assert_eq!(plan_large.limit, 500);

    // None limit defaults to DEFAULT_PAGE_SIZE (50)
    let plan_default = planner.plan(None, None, None).unwrap();
    assert_eq!(plan_default.limit, 50);
    assert_eq!(plan_default.operation_type, OperationType::Scan);
}
