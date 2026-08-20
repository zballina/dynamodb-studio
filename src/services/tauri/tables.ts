import { TableMetadata, TableSummary } from "../../types/dynamodb";
import { safeInvoke } from "./client";

export interface TagInfo {
  key: string;
  value: string;
}

export interface ContinuousBackupsSummary {
  point_in_time_recovery_status: string; // "ENABLED" | "DISABLED"
  earliest_restorable_date_time?: string;
  latest_restorable_date_time?: string;
}

export interface BackupInfo {
  backup_arn: string;
  backup_name: string;
  table_name: string;
  backup_status: string;
  backup_size_bytes?: number;
  backup_creation_date_time?: string;
}

export interface S3ExportSummary {
  export_arn: string;
  export_status: string;
  start_time?: string;
  end_time?: string;
  s3_bucket?: string;
  s3_prefix?: string;
  export_format?: string;
  billed_bytes_exported?: number;
  item_count?: number;
}

export interface KinesisDestinationSummary {
  stream_arn: string;
  destination_status: string;
}

export interface LambdaTriggerSummary {
  uuid: string;
  function_arn: string;
  state: string;
  batch_size?: number;
  last_modified?: string;
}

export async function listTables(
  profile: string,
  region: string,
  startTable?: string,
  limit?: number
): Promise<[TableSummary[], string | null]> {
  return safeInvoke<[TableSummary[], string | null]>("list_tables", {
    profile,
    region,
    startTable,
    limit,
  });
}

export async function getTableMetadata(
  profile: string,
  region: string,
  tableName: string,
  forceRefresh: boolean = false
): Promise<TableMetadata> {
  return safeInvoke<TableMetadata>("get_table_metadata", {
    profile,
    region,
    tableName,
    forceRefresh,
  });
}

export async function refreshTableMetadata(
  profile: string,
  region: string,
  tableName: string
): Promise<TableMetadata> {
  return safeInvoke<TableMetadata>("refresh_table_metadata", {
    profile,
    region,
    tableName,
  });
}

export async function deleteTable(
  profile: string,
  region: string,
  tableName: string
): Promise<void> {
  return safeInvoke<void>("delete_table", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
    },
  });
}

export async function updateBillingMode(
  profile: string,
  region: string,
  tableName: string,
  billingMode: "PAY_PER_REQUEST" | "PROVISIONED",
  readCapacityUnits?: number,
  writeCapacityUnits?: number
): Promise<void> {
  return safeInvoke<void>("update_billing_mode", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      billing_mode: billingMode,
      read_capacity_units: readCapacityUnits,
      write_capacity_units: writeCapacityUnits,
    },
  });
}

export async function updateWarmThroughput(
  profile: string,
  region: string,
  tableName: string,
  readUnitsPerSecond?: number,
  writeUnitsPerSecond?: number
): Promise<void> {
  return safeInvoke<void>("update_warm_throughput", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      read_units_per_second: readUnitsPerSecond,
      write_units_per_second: writeUnitsPerSecond,
    },
  });
}

export async function updateDeletionProtection(
  profile: string,
  region: string,
  tableName: string,
  deletionProtectionEnabled: boolean
): Promise<void> {
  return safeInvoke<void>("update_deletion_protection", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      deletion_protection_enabled: deletionProtectionEnabled,
    },
  });
}

export async function updateTimeToLive(
  profile: string,
  region: string,
  tableName: string,
  enabled: boolean,
  attributeName: string
): Promise<void> {
  return safeInvoke<void>("update_time_to_live", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      enabled,
      attribute_name: attributeName,
    },
  });
}

export async function listTags(
  profile: string,
  region: string,
  resourceArn: string
): Promise<TagInfo[]> {
  return safeInvoke<TagInfo[]>("list_tags", {
    profile,
    region,
    resourceArn,
  });
}

export async function tagResource(
  profile: string,
  region: string,
  resourceArn: string,
  tags: TagInfo[]
): Promise<void> {
  return safeInvoke<void>("tag_resource", {
    payload: {
      connection_profile: profile,
      region,
      resource_arn: resourceArn,
      tags,
    },
  });
}

export async function untagResource(
  profile: string,
  region: string,
  resourceArn: string,
  tagKeys: string[]
): Promise<void> {
  return safeInvoke<void>("untag_resource", {
    payload: {
      connection_profile: profile,
      region,
      resource_arn: resourceArn,
      tag_keys: tagKeys,
    },
  });
}

export async function createGsi(
  profile: string,
  region: string,
  tableName: string,
  indexName: string,
  partitionKey: string,
  partitionKeyType: string,
  sortKey?: string,
  sortKeyType?: string,
  projectionType: string = "ALL",
  nonKeyAttributes?: string[],
  readCapacityUnits?: number,
  writeCapacityUnits?: number
): Promise<void> {
  return safeInvoke<void>("create_gsi", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      index_name: indexName,
      partition_key: partitionKey,
      partition_key_type: partitionKeyType,
      sort_key: sortKey,
      sort_key_type: sortKeyType,
      projection_type: projectionType,
      non_key_attributes: nonKeyAttributes,
      read_capacity_units: readCapacityUnits,
      write_capacity_units: writeCapacityUnits,
    },
  });
}

export async function deleteGsi(
  profile: string,
  region: string,
  tableName: string,
  indexName: string
): Promise<void> {
  return safeInvoke<void>("delete_gsi", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      index_name: indexName,
    },
  });
}

