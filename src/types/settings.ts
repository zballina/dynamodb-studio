export type ScanConfirmationMode = "SAFE" | "BALANCED" | "EXPERT";
export type ItemEditorMode = "visual" | "json" | "dynamodb-json";

export interface StudioSettings {
  theme: "dark" | "light" | "system";
  defaultPageSize: number;
  maximumPageSize: number;
  autoRunOnTableOpen: boolean;
  scanConfirmationMode: ScanConfirmationMode;
  defaultItemEditorMode: ItemEditorMode;
  recentProfiles: string[];
  recentRegions: string[];
}

export const DEFAULT_SETTINGS: StudioSettings = {
  theme: "dark",
  defaultPageSize: 50,
  maximumPageSize: 500,
  autoRunOnTableOpen: true,
  scanConfirmationMode: "SAFE",
  defaultItemEditorMode: "json",
  recentProfiles: [],
  recentRegions: ["us-east-1", "us-east-2", "us-west-2", "eu-west-1"],
};
