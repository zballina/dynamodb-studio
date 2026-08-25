import { create } from "zustand";
import { DynamoItem, ExecutionPlan, QueryResult } from "../types/dynamodb";
import { executeQuery, executeScan, planQuery } from "../services/tauri/queries";
import { useSettingsStore } from "./useSettingsStore";
import { useTableMetadataStore } from "./useTableMetadataStore";
import { useWorkspaceStore } from "./useWorkspaceStore";

/**
 * Per-tab isolated data state.
 * Each workspace tab that opens a table gets its own instance of this shape,
 * keyed by tabId in the top-level `tabStates` record.
 */
export interface TabDataState {
  tableName: string;
  connectionId: string;           // "profile:region" — fixed for the lifetime of the tab
  selectedIndex: string | null;
  expression: string;
  pageSize: number;
  plan: ExecutionPlan | null;
  isPlanning: boolean;
  isExecuting: boolean;
  error: string | null;

  // Multi-row selection (fed to Toolbar actions)
  selectedItems: DynamoItem[];

  // Pagination & results
  items: DynamoItem[];
  count: number;
  scannedCount: number;
  consumedCapacity: number | null;
  executionTimeMs: number;
  cursorHistory: (DynamoItem | undefined)[];
  currentPageIndex: number;
  hasMorePages: boolean;
}

interface TableDataState {
  tabStates: Record<string, TabDataState>;

  // Tab lifecycle
  initTab: (tabId: string, tableName: string, connectionId: string) => Promise<void>;
  destroyTab: (tabId: string) => void;