export async function updateGsiCapacity(
  profile: string,
  region: string,
  tableName: string,
  indexName: string,
  readCapacityUnits: number,
  writeCapacityUnits: number
): Promise<void> {
  return safeInvoke<void>("update_gsi_capacity", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      index_name: indexName,
      read_capacity_units: readCapacityUnits,
      write_capacity_units: writeCapacityUnits,
    },
  });
}

export async function describeContinuousBackups(
  profile: string,
  region: string,
  tableName: string
): Promise<ContinuousBackupsSummary> {
  return safeInvoke<ContinuousBackupsSummary>("describe_continuous_backups", {
    profile,
    region,
    tableName,
  });
}

export async function updateContinuousBackups(
  profile: string,
  region: string,
  tableName: string,
  enabled: boolean
): Promise<void> {
  return safeInvoke<void>("update_continuous_backups", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      enabled,
    },
  });
}

export async function createBackup(
  profile: string,
  region: string,
  tableName: string,
  backupName: string
): Promise<BackupInfo> {
  return safeInvoke<BackupInfo>("create_backup", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      backup_name: backupName,
    },
  });
}

export async function listBackups(
  profile: string,
  region: string,
  tableName: string
): Promise<BackupInfo[]> {
  return safeInvoke<BackupInfo[]>("list_backups", {
    profile,
    region,
    tableName,
  });
}

export async function restoreTableFromBackup(
  profile: string,
  region: string,
  targetTableName: string,
  backupArn: string
): Promise<void> {
  return safeInvoke<void>("restore_table_from_backup", {
    payload: {
      connection_profile: profile,
      region,
      target_table_name: targetTableName,
      backup_arn: backupArn,
    },
  });
}

export async function exportTableToS3(
  profile: string,
  region: string,
  tableArn: string,
  s3Bucket: string,
  s3Prefix?: string,
  exportFormat: string = "DYNAMODB_JSON"
): Promise<string> {
  return safeInvoke<string>("export_table_to_s3", {
    payload: {
      connection_profile: profile,
      region,
      table_arn: tableArn,
      s3_bucket: s3Bucket,
      s3_prefix: s3Prefix,
      export_format: exportFormat,
    },
  });
}

export async function listS3Exports(
  profile: string,
  region: string,
  tableArn: string
): Promise<S3ExportSummary[]> {
  return safeInvoke<S3ExportSummary[]>("list_s3_exports", {
    profile,
    region,
    table_arn: tableArn,
  });
}

export async function updateTableStream(
  profile: string,
  region: string,
  tableName: string,
  streamEnabled: boolean,
  streamViewType?: string
): Promise<void> {
  return safeInvoke<void>("update_table_stream", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      stream_enabled: streamEnabled,
      stream_view_type: streamViewType,
    },
  });
}

export async function enableKinesisStreaming(
  profile: string,
  region: string,
  tableName: string,
  streamArn: string
): Promise<void> {
  return safeInvoke<void>("enable_kinesis_streaming", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      stream_arn: streamArn,
    },
  });
}

export async function disableKinesisStreaming(
  profile: string,
  region: string,
  tableName: string,
  streamArn: string
): Promise<void> {
  return safeInvoke<void>("disable_kinesis_streaming", {
    payload: {
      connection_profile: profile,
      region,
      table_name: tableName,
      stream_arn: streamArn,
    },
  });
}

export async function describeKinesisStreaming(
  profile: string,
  region: string,
  tableName: string
): Promise<KinesisDestinationSummary[]> {
  return safeInvoke<KinesisDestinationSummary[]>("describe_kinesis_streaming", {
    profile,
    region,
    tableName,
  });
}

export async function listLambdaTriggers(
  profile: string,
  region: string,
  streamArn: string
): Promise<LambdaTriggerSummary[]> {
  return safeInvoke<LambdaTriggerSummary[]>("list_lambda_triggers", {
    profile,
    region,
    stream_arn: streamArn,
  });
}

export async function createLambdaTrigger(
  profile: string,
  region: string,
  streamArn: string,
  functionName: string,
  batchSize: number = 100,
  startingPosition: string = "LATEST"
): Promise<string> {
  return safeInvoke<string>("create_lambda_trigger", {
    payload: {
      connection_profile: profile,
      region,
      stream_arn: streamArn,
      function_name: functionName,
      batch_size: batchSize,
      starting_position: startingPosition,
    },
  });
}

export async function deleteLambdaTrigger(
  profile: string,
  region: string,
  uuid: string
): Promise<void> {
  return safeInvoke<void>("delete_lambda_trigger", {
    payload: {
      connection_profile: profile,
      region,
      uuid,
    },
  });
}

export async function copyTable(
  operationId: string,
  srcProfile: string,
  srcRegion: string,
  srcTable: string,
  dstProfile: string,
  dstRegion: string,
  dstTable: string,
  copySchema: boolean = true,
  copyData: boolean = true,
  batchSize: number = 25
): Promise<void> {
  return safeInvoke<void>("copy_table", {
    operationId,
    payload: {
      src_profile: srcProfile,
      src_region: srcRegion,
      src_table: srcTable,
      dst_profile: dstProfile,
      dst_region: dstRegion,
      dst_table: dstTable,
      copy_schema: copySchema,
      copy_data: copyData,
      batch_size: batchSize,
    },
  });
}
