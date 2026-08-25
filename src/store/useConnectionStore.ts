import { create } from "zustand";
import { AwsProfileInfo, ConnectionStatus } from "../types/connection";
import { listProfiles, testConnection } from "../services/tauri/auth";
import { useTableMetadataStore } from "./useTableMetadataStore";

interface ConnectionState {
  profiles: AwsProfileInfo[];
  selectedProfile: string;
  selectedRegion: string;
  connectionStatus: ConnectionStatus | null;
  isLoadingProfiles: boolean;
  isConnecting: boolean;
  error: string | null;

  loadProfiles: () => Promise<void>;
  setSelectedProfile: (profile: string) => void;
  setSelectedRegion: (region: string) => void;
  connect: (profile?: string, region?: string) => Promise<ConnectionStatus>;
}

const LAST_PROFILE_KEY = "dynamodb_studio_last_profile";
const LAST_REGION_KEY = "dynamodb_studio_last_region";

function getSavedProfile(): string {
  try {
    return localStorage.getItem(LAST_PROFILE_KEY) || "default";
  } catch (_) {
    return "default";
  }
}

function getSavedRegion(): string {
  try {
    return localStorage.getItem(LAST_REGION_KEY) || "us-east-1";
  } catch (_) {
    return "us-east-1";
  }
}

export const useConnectionStore = create<ConnectionState>((set, get) => ({
  profiles: [],
  selectedProfile: getSavedProfile(),
  selectedRegion: getSavedRegion(),
  connectionStatus: null,
  isLoadingProfiles: false,
  isConnecting: false,
  error: null,

  loadProfiles: async () => {
    set({ isLoadingProfiles: true, error: null });
    try {
      const profiles = await listProfiles();
      const savedProfile = getSavedProfile();
      const savedRegion = getSavedRegion();

      // Check if saved profile exists in discovered profiles
      const profileExists = profiles.some((p) => p.name === savedProfile);
      const chosenProfile = profileExists
        ? savedProfile
        : profiles.length > 0
        ? profiles[0].name
        : "default";

      const matchedProfile = profiles.find((p) => p.name === chosenProfile);
      const chosenRegion = savedRegion || matchedProfile?.region || "us-east-1";

      set({
        profiles,
        selectedProfile: chosenProfile,
        selectedRegion: chosenRegion,
        isLoadingProfiles: false,
      });

      // Save valid defaults
      try {
        localStorage.setItem(LAST_PROFILE_KEY, chosenProfile);
        localStorage.setItem(LAST_REGION_KEY, chosenRegion);
      } catch (_) {}

      // Auto-connect to restored connection
      get().connect(chosenProfile, chosenRegion);
    } catch (err: any) {
      set({ error: err.message, isLoadingProfiles: false });
    }
  },

  setSelectedProfile: (profile: string) => {
    // Clear previous table list (sidebar refreshes for the new connection).
    // Tabs are NOT closed — each tab is pinned to its own connectionId and
    // keeps working independently against its original connection.
    useTableMetadataStore.getState().clearTables();

    const p = get().profiles.find((x) => x.name === profile);
    const reg = p?.region || get().selectedRegion;

    try {
      localStorage.setItem(LAST_PROFILE_KEY, profile);
      localStorage.setItem(LAST_REGION_KEY, reg);
    } catch (_) {}

    set({ selectedProfile: profile, selectedRegion: reg, connectionStatus: null });
    get().connect(profile, reg);
  },

  setSelectedRegion: (region: string) => {
    // Clear previous table list (sidebar refreshes for the new connection).
    // Tabs are NOT closed — each tab keeps working against its original connection.
    useTableMetadataStore.getState().clearTables();

    try {
      localStorage.setItem(LAST_REGION_KEY, region);
    } catch (_) {}

    set({ selectedRegion: region, connectionStatus: null });
    get().connect(get().selectedProfile, region);
  },

  connect: async (profileOverride?: string, regionOverride?: string) => {
    const profile = profileOverride || get().selectedProfile;
    const region = regionOverride || get().selectedRegion;

    set({ isConnecting: true, error: null });
    try {
      const status = await testConnection(profile, region);
      set({ connectionStatus: status, isConnecting: false });

      if (status.connected) {
        useTableMetadataStore.getState().loadTables();
      } else {
        useTableMetadataStore.getState().clearTables();
      }

      return status;
    } catch (err: any) {
      const failedStatus: ConnectionStatus = {
        connected: false,
        profile,
        region,
        error: err.message,
      };
      set({ connectionStatus: failedStatus, isConnecting: false, error: err.message });
      useTableMetadataStore.getState().clearTables();
      return failedStatus;
    }
  },
}));
