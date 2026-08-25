import { useWorkspaceStore } from "./useWorkspaceStore";
import { useTableDataStore } from "./useTableDataStore";
import type { TabDataState } from "./useTableDataStore";

/**
 * Convenience selector hook that returns the active tab's per-tab data state.
 * Returns null if no tab is active or the tab state has not been initialized yet.
 *
 * All consumer components (Toolbar, SmartFilterBar, DataGrid, JsonEditor,
 * PageSizeSelector) use this hook instead of directly calling useTableDataStore(),
 * which ensures each tab has isolated query/filter/pagination state.
 */
export function useActiveTabData(): TabDataState | null {
  const activeTabId = useWorkspaceStore((s) => s.activeTabId);
  const tabStates = useTableDataStore((s) => s.tabStates);
  if (!activeTabId) return null;
  return tabStates[activeTabId] ?? null;
}
