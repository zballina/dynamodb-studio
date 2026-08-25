import React from "react";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import { useConnectionStore } from "../../store/useConnectionStore";
import { Table, X, FileText, Database } from "lucide-react";

export const TableTabs: React.FC = () => {
  const { tabs, activeTabId, setActiveTabId, closeTab, setTabView } = useWorkspaceStore();
  const { selectedProfile, selectedRegion } = useConnectionStore();

  if (tabs.length === 0) return null;

  const activeTab = tabs.find((t) => t.id === activeTabId);
  const currentConnectionId = `${selectedProfile}:${selectedRegion}`;

  return (
    <div className="flex items-center justify-between bg-slate-950 border-b border-slate-800 px-2 pt-1.5 select-none text-xs">
      {/* Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto custom-scrollbar flex-1 mr-2">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const isStale = tab.connectionId !== currentConnectionId;

          return (
            <div
              key={tab.id}
              onClick={() => setActiveTabId(tab.id)}
              title={`${tab.tableName} [${tab.connectionId}]${isStale ? ` (Current connection is ${currentConnectionId})` : ""}`}
              className={`group flex items-center gap-2 px-3 py-1.5 rounded-t border-t border-x cursor-pointer transition max-w-[400px] shrink-0 ${
                isActive
                  ? "bg-slate-900 border-slate-700 text-amber-300 font-medium shadow-sm"
                  : "bg-slate-950/80 border-slate-800/80 text-slate-400 hover:text-slate-200 hover:bg-slate-900/40"
              }`}
            >
              <Table className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <div className="flex items-center gap-1.5 truncate font-mono text-[11px]">
                <span className="truncate font-semibold text-slate-100" title={tab.tableName}>
                  {tab.tableName}
                </span>
                <span
                  className={`text-[10px] px-1 py-0.2 rounded shrink-0 ${
                    isActive
                      ? "text-amber-400/90 bg-amber-500/10 border border-amber-500/30"
                      : "text-slate-500 bg-slate-900 border border-slate-800"
                  }`}
                  title={`Pinned connection: ${tab.connectionId}`}
                >
                  [{tab.connectionId}]
                </span>
              </div>

              {/* Stale connection badge — tab is pinned to a different connection */}
              {isStale && (
                <span
                  className="w-2 h-2 rounded-full bg-amber-400 shrink-0 animate-pulse"
                  title={`Tab pinned to ${tab.connectionId}. Active sidebar connection is ${currentConnectionId}`}
                />
              )}

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(tab.id);
                }}
                className="p-0.5 text-slate-500 hover:text-white hover:bg-slate-800 rounded transition opacity-60 group-hover:opacity-100 shrink-0 ml-1"
                title="Close tab"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Active Tab View Switcher: Data | Inspector */}
      {activeTab && (
        <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded p-0.5 mb-1 text-[11px] shrink-0">
          <button
            onClick={() => setTabView(activeTab.id, "data")}
            className={`flex items-center gap-1 px-2.5 py-0.5 rounded transition ${
              activeTab.view === "data"
                ? "bg-amber-500/20 text-amber-300 font-medium shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
            title="Browse table data"
          >
            <Database className="w-3 h-3" />
            <span>Data</span>
          </button>

          <button
            onClick={() => setTabView(activeTab.id, "inspector")}
            className={`flex items-center gap-1 px-2.5 py-0.5 rounded transition ${
              activeTab.view === "inspector"
                ? "bg-amber-500/20 text-amber-300 font-medium shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
            title="Inspect table schema & indexes"
          >
            <FileText className="w-3 h-3" />
            <span>Inspector</span>
          </button>
        </div>
      )}
    </div>
  );
};
