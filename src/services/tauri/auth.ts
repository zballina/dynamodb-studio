import { AwsProfileInfo, ConnectionStatus } from "../../types/connection";
import { safeInvoke } from "./client";

export async function listProfiles(): Promise<AwsProfileInfo[]> {
  return safeInvoke<AwsProfileInfo[]>("list_profiles");
}

export async function testConnection(profile: string, region: string): Promise<ConnectionStatus> {
  return safeInvoke<ConnectionStatus>("test_connection", { profile, region });
}

export async function listRegions(): Promise<string[]> {
  return safeInvoke<string[]>("list_regions");
}
