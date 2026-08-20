import { create } from "zustand";
import { DynamoItem, ExecutionPlan, QueryResult } from "../types/dynamodb";
import { executeQuery, executeScan, planQuery } from "../services/tauri/queries";
import { useConnectionStore } from "./useConnectionStore";
import { useSettingsStore } from "./useSettingsStore";
import { useTableMetadataStore } from "./useTableMetadataStore";

interface TableDataState {
  currentTable: string | null;
  selectedIndex: string | null;
  expression: string;
  pageSize: number;
  plan: ExecutionPlan | null;
  isPlanning: boolean;
  isExecuting: boolean;
  error: string | null;

  // Selected rows for multi-selection
  selectedItems: DynamoItem[];
  setSelectedItems: (items: DynamoItem[]) => void;

  // Pagination & Results
  items: DynamoItem[];
  count: number;
  scannedCount: number;
  consumedCapacity: number | null;
  executionTimeMs: number;
  cursorHistory: (DynamoItem | undefined)[]; // index 0 = page 1 (undefined start key), index 1 = page 2, etc.
  currentPageIndex: number;
  hasMorePages: boolean;

  setTable: (tableName: string) => Promise<void>;
  setSelectedIndex: (indexName: string | null) => void;
  setExpression: (expr: string) => void;
  setPageSize: (size: number) => void;
  updatePlan: () => Promise<ExecutionPlan | null>;
  executeFirstPage: () => Promise<void>;
  nextPage: () => Promise<void>;
  previousPage: () => Promise<void>;
  refresh: () => Promise<void>;
}

