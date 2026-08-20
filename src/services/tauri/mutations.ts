import { DynamoItem, DynamoValue } from "../../types/dynamodb";
import { safeInvoke } from "./client";

export async function putItem(
  profile: string,
  region: string,
  tableName: string,
  item: DynamoItem,
  conditionExpression?: string
): Promise<void> {
  return safeInvoke<void>("put_item", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      item,
      condition_expression: conditionExpression,
    },
  });
}

export async function updateItem(
  profile: string,
  region: string,
  tableName: string,
  key: Record<string, DynamoValue>,
  updateExpression: string,
  options?: {
    conditionExpression?: string;
    expressionAttributeNames?: Record<string, string>;
    expressionAttributeValues?: Record<string, DynamoValue>;
  }
): Promise<void> {
  return safeInvoke<void>("update_item", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      key,
      update_expression: updateExpression,
      condition_expression: options?.conditionExpression,
      expression_attribute_names: options?.expressionAttributeNames,
      expression_attribute_values: options?.expressionAttributeValues,
    },
  });
}

export async function deleteItem(
  profile: string,
  region: string,
  tableName: string,
  key: Record<string, DynamoValue>,
  conditionExpression?: string
): Promise<void> {
  return safeInvoke<void>("delete_item", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      key,
      condition_expression: conditionExpression,
    },
  });
}

export async function batchWrite(
  profile: string,
  region: string,
  tableName: string,
  putItems: DynamoItem[],
  deleteKeys: Record<string, DynamoValue>[]
): Promise<number> {
  return safeInvoke<number>("batch_write", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      put_items: putItems,
      delete_keys: deleteKeys,
    },
  });
}
