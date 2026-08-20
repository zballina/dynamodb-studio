import React, { useEffect } from "react";
import { AppDock } from "./components/layout/AppDock";
import { Sidebar } from "./components/layout/Sidebar";
import { RightInspector } from "./components/layout/RightInspector";
import { BottomOperations } from "./components/layout/BottomOperations";
import { TableTabs } from "./components/workspace/TableTabs";
import { Toolbar } from "./components/workspace/Toolbar";
import { SmartFilterBar } from "./components/workspace/SmartFilterBar";
import { PageSizeSelector } from "./components/workspace/PageSizeSelector";
import { DataGrid } from "./components/views/DataGrid";
import { JsonEditor } from "./components/views/JsonEditor";
import { TableInspectorView } from "./components/views/TableInspector";
import { MutationModal } from "./components/dialogs/MutationModal";
import { QueryCookbookModal } from "./components/dialogs/QueryCookbookModal";
import { DeleteConfirmDialog } from "./components/dialogs/DeleteConfirmDialog";
import { FullScanConfirmDialog } from "./components/dialogs/FullScanConfirmDialog";
import { ExportDialog } from "./components/dialogs/ExportDialog";
import { ImportDialog } from "./components/dialogs/ImportDialog";
import { DeleteTableModal } from "./components/dialogs/DeleteTableModal";
import { SettingsModal } from "./components/dialogs/SettingsModal";
import { ErrorBoundary } from "./components/common/ErrorBoundary";
import { useWorkspaceStore } from "./store/useWorkspaceStore";
import { useTableDataStore } from "./store/useTableDataStore";
import { useOperationStore } from "./store/useOperationStore";
import { useSettingsStore } from "./store/useSettingsStore";
import { Database, Sparkles } from "lucide-react";

export const App: React.FC = () => {
  const { tabs, activeTabId, sidebarOpen, rightInspectorOpen, bottomOperationsOpen, openDialog } = useWorkspaceStore();
  const { currentTable, setTable } = useTableDataStore();
  const { initListeners } = useOperationStore();
  const { applyTheme, settings } = useSettingsStore();

  const activeTab = tabs.find((t) => t.id === activeTabId);

  // Initialize theme and system listeners
  useEffect(() => {
    applyTheme();

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => {
      if (settings.theme === "system") {
        applyTheme();
      }
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, [settings.theme]);

  // Sync workspace tab change to tableDataStore
  useEffect(() => {
    if (activeTab?.tableName && activeTab.tableName !== currentTable) {
      setTable(activeTab.tableName);
    }
  }, [activeTab?.tableName]);

  useEffect(() => {
    initListeners();
  }, []);

  return (
    <ErrorBoundary fallbackTitle="DynamoDB Studio encountered an error">
      <div className="flex flex-col h-screen w-screen bg-[#020617] text-slate-100 overflow-hidden select-none">
        {/* Top Application Dock */}
        <AppDock />

        {/* Main Workspace Layout */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left Sidebar */}
          {sidebarOpen && <Sidebar />}

          {/* Center Workspace */}
          <main className="flex-1 flex flex-col min-w-0 bg-slate-950 overflow-hidden">
            {tabs.length > 0 && <TableTabs />}

            {activeTab ? (
              <div className="flex-1 flex flex-col min-h-0">
                <Toolbar />

                {activeTab.view === "data" && (
                  <>
                    <SmartFilterBar />
                    <div className="flex-1 min-h-0 relative">
                      <ErrorBoundary fallbackTitle="Could not load table data grid">
                        <DataGrid />
                      </ErrorBoundary>
                    </div>
                    <PageSizeSelector />
                  </>
                )}

                {activeTab.view === "inspector" && (
                  <ErrorBoundary fallbackTitle="Could not load table inspector">
                    <TableInspectorView />
                  </ErrorBoundary>
                )}

                {activeTab.view === "json" && (
                  <ErrorBoundary fallbackTitle="Could not load JSON editor">
                    <JsonEditor />
                  </ErrorBoundary>
                )}
              </div>
            ) : (
              /* Empty State */
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-4 text-slate-400">
                <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-amber-500 shadow-xl">
                  <Database className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-slate-100">Welcome to DynamoDB Studio</h2>
                  <p className="text-xs text-slate-400 max-w-sm">
                    Select an AWS Profile, choose a region, and open a table from the sidebar to inspect items, plan queries, and manage data safely.
                  </p>
                </div>
                <button
                  onClick={() => openDialog("cookbook")}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-300 border border-slate-800 rounded text-xs transition"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Explore Query Cookbook</span>
                </button>
              </div>
            )}

            {/* Bottom Background Operations Panel */}
            {bottomOperationsOpen && <BottomOperations />}
          </main>

          {/* Right Table Inspector Panel */}
          {rightInspectorOpen && <RightInspector />}
        </div>

        {/* Dialog Modals */}
        <MutationModal />
        <QueryCookbookModal />
        <DeleteConfirmDialog />
        <FullScanConfirmDialog />
        <ExportDialog />
        <ImportDialog />
        <DeleteTableModal />
        <SettingsModal />
      </div>
    </ErrorBoundary>
  );
};
export default App;
