import { DynamoItem, DynamoValue, ExecutionPlan, QueryResult } from "../../types/dynamodb";
import { safeInvoke } from "./client";

export async function planQuery(
  profile: string,
  region: string,
  tableName: string,
  expression?: string,
  limit?: number,
  indexName?: string
): Promise<ExecutionPlan> {
  return safeInvoke<ExecutionPlan>("plan_query", {
    profile,
    region,
    tableName,
    expression,
    limit,
    indexName,
  });
}

export async function executeQuery(
  profile: string,
  region: string,
  tableName: string,
  options: {
    indexName?: string;
    expression?: string;
    limit: number;
    exclusiveStartKey?: DynamoItem;
    consistentRead?: boolean;
    scanIndexForward?: boolean;
  }
): Promise<QueryResult> {
  return safeInvoke<QueryResult>("execute_query", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      index_name: options.indexName,
      expression: options.expression,
      limit: options.limit,
      exclusive_start_key: options.exclusiveStartKey,
      consistent_read: options.consistentRead,
      scan_index_forward: options.scanIndexForward,
    },
  });
}

export async function executeScan(
  profile: string,
  region: string,
  tableName: string,
  options: {
    indexName?: string;
    filterExpression?: string;
    limit: number;
    exclusiveStartKey?: DynamoItem;
    consistentRead?: boolean;
  }
): Promise<QueryResult> {
  return safeInvoke<QueryResult>("execute_scan", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      index_name: options.indexName,
      filter_expression: options.filterExpression,
      limit: options.limit,
      exclusive_start_key: options.exclusiveStartKey,
      consistent_read: options.consistentRead,
    },
  });
}

export async function getItem(
  profile: string,
  region: string,
  tableName: string,
  key: Record<string, DynamoValue>,
  consistentRead?: boolean
): Promise<DynamoItem | null> {
  return safeInvoke<DynamoItem | null>("get_item", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      key,
      consistent_read: consistentRead,
    },
  });
}
