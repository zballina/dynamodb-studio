export type DynamoValueWire =
  | { t: "S"; v: string }
  | { t: "N"; v: string }
  | { t: "B"; v: string }
  | { t: "BOOL"; v: boolean }
  | { t: "NULL" }
  | { t: "M"; v: Record<string, DynamoValueWire> }
  | { t: "L"; v: DynamoValueWire[] }
  | { t: "SS"; v: string[] }
  | { t: "NS"; v: string[] }
  | { t: "BS"; v: string[] };

export type DynamoValue = DynamoValueWire;

export type DynamoItem = Record<string, DynamoValue>;

export interface KeySchemaElement {
  attribute_name: string;
  key_type: "HASH" | "RANGE" | string;
}

export interface AttributeDefinition {
  attribute_name: string;
  attribute_type: "S" | "N" | "B" | string;
}

export interface ProvisionedThroughputSummary {
  read_capacity_units: number;
  write_capacity_units: number;
}

export interface BillingModeSummary {
  mode: "PAY_PER_REQUEST" | "PROVISIONED" | string;
  provisioned_throughput?: ProvisionedThroughputSummary;
}

export interface ProjectionInfo {
  projection_type: "ALL" | "KEYS_ONLY" | "INCLUDE" | string;
  non_key_attributes?: string[];
}

export interface IndexMetadata {
  index_name: string;
  index_type: "GSI" | "LSI" | string;
  partition_key: string;
  sort_key?: string;
  key_schema: KeySchemaElement[];
  projection: ProjectionInfo;
  status?: string;
  item_count?: number;
  size_bytes?: number;
  provisioned_throughput?: ProvisionedThroughputSummary;
}

export interface TtlDescription {
  status: string;
  attribute_name?: string;
}

export interface StreamSpecificationSummary {
  stream_enabled: boolean;
  stream_view_type?: string;
}

export interface TableSummary {
  name: string;
  status: string;
  item_count?: number;
  size_bytes?: number;
  partition_key: string;
  sort_key?: string;
}

export interface TableMetadata {
  table_name: string;
  table_arn?: string;
  region: string;
  table_status: string;
  partition_key: string;
  partition_key_type: string;
  sort_key?: string;
  sort_key_type?: string;
  key_schema: KeySchemaElement[];
  attribute_definitions: AttributeDefinition[];
  global_secondary_indexes: IndexMetadata[];
  local_secondary_indexes: IndexMetadata[];
  billing_mode: BillingModeSummary;
  item_count?: number;
  table_size_bytes?: number;
  creation_date_time?: string;
  stream_specification?: StreamSpecificationSummary;
  ttl?: TtlDescription;
  raw_json?: string;
}

export type OperationType = "GetItem" | "Query" | "Scan" | "FullScan";

export interface KeyConditionAnalysis {
  partition_key_name: string;
  partition_key_value?: DynamoValue;
  sort_key_name?: string;
  sort_key_operator?: string;
  sort_key_value?: DynamoValue;
  sort_key_value2?: DynamoValue;
}

export interface ExecutionPlan {
  operation_type: OperationType;
  table_name: string;
  index_name?: string;
  key_condition_expression?: string;
  filter_expression?: string;
  projection_expression?: string;
  expression_attribute_names: Record<string, string>;
  expression_attribute_values: Record<string, DynamoValue>;
  key_schema?: KeyConditionAnalysis;
  limit: number;
  reasons: string[];
  warnings: string[];
  is_scan: boolean;
  scan_requires_confirmation: boolean;
  estimated_cost_warning: boolean;
}

export interface ConsumedCapacitySummary {
  table_name?: string;
  capacity_units?: number;
  read_capacity_units?: number;
  write_capacity_units?: number;
}

export interface QueryResult {
  items: DynamoItem[];
  count: number;
  scanned_count: number;
  last_evaluated_key?: DynamoItem;
  consumed_capacity?: ConsumedCapacitySummary;
  execution_time_ms: number;
}

export type OperationStatus = "Created" | "Running" | "Cancelling" | "Cancelled" | "Completed" | "Failed";

export interface OperationProgress {
  operation_id: string;
  operation_type: string;
  table_name: string;
  status: OperationStatus;
  items_processed: number;
  pages_processed: number;
  total_items_estimated?: number;
  consumed_capacity: number;
  elapsed_time_ms: number;
  message?: string;
  error?: string;
}