  // Actions — all accept an optional tabId; defaults to the current activeTabId
  setSelectedItems: (items: DynamoItem[], tabId?: string) => void;
  setSelectedIndex: (indexName: string | null, tabId?: string) => void;
  setExpression: (expr: string, tabId?: string) => void;
  setPageSize: (size: number, tabId?: string) => void;
  updatePlan: (tabId?: string) => Promise<ExecutionPlan | null>;
  executeFirstPage: (tabId?: string) => Promise<void>;
  nextPage: (tabId?: string) => Promise<void>;
  previousPage: (tabId?: string) => Promise<void>;
  refresh: (tabId?: string) => Promise<void>;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function resolveTabId(tabIdArg?: string): string | null {
  if (tabIdArg) return tabIdArg;
  return useWorkspaceStore.getState().activeTabId;
}

function parseConnectionId(connectionId: string): { profile: string; region: string } {
  const idx = connectionId.indexOf(":");
  if (idx === -1) return { profile: connectionId, region: "us-east-1" };
  return {
    profile: connectionId.slice(0, idx),
    region: connectionId.slice(idx + 1),
  };
}

function makeDefaultTabState(tableName: string, connectionId: string, pageSize: number): TabDataState {
  return {
    tableName,
    connectionId,
    selectedIndex: null,
    expression: "",
    pageSize,
    plan: null,
    isPlanning: false,
    isExecuting: false,
    error: null,
    selectedItems: [],
    items: [],
    count: 0,
    scannedCount: 0,
    consumedCapacity: null,
    executionTimeMs: 0,
    cursorHistory: [undefined],
    currentPageIndex: 0,
    hasMorePages: false,
  };
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export const useTableDataStore = create<TableDataState>((set, get) => ({
  tabStates: {},

  // -------------------------------------------------------------------------
  // Tab lifecycle
  // -------------------------------------------------------------------------

  initTab: async (tabId, tableName, connectionId) => {
    const defaultSize = useSettingsStore.getState().settings.defaultPageSize || 50;
    const initialState = makeDefaultTabState(tableName, connectionId, defaultSize);

    set((s) => ({
      tabStates: { ...s.tabStates, [tabId]: initialState },
    }));

    // Proactively fetch full metadata (best-effort)
    useTableMetadataStore.getState().fetchMetadata(tableName).catch(() => {});

    const autoRun = useSettingsStore.getState().settings.autoRunOnTableOpen;
    if (autoRun) {
      await get().updatePlan(tabId);
      await get().executeFirstPage(tabId);
    } else {
      await get().updatePlan(tabId);
    }
  },

  destroyTab: (tabId) => {
    set((s) => {
      const next = { ...s.tabStates };
      delete next[tabId];
      return { tabStates: next };
    });
  },

  // -------------------------------------------------------------------------
  // Per-tab actions
  // -------------------------------------------------------------------------

  setSelectedItems: (items, tabIdArg) => {
    const tabId = resolveTabId(tabIdArg);
    if (!tabId) return;
    set((s) => ({
      tabStates: {
        ...s.tabStates,
        [tabId]: { ...s.tabStates[tabId], selectedItems: items },
      },
    }));
  },

  setSelectedIndex: (indexName, tabIdArg) => {
    const tabId = resolveTabId(tabIdArg);
    if (!tabId || !get().tabStates[tabId]) return;
    set((s) => ({
      tabStates: {
        ...s.tabStates,
        [tabId]: { ...s.tabStates[tabId], selectedIndex: indexName },
      },
    }));
    get().updatePlan(tabId);
  },

  setExpression: (expr, tabIdArg) => {
    const tabId = resolveTabId(tabIdArg);
    if (!tabId || !get().tabStates[tabId]) return;
    set((s) => ({
      tabStates: {
        ...s.tabStates,
        [tabId]: { ...s.tabStates[tabId], expression: expr },
      },
    }));
    get().updatePlan(tabId);
  },

  setPageSize: (size, tabIdArg) => {
    const tabId = resolveTabId(tabIdArg);
    if (!tabId || !get().tabStates[tabId]) return;
    const safeSize = Math.max(1, Math.min(500, size));
    set((s) => ({
      tabStates: {
        ...s.tabStates,
        [tabId]: {
          ...s.tabStates[tabId],
          pageSize: safeSize,
          cursorHistory: [undefined],
          currentPageIndex: 0,
        },
      },
    }));
    get().executeFirstPage(tabId);
  },

  updatePlan: async (tabIdArg) => {
    const tabId = resolveTabId(tabIdArg);
    if (!tabId) return null;
    const tab = get().tabStates[tabId];
    if (!tab) return null;

    const { profile, region } = parseConnectionId(tab.connectionId);
    const { tableName, expression, pageSize, selectedIndex } = tab;

    set((s) => ({
      tabStates: { ...s.tabStates, [tabId]: { ...s.tabStates[tabId], isPlanning: true } },
    }));

    try {
      const plan = await planQuery(
        profile,
        region,
        tableName,
        expression.trim() || undefined,
        pageSize,
        selectedIndex || undefined
      );
      set((s) => ({
        tabStates: {
          ...s.tabStates,
          [tabId]: { ...s.tabStates[tabId], plan, isPlanning: false, error: null },
        },
      }));
      return plan;
    } catch (err: any) {
      set((s) => ({
        tabStates: {
          ...s.tabStates,
          [tabId]: { ...s.tabStates[tabId], isPlanning: false, error: err.message },
        },
      }));
      return null;
    }
  },

  executeFirstPage: async (tabIdArg) => {
    const tabId = resolveTabId(tabIdArg);
    if (!tabId) return;
    const tab = get().tabStates[tabId];
    if (!tab) return;

    const { profile, region } = parseConnectionId(tab.connectionId);
    const { tableName, expression, pageSize, selectedIndex } = tab;

    set((s) => ({
      tabStates: {
        ...s.tabStates,
        [tabId]: {
          ...s.tabStates[tabId],
          isExecuting: true,
          error: null,
          selectedItems: [],
          cursorHistory: [undefined],
          currentPageIndex: 0,
        },
      },
    }));

    try {
      const plan = await get().updatePlan(tabId);
      let result: QueryResult;


      if (plan && !plan.is_scan) {
        result = await executeQuery(profile, region, tableName, {
          indexName: selectedIndex || undefined,
          expression: expression.trim() || undefined,
          limit: pageSize,
          exclusiveStartKey: undefined,
        });
      } else {
        result = await executeScan(profile, region, tableName, {
          indexName: selectedIndex || undefined,
          filterExpression: expression.trim() || undefined,
          limit: pageSize,
          exclusiveStartKey: undefined,
        });
      }

      set((s) => ({
        tabStates: {
          ...s.tabStates,
          [tabId]: {
            ...s.tabStates[tabId],
            items: result.items,
            count: result.count,
            scannedCount: result.scanned_count,
            consumedCapacity: result.consumed_capacity?.capacity_units ?? null,
            executionTimeMs: result.execution_time_ms,
            hasMorePages:
              result.last_evaluated_key !== undefined && result.last_evaluated_key !== null,
            cursorHistory: [undefined, result.last_evaluated_key],
            currentPageIndex: 0,
            isExecuting: false,
          },
        },
      }));
    } catch (err: any) {
      set((s) => ({
        tabStates: {
          ...s.tabStates,
          [tabId]: { ...s.tabStates[tabId], isExecuting: false, error: err.message },
        },
      }));
    }
  },

  nextPage: async (tabIdArg) => {
    const tabId = resolveTabId(tabIdArg);
    if (!tabId) return;
    const tab = get().tabStates[tabId];
    if (!tab) return;

    const { profile, region } = parseConnectionId(tab.connectionId);
    const { tableName, expression, pageSize, selectedIndex, currentPageIndex, cursorHistory, plan } = tab;

    const nextStartKey = cursorHistory[currentPageIndex + 1];
    if (!nextStartKey) return;

    set((s) => ({
      tabStates: {
        ...s.tabStates,
        [tabId]: { ...s.tabStates[tabId], isExecuting: true, error: null, selectedItems: [] },
      },
    }));

    try {
      let result: QueryResult;

      if (plan && !plan.is_scan) {
        result = await executeQuery(profile, region, tableName, {
          indexName: selectedIndex || undefined,
          expression: expression.trim() || undefined,
          limit: pageSize,
          exclusiveStartKey: nextStartKey,
        });
      } else {
        result = await executeScan(profile, region, tableName, {
          indexName: selectedIndex || undefined,
          filterExpression: expression.trim() || undefined,
          limit: pageSize,
          exclusiveStartKey: nextStartKey,
        });
      }

      const nextIndex = currentPageIndex + 1;
      const updatedHistory = [...cursorHistory];
      updatedHistory[nextIndex + 1] = result.last_evaluated_key;

      set((s) => ({
        tabStates: {
          ...s.tabStates,
          [tabId]: {
            ...s.tabStates[tabId],
            items: result.items,
            count: result.count,
            scannedCount: result.scanned_count,
            consumedCapacity: result.consumed_capacity?.capacity_units ?? null,
            executionTimeMs: result.execution_time_ms,
            hasMorePages:
              result.last_evaluated_key !== undefined && result.last_evaluated_key !== null,
            cursorHistory: updatedHistory,
            currentPageIndex: nextIndex,
            isExecuting: false,
          },
        },
      }));
    } catch (err: any) {
      set((s) => ({
        tabStates: {
          ...s.tabStates,
          [tabId]: { ...s.tabStates[tabId], isExecuting: false, error: err.message },
        },
      }));
    }
  },

  previousPage: async (tabIdArg) => {
    const tabId = resolveTabId(tabIdArg);
    if (!tabId) return;
    const tab = get().tabStates[tabId];
    if (!tab || tab.currentPageIndex <= 0) return;

    const { profile, region } = parseConnectionId(tab.connectionId);
    const { tableName, expression, pageSize, selectedIndex, currentPageIndex, cursorHistory, plan } = tab;

    const prevIndex = currentPageIndex - 1;
    const prevStartKey = cursorHistory[prevIndex];

    set((s) => ({
      tabStates: {
        ...s.tabStates,
        [tabId]: { ...s.tabStates[tabId], isExecuting: true, error: null, selectedItems: [] },
      },
    }));

    try {
      let result: QueryResult;

      if (plan && !plan.is_scan) {
        result = await executeQuery(profile, region, tableName, {
          indexName: selectedIndex || undefined,
          expression: expression.trim() || undefined,
          limit: pageSize,
          exclusiveStartKey: prevStartKey,
        });
      } else {
        result = await executeScan(profile, region, tableName, {
          indexName: selectedIndex || undefined,
          filterExpression: expression.trim() || undefined,
          limit: pageSize,
          exclusiveStartKey: prevStartKey,
        });
      }

      set((s) => ({
        tabStates: {
          ...s.tabStates,
          [tabId]: {
            ...s.tabStates[tabId],
            items: result.items,
            count: result.count,
            scannedCount: result.scanned_count,
            consumedCapacity: result.consumed_capacity?.capacity_units ?? null,
            executionTimeMs: result.execution_time_ms,
            hasMorePages:
              result.last_evaluated_key !== undefined && result.last_evaluated_key !== null,
            currentPageIndex: prevIndex,
            isExecuting: false,
          },
        },
      }));
    } catch (err: any) {
      set((s) => ({
        tabStates: {
          ...s.tabStates,
          [tabId]: { ...s.tabStates[tabId], isExecuting: false, error: err.message },
        },
      }));
    }
  },

  refresh: async (tabIdArg) => {
    const tabId = resolveTabId(tabIdArg);
    if (!tabId) return;
    const tab = get().tabStates[tabId];
    if (!tab) return;

    const { profile, region } = parseConnectionId(tab.connectionId);
    const { tableName, expression, pageSize, selectedIndex, currentPageIndex, cursorHistory, plan } = tab;

    const currentStartKey = cursorHistory[currentPageIndex];

    set((s) => ({
      tabStates: {
        ...s.tabStates,
        [tabId]: { ...s.tabStates[tabId], isExecuting: true, error: null, selectedItems: [] },
      },
    }));

    try {
      let result: QueryResult;

      if (plan && !plan.is_scan) {
        result = await executeQuery(profile, region, tableName, {
          indexName: selectedIndex || undefined,
          expression: expression.trim() || undefined,
          limit: pageSize,
          exclusiveStartKey: currentStartKey,
        });
      } else {
        result = await executeScan(profile, region, tableName, {
          indexName: selectedIndex || undefined,
          filterExpression: expression.trim() || undefined,
          limit: pageSize,
          exclusiveStartKey: currentStartKey,
        });
      }

      const updatedHistory = [...cursorHistory];
      updatedHistory[currentPageIndex + 1] = result.last_evaluated_key;

      set((s) => ({
        tabStates: {
          ...s.tabStates,
          [tabId]: {
            ...s.tabStates[tabId],
            items: result.items,
            count: result.count,
            scannedCount: result.scanned_count,
            consumedCapacity: result.consumed_capacity?.capacity_units ?? null,
            executionTimeMs: result.execution_time_ms,
            hasMorePages:
              result.last_evaluated_key !== undefined && result.last_evaluated_key !== null,
            cursorHistory: updatedHistory,
            isExecuting: false,
          },
        },
      }));
    } catch (err: any) {
      set((s) => ({
        tabStates: {
          ...s.tabStates,
          [tabId]: { ...s.tabStates[tabId], isExecuting: false, error: err.message },
        },
      }));
    }
  },
}));
