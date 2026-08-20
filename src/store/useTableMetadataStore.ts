import { create } from "zustand";
import { TableMetadata, TableSummary } from "../types/dynamodb";
import { getTableMetadata, listTables, refreshTableMetadata } from "../services/tauri/tables";
import { useConnectionStore } from "./useConnectionStore";

interface TableMetadataState {
  tables: TableSummary[];
  tableMetadataMap: Record<string, TableMetadata>;
  isLoadingTables: boolean;
  isLoadingMetadata: Record<string, boolean>;
  error: string | null;

  loadTables: () => Promise<void>;
  clearTables: () => void;
  fetchMetadata: (tableName: string, forceRefresh?: boolean) => Promise<TableMetadata | null>;
}

export const useTableMetadataStore = create<TableMetadataState>((set, get) => ({
  tables: [],
  tableMetadataMap: {},
  isLoadingTables: false,
  isLoadingMetadata: {},
  error: null,

  clearTables: () => set({ tables: [], error: null, isLoadingTables: false }),

  loadTables: async () => {
    const { selectedProfile, selectedRegion } = useConnectionStore.getState();
    set({ isLoadingTables: true, error: null });
    try {
      const [tables] = await listTables(selectedProfile, selectedRegion);
      set({ tables, isLoadingTables: false });
    } catch (err: any) {
      set({ tables: [], error: err.message, isLoadingTables: false });
    }
  },

  fetchMetadata: async (tableName: string, forceRefresh: boolean = false) => {
    const { selectedProfile, selectedRegion } = useConnectionStore.getState();
    const cacheKey = `${selectedProfile}:${selectedRegion}:${tableName}`;

    if (!forceRefresh && get().tableMetadataMap[cacheKey]) {
      return get().tableMetadataMap[cacheKey];
    }

    set((state) => ({
      isLoadingMetadata: { ...state.isLoadingMetadata, [tableName]: true },
    }));

    try {
      const meta = forceRefresh
        ? await refreshTableMetadata(selectedProfile, selectedRegion, tableName)
        : await getTableMetadata(selectedProfile, selectedRegion, tableName);

      set((state) => ({
        tableMetadataMap: { ...state.tableMetadataMap, [cacheKey]: meta },
        isLoadingMetadata: { ...state.isLoadingMetadata, [tableName]: false },
      }));

      return meta;
    } catch (err: any) {
      set((state) => ({
        isLoadingMetadata: { ...state.isLoadingMetadata, [tableName]: false },
        error: err.message,
      }));
      return null;
    }
  },
}));
