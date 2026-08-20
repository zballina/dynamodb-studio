import { safeInvoke } from "./client";

export async function cancelOperation(operationId: string): Promise<boolean> {
  return safeInvoke<boolean>("cancel_operation", { operationId });
}

export async function exportTable(
  operationId: string,
  profile: string,
  region: string,
  tableName: string,
  filePath: string,
  format: "JSON" | "DYNAMODB_JSON" | "CSV",
  pageSize: number = 50,
  filterExpression?: string
): Promise<void> {
  return safeInvoke<void>("export_table", {
    operationId,
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      file_path: filePath,
      format,
      page_size: pageSize,
      filter_expression: filterExpression,
    },
  });
}

export async function importFile(
  operationId: string,
  profile: string,
  region: string,
  tableName: string,
  filePath: string,
  format: "JSON" | "DYNAMODB_JSON" | "CSV",
  batchSize: number = 25
): Promise<number> {
  return safeInvoke<number>("import_file", {
    operationId,
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      file_path: filePath,
      format,
      batch_size: batchSize,
    },
  });
}
