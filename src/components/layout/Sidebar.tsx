import React, { useEffect, useState, useRef } from "react";
import { useTableMetadataStore } from "../../store/useTableMetadataStore";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import { useConnectionStore } from "../../store/useConnectionStore";
import {
  Table as TableIcon,
  Search,
  RefreshCw,
  Key,
  Database,
  ArrowUpDown,
  AlertCircle,
  Radio,
  PanelLeftClose,
} from "lucide-react";
import { formatNumber } from "../../utils/formatting";

export const Sidebar: React.FC = () => {
  const { tables, isLoadingTables, loadTables, clearTables } = useTableMetadataStore();
  const { openTableTab, activeTabId, sidebarWidth, setSidebarWidth, toggleSidebar } = useWorkspaceStore();
  const { connectionStatus, isConnecting, selectedProfile, selectedRegion } = useConnectionStore();

  const [search, setSearch] = useState("");
  const isDraggingRef = useRef(false);

  useEffect(() => {
    if (connectionStatus?.connected) {
      loadTables();
    } else if (connectionStatus && !connectionStatus.connected) {
      clearTables();
    }
  }, [connectionStatus?.connected, connectionStatus?.profile, connectionStatus?.region]);

  const handleMouseDown = (_e: React.MouseEvent) => {
    isDraggingRef.current = true;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const handleMouseMove = (event: MouseEvent) => {
      if (isDraggingRef.current) {
        setSidebarWidth(event.clientX);
      }
    };

    const handleMouseUp = () => {
      isDraggingRef.current = false;
      document.body.style.cursor = "default";
      document.body.style.userSelect = "auto";
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  const filteredTables = tables.filter((t) =>
    t.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <aside
      style={{ width: `${sidebarWidth}px` }}
      className="bg-slate-950/95 border-r border-slate-800/80 flex flex-col h-full select-none text-xs relative shrink-0 z-10"
    >
      {/* Header */}
      <div className="p-3 border-b border-slate-800/60 flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-semibold text-slate-200">
          <Database className="w-3.5 h-3.5 text-amber-500" />
          <span>Tables ({connectionStatus?.connected ? filteredTables.length : 0})</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => loadTables()}
            disabled={isLoadingTables || !connectionStatus?.connected}
            title="Refresh table list"
            className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition disabled:opacity-40"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingTables ? "animate-spin text-amber-400" : ""}`} />
          </button>
          <button
            onClick={toggleSidebar}
            title="Collapse sidebar"
            className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition"
          >
            <PanelLeftClose className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Search Filter */}
      {connectionStatus?.connected && (
        <div className="p-2 border-b border-slate-800/40">
          <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded px-2 py-1 text-slate-300">
            <Search className="w-3 h-3 text-slate-500 shrink-0" />
            <input
              type="text"
              placeholder="Filter tables..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="bg-transparent outline-none w-full placeholder:text-slate-600 text-xs"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="text-slate-500 hover:text-slate-300"
              >
                ×
              </button>
            )}
          </div>
        </div>
      )}

      {/* Table Tree List / Disconnected State */}
      <div className="flex-1 overflow-y-auto p-1.5 space-y-1 custom-scrollbar">
        {isConnecting ? (
          <div className="p-6 text-center text-slate-400 space-y-2">
            <Radio className="w-5 h-5 animate-pulse mx-auto text-amber-400" />
            <div className="font-medium text-xs">Testing connection...</div>
            <div className="text-[11px] text-slate-500">{selectedProfile} ({selectedRegion})</div>
          </div>
        ) : connectionStatus && !connectionStatus.connected ? (
          <div className="p-4 text-center text-rose-400 space-y-2 bg-rose-950/20 border border-rose-900/40 rounded-lg m-2">
            <AlertCircle className="w-5 h-5 mx-auto text-rose-500" />
            <div className="font-bold text-xs text-rose-300">Connection Failed</div>
            <div className="text-[11px] text-slate-400 leading-relaxed overflow-x-auto break-words">
              {connectionStatus.error || "Could not authenticate with this AWS Profile and region."}
            </div>
          </div>
        ) : isLoadingTables && tables.length === 0 ? (
          <div className="p-4 text-center text-slate-500">
            <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-2 text-slate-400" />
            Loading tables...
          </div>
        ) : filteredTables.length === 0 ? (
          <div className="p-4 text-center text-slate-500">
            {search ? "No tables match search" : "No tables found in this region"}
          </div>
        ) : (
          filteredTables.map((t) => {
            const connectionId = `${selectedProfile}:${selectedRegion}`;
            const tabId = `table:${t.name}:${connectionId}`;
            const isActive = activeTabId === tabId;
            return (
              <div
                key={t.name}
                onClick={() => openTableTab(t.name, connectionId)}
                title={t.name}
                className={`group flex flex-col p-2 rounded-md cursor-pointer transition border ${
                  isActive
                    ? "bg-amber-500/10 border-amber-500/40 text-amber-200"
                    : "border-transparent hover:bg-slate-900/80 text-slate-300 hover:text-slate-100"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-medium min-w-0 flex-1">
                    <TableIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="truncate text-slate-100 font-semibold" title={t.name}>
                      {t.name}
                    </span>
                  </div>
                  {t.item_count !== undefined && t.item_count !== null && (
                    <span className="text-[10px] text-slate-400 bg-slate-900 px-1.5 py-0.5 rounded shrink-0 border border-slate-800">
                      {formatNumber(t.item_count)}
                    </span>
                  )}
                </div>

                {/* Key Schema Badges */}
                <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-400 pl-5">
                  <span className="flex items-center gap-0.5 truncate" title={`Partition Key: ${t.partition_key}`}>
                    <Key className="w-3 h-3 text-amber-500 shrink-0" />
                    <span className="font-mono text-amber-300 truncate">{t.partition_key}</span>
                  </span>
                  {t.sort_key && (
                    <span className="flex items-center gap-0.5 truncate" title={`Sort Key: ${t.sort_key}`}>
                      <ArrowUpDown className="w-3 h-3 text-blue-400 shrink-0" />
                      <span className="font-mono text-blue-300 truncate">{t.sort_key}</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Draggable Resize Handle */}
      <div
        onMouseDown={handleMouseDown}
        className="absolute top-0 right-0 w-1.5 h-full cursor-col-resize hover:bg-amber-500/60 active:bg-amber-500 transition group flex items-center justify-center"
      >
        <div className="w-0.5 h-8 bg-slate-700 group-hover:bg-amber-400 rounded-full" />
      </div>
    </aside>
  );
};
