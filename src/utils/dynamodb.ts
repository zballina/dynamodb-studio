import { DynamoItem, DynamoValue } from "../types/dynamodb";

export function dynamoValueToPlain(val: DynamoValue): any {
  if (!val) return null;
  switch (val.t) {
    case "S":
      return val.v;
    case "N":
      return Number(val.v);
    case "B":
      return val.v;
    case "BOOL":
      return val.v;
    case "NULL":
      return null;
    case "M": {
      const res: Record<string, any> = {};
      for (const [k, v] of Object.entries(val.v)) {
        res[k] = dynamoValueToPlain(v);
      }
      return res;
    }
    case "L":
      return val.v.map(dynamoValueToPlain);
    case "SS":
    case "NS":
    case "BS":
      return val.v;
    default:
      return null;
  }
}

export function dynamoValueToString(val: DynamoValue): string {
  if (!val) return "";
  switch (val.t) {
    case "S":
      return val.v;
    case "N":
      return val.v;
    case "B":
      return `[Binary: ${val.v.length} B64 chars]`;
    case "BOOL":
      return val.v ? "true" : "false";
    case "NULL":
      return "null";
    case "M":
    case "L":
    case "SS":
    case "NS":
    case "BS":
      return JSON.stringify(dynamoValueToPlain(val));
    default:
      return "";
  }
}

export function dynamoItemToPlain(item: DynamoItem): Record<string, any> {
  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(item)) {
    result[key] = dynamoValueToPlain(value);
  }
  return result;
}

export function plainToDynamoValue(val: any): DynamoValue {
  if (val === null || val === undefined) {
    return { t: "NULL" };
  }
  if (typeof val === "boolean") {
    return { t: "BOOL", v: val };
  }
  if (typeof val === "number") {
    return { t: "N", v: String(val) };
  }
  if (typeof val === "string") {
    return { t: "S", v: val };
  }
  if (Array.isArray(val)) {
    return { t: "L", v: val.map(plainToDynamoValue) };
  }
  if (typeof val === "object") {
    const map: Record<string, DynamoValue> = {};
    for (const [k, v] of Object.entries(val)) {
      map[k] = plainToDynamoValue(v);
    }
    return { t: "M", v: map };
  }
  return { t: "S", v: String(val) };
}

export function plainItemToDynamoItem(obj: Record<string, any>): DynamoItem {
  const result: DynamoItem = {};
  for (const [k, v] of Object.entries(obj)) {
    result[k] = plainToDynamoValue(v);
  }
  return result;
}

/**
 * Standard AWS DynamoDB JSON format:
 * { "commerceId": { "S": "..." }, "active": { "BOOL": true }, "modifiedDate": { "N": "123" } }
 */
export function dynamoValueToAwsJson(val: DynamoValue): any {
  if (!val) return { NULL: true };
  switch (val.t) {
    case "S":
      return { S: String(val.v) };
    case "N":
      return { N: String(val.v) };
    case "BOOL":
      return { BOOL: Boolean(val.v) };
    case "B":
      return { B: String(val.v) };
    case "NULL":
      return { NULL: true };
    case "M": {
      const res: Record<string, any> = {};
      for (const [k, v] of Object.entries(val.v)) {
        res[k] = dynamoValueToAwsJson(v);
      }
      return { M: res };
    }
    case "L":
      return { L: (val.v || []).map(dynamoValueToAwsJson) };
    case "SS":
      return { SS: val.v || [] };
    case "NS":
      return { NS: (val.v || []).map(String) };
    case "BS":
      return { BS: val.v || [] };
    default:
      return { NULL: true };
  }
}

export function dynamoItemToAwsJson(item: DynamoItem): Record<string, any> {
  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(item)) {
    result[key] = dynamoValueToAwsJson(value);
  }
  return result;
}

export function awsJsonToDynamoValue(val: any): DynamoValue {
  if (val === null || val === undefined) return { t: "NULL" };

  if (typeof val === "object" && !Array.isArray(val)) {
    // Check for standard AWS typed descriptor keys
    if ("S" in val && typeof val.S === "string") return { t: "S", v: val.S };
    if ("N" in val) return { t: "N", v: String(val.N) };
    if ("BOOL" in val) return { t: "BOOL", v: Boolean(val.BOOL) };
    if ("B" in val && typeof val.B === "string") return { t: "B", v: val.B };
    if ("NULL" in val) return { t: "NULL" };
    if ("M" in val && typeof val.M === "object" && val.M !== null) {
      const map: Record<string, DynamoValue> = {};
      for (const [k, v] of Object.entries(val.M)) {
        map[k] = awsJsonToDynamoValue(v);
      }
      return { t: "M", v: map };
    }
    if ("L" in val && Array.isArray(val.L)) {
      return { t: "L", v: val.L.map(awsJsonToDynamoValue) };
    }
    if ("SS" in val && Array.isArray(val.SS)) {
      return { t: "SS", v: val.SS.map(String) };
    }
    if ("NS" in val && Array.isArray(val.NS)) {
      return { t: "NS", v: val.NS.map(String) };
    }
    if ("BS" in val && Array.isArray(val.BS)) {
      return { t: "BS", v: val.BS.map(String) };
    }

    // Support internal { t, v } format if passed
    if ("t" in val && typeof val.t === "string") {
      return val as DynamoValue;
    }
  }

  // Fallback to plain type detection
  return plainToDynamoValue(val);
}

export function awsJsonToDynamoItem(obj: Record<string, any>): DynamoItem {
  const result: DynamoItem = {};
  for (const [k, v] of Object.entries(obj)) {
    result[k] = awsJsonToDynamoValue(v);
  }
  return result;
}