export const useTableDataStore = create<TableDataState>((set, get) => ({
  currentTable: null,
  selectedIndex: null,
  expression: "",
  pageSize: 50,
  plan: null,
  isPlanning: false,
  isExecuting: false,
  error: null,

  selectedItems: [],
  setSelectedItems: (selectedItems: DynamoItem[]) => set({ selectedItems }),

  items: [],
  count: 0,
  scannedCount: 0,
  consumedCapacity: null,
  executionTimeMs: 0,
  cursorHistory: [undefined],
  currentPageIndex: 0,
  hasMorePages: false,

  setTable: async (tableName: string) => {
    const defaultSize = useSettingsStore.getState().settings.defaultPageSize || 50;
    set({
      currentTable: tableName,
      selectedIndex: null,
      expression: "",
      pageSize: defaultSize,
      plan: null,
      items: [],
      selectedItems: [],
      count: 0,
      scannedCount: 0,
      consumedCapacity: null,
      executionTimeMs: 0,
      cursorHistory: [undefined],
      currentPageIndex: 0,
      hasMorePages: false,
      error: null,
    });

    // Proactively fetch full metadata so PK/SK and index keys are always accurate
    useTableMetadataStore.getState().fetchMetadata(tableName).catch(() => {});

    const autoRun = useSettingsStore.getState().settings.autoRunOnTableOpen;
    if (autoRun) {
      await get().updatePlan();
      await get().executeFirstPage();
    } else {
      await get().updatePlan();
    }
  },

  setSelectedIndex: (indexName: string | null) => {
    set({ selectedIndex: indexName });
    get().updatePlan();
  },

  setExpression: (expr: string) => {
    set({ expression: expr });
    get().updatePlan();
  },

  setPageSize: (size: number) => {
    const safeSize = Math.max(1, Math.min(500, size));
    set({
      pageSize: safeSize,
      cursorHistory: [undefined],
      currentPageIndex: 0,
    });
    get().executeFirstPage();
  },

  updatePlan: async () => {
    const { selectedProfile, selectedRegion } = useConnectionStore.getState();
    const { currentTable, expression, pageSize, selectedIndex } = get();

    if (!currentTable) return null;

    set({ isPlanning: true });
    try {
      const plan = await planQuery(
        selectedProfile,
        selectedRegion,
        currentTable,
        expression.trim() || undefined,
        pageSize,
        selectedIndex || undefined
      );
      set({ plan, isPlanning: false, error: null });
      return plan;
    } catch (err: any) {
      set({ isPlanning: false, error: err.message });
      return null;
    }
  },

  executeFirstPage: async () => {
    const { selectedProfile, selectedRegion } = useConnectionStore.getState();
    const { currentTable, expression, pageSize, selectedIndex } = get();

    if (!currentTable) return;

    set({
      isExecuting: true,
      error: null,
      selectedItems: [],
      cursorHistory: [undefined],
      currentPageIndex: 0,
    });

    try {
      const plan = await get().updatePlan();
      let result: QueryResult;

      if (plan && !plan.is_scan) {
        result = await executeQuery(selectedProfile, selectedRegion, currentTable, {
          indexName: selectedIndex || undefined,
          expression: expression.trim() || undefined,
          limit: pageSize,
          exclusiveStartKey: undefined,
        });
      } else {
        result = await executeScan(selectedProfile, selectedRegion, currentTable, {
          indexName: selectedIndex || undefined,
          filterExpression: expression.trim() || undefined,
          limit: pageSize,
          exclusiveStartKey: undefined,
        });
      }

      set({
        items: result.items,
        count: result.count,
        scannedCount: result.scanned_count,
        consumedCapacity: result.consumed_capacity?.capacity_units ?? null,
        executionTimeMs: result.execution_time_ms,
        hasMorePages: result.last_evaluated_key !== undefined && result.last_evaluated_key !== null,
        cursorHistory: [undefined, result.last_evaluated_key],
        currentPageIndex: 0,
        isExecuting: false,
      });
    } catch (err: any) {
      set({ isExecuting: false, error: err.message });
    }
  },

  nextPage: async () => {
    const { selectedProfile, selectedRegion } = useConnectionStore.getState();
    const { currentTable, expression, pageSize, selectedIndex, currentPageIndex, cursorHistory, plan } = get();

    if (!currentTable) return;
    const nextStartKey = cursorHistory[currentPageIndex + 1];
    if (!nextStartKey) return;

    set({ isExecuting: true, error: null, selectedItems: [] });

    try {
      let result: QueryResult;

      if (plan && !plan.is_scan) {
        result = await executeQuery(selectedProfile, selectedRegion, currentTable, {
          indexName: selectedIndex || undefined,
          expression: expression.trim() || undefined,
          limit: pageSize,
          exclusiveStartKey: nextStartKey,
        });
      } else {
        result = await executeScan(selectedProfile, selectedRegion, currentTable, {
          indexName: selectedIndex || undefined,
          filterExpression: expression.trim() || undefined,
          limit: pageSize,
          exclusiveStartKey: nextStartKey,
        });
      }

      const nextIndex = currentPageIndex + 1;
      const updatedHistory = [...cursorHistory];
      updatedHistory[nextIndex + 1] = result.last_evaluated_key;

      set({
        items: result.items,
        count: result.count,
        scannedCount: result.scanned_count,
        consumedCapacity: result.consumed_capacity?.capacity_units ?? null,
        executionTimeMs: result.execution_time_ms,
        hasMorePages: result.last_evaluated_key !== undefined && result.last_evaluated_key !== null,
        cursorHistory: updatedHistory,
        currentPageIndex: nextIndex,
        isExecuting: false,
      });
    } catch (err: any) {
      set({ isExecuting: false, error: err.message });
    }
  },

  previousPage: async () => {
    const { selectedProfile, selectedRegion } = useConnectionStore.getState();
    const { currentTable, expression, pageSize, selectedIndex, currentPageIndex, cursorHistory, plan } = get();

    if (!currentTable || currentPageIndex <= 0) return;

    const prevIndex = currentPageIndex - 1;
    const prevStartKey = cursorHistory[prevIndex];

    set({ isExecuting: true, error: null, selectedItems: [] });

    try {
      let result: QueryResult;

      if (plan && !plan.is_scan) {
        result = await executeQuery(selectedProfile, selectedRegion, currentTable, {
          indexName: selectedIndex || undefined,
          expression: expression.trim() || undefined,
          limit: pageSize,
          exclusiveStartKey: prevStartKey,
        });
      } else {
        result = await executeScan(selectedProfile, selectedRegion, currentTable, {
          indexName: selectedIndex || undefined,
          filterExpression: expression.trim() || undefined,
          limit: pageSize,
          exclusiveStartKey: prevStartKey,
        });
      }

      set({
        items: result.items,
        count: result.count,
        scannedCount: result.scanned_count,
        consumedCapacity: result.consumed_capacity?.capacity_units ?? null,
        executionTimeMs: result.execution_time_ms,
        hasMorePages: result.last_evaluated_key !== undefined && result.last_evaluated_key !== null,
        currentPageIndex: prevIndex,
        isExecuting: false,
      });
    } catch (err: any) {
      set({ isExecuting: false, error: err.message });
    }
  },

  refresh: async () => {
    const { selectedProfile, selectedRegion } = useConnectionStore.getState();
    const { currentTable, expression, pageSize, selectedIndex, currentPageIndex, cursorHistory, plan } = get();

    if (!currentTable) return;
    const currentStartKey = cursorHistory[currentPageIndex];

    set({ isExecuting: true, error: null, selectedItems: [] });

    try {
      let result: QueryResult;

      if (plan && !plan.is_scan) {
        result = await executeQuery(selectedProfile, selectedRegion, currentTable, {
          indexName: selectedIndex || undefined,
          expression: expression.trim() || undefined,
          limit: pageSize,
          exclusiveStartKey: currentStartKey,
        });
      } else {
        result = await executeScan(selectedProfile, selectedRegion, currentTable, {
          indexName: selectedIndex || undefined,
          filterExpression: expression.trim() || undefined,
          limit: pageSize,
          exclusiveStartKey: currentStartKey,
        });
      }

      const updatedHistory = [...cursorHistory];
      updatedHistory[currentPageIndex + 1] = result.last_evaluated_key;

      set({
        items: result.items,
        count: result.count,
        scannedCount: result.scanned_count,
        consumedCapacity: result.consumed_capacity?.capacity_units ?? null,
        executionTimeMs: result.execution_time_ms,
        hasMorePages: result.last_evaluated_key !== undefined && result.last_evaluated_key !== null,
        cursorHistory: updatedHistory,
        isExecuting: false,
      });
    } catch (err: any) {
      set({ isExecuting: false, error: err.message });
    }
  },
}));
