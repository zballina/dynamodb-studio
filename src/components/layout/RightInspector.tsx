import React, { useEffect, useState } from "react";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import { useTableMetadataStore } from "../../store/useTableMetadataStore";
import { TableMetadata } from "../../types/dynamodb";
import {
  Key,
  Layers,
  Sparkles,
  Shield,
  Clock,
  CheckCircle2,
  RefreshCw,
  X,
} from "lucide-react";
import { formatBytes, formatDateTime, formatNumber } from "../../utils/formatting";

export const RightInspector: React.FC = () => {
  const { tabs, activeTabId, toggleRightInspector } = useWorkspaceStore();
  const { fetchMetadata, isLoadingMetadata } = useTableMetadataStore();

  const activeTab = tabs.find((t) => t.id === activeTabId);
  const tableName = activeTab?.tableName;

  const [metadata, setMetadata] = useState<TableMetadata | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<"visual" | "json">("visual");

  useEffect(() => {
    if (tableName) {
      fetchMetadata(tableName).then((m) => {
        if (m) setMetadata(m);
      });
    }
  }, [tableName]);

  if (!tableName) return null;

  const isLoading = isLoadingMetadata[tableName];

  return (
    <aside className="w-80 bg-slate-950/95 border-l border-slate-800 flex flex-col h-full select-none text-xs z-10 shadow-xl">
      {/* Header */}
      <div className="p-3 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-semibold text-slate-200">
          <Layers className="w-3.5 h-3.5 text-orange-400" />
          <span>Table Inspector</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              if (tableName) {
                fetchMetadata(tableName, true).then((m) => {
                  if (m) setMetadata(m);
                });
              }
            }}
            disabled={isLoading}
            title="Refresh metadata"
            className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-orange-400" : ""}`} />
          </button>
          <button
            onClick={toggleRightInspector}
            className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Sub tabs */}
      <div className="flex border-b border-slate-800 bg-slate-900/50">
        <button
          onClick={() => setActiveSubTab("visual")}
          className={`flex-1 py-1.5 text-center font-medium border-b-2 transition ${
            activeSubTab === "visual"
              ? "border-orange-500 text-orange-300 bg-orange-500/10"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          Overview
        </button>
        <button
          onClick={() => setActiveSubTab("json")}
          className={`flex-1 py-1.5 text-center font-medium border-b-2 transition ${
            activeSubTab === "json"
              ? "border-orange-500 text-orange-300 bg-orange-500/10"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          Raw Schema
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4 custom-scrollbar">
        {isLoading && !metadata ? (
          <div className="text-center py-8 text-slate-500">
            <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-orange-400" />
            Loading table metadata...
          </div>
        ) : metadata ? (
          activeSubTab === "visual" ? (
            <>
              {/* Table Name & Status */}
              <div className="bg-slate-900 border border-slate-800 rounded p-2.5 space-y-2">
                <div className="text-[11px] text-slate-400">Table Name</div>
                <div className="font-semibold text-slate-100 text-sm">{metadata.table_name}</div>
                <div className="flex items-center gap-2 pt-1 border-t border-slate-800/80">
                  <span className="flex items-center gap-1 text-[11px] text-emerald-400">
                    <CheckCircle2 className="w-3 h-3" />
                    {metadata.table_status}
                  </span>
                  <span className="text-[11px] text-slate-500">•</span>
                  <span className="text-[11px] text-slate-400">{metadata.region}</span>
                </div>
              </div>

              {/* Primary Key Schema */}
              <div className="bg-slate-900 border border-slate-800 rounded p-2.5 space-y-2">
                <div className="flex items-center gap-1.5 text-slate-300 font-semibold">
                  <Key className="w-3.5 h-3.5 text-amber-400" />
                  <span>Primary Key</span>
                </div>
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between items-center bg-slate-950/60 px-2 py-1 rounded">
                    <span className="text-slate-400">Partition Key (HASH):</span>
                    <span className="font-mono text-amber-300 font-medium">
                      {metadata.partition_key} ({metadata.partition_key_type})
                    </span>
                  </div>
                  {metadata.sort_key && (
                    <div className="flex justify-between items-center bg-slate-950/60 px-2 py-1 rounded">
                      <span className="text-slate-400">Sort Key (RANGE):</span>
                      <span className="font-mono text-blue-300 font-medium">
                        {metadata.sort_key} ({metadata.sort_key_type || "S"})
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Global Secondary Indexes */}
              <div className="bg-slate-900 border border-slate-800 rounded p-2.5 space-y-2">
                <div className="flex items-center justify-between text-slate-300 font-semibold">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-orange-400" />
                    <span>Global Secondary Indexes</span>
                  </div>
                  <span className="text-[11px] text-slate-400">{metadata.global_secondary_indexes.length}</span>
                </div>
                {metadata.global_secondary_indexes.length === 0 ? (
                  <div className="text-slate-500 text-[11px] italic">No GSIs defined on this table</div>
                ) : (
                  <div className="space-y-1.5">
                    {metadata.global_secondary_indexes.map((gsi) => (
                      <div key={gsi.index_name} className="bg-slate-950/60 p-2 rounded border border-slate-800/60 space-y-1">
                        <div className="font-medium text-slate-200">{gsi.index_name}</div>
                        <div className="text-[11px] text-slate-400">
                          PK: <span className="text-amber-300 font-mono">{gsi.partition_key}</span>
                          {gsi.sort_key && (
                            <>
                              {" | "}SK: <span className="text-blue-300 font-mono">{gsi.sort_key}</span>
                            </>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Projection: {gsi.projection.projection_type}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Billing Mode & Storage Stats */}
              <div className="bg-slate-900 border border-slate-800 rounded p-2.5 space-y-2">
                <div className="flex items-center gap-1.5 text-slate-300 font-semibold">
                  <Shield className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Capacity & Storage</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-slate-950/60 p-2 rounded">
                    <div className="text-[10px] text-slate-500">Billing Mode</div>
                    <div className="font-medium text-slate-200">{metadata.billing_mode.mode}</div>
                  </div>
                  <div className="bg-slate-950/60 p-2 rounded">
                    <div className="text-[10px] text-slate-500">Item Count</div>
                    <div className="font-medium text-slate-200">
                      {formatNumber(metadata.item_count)}
                    </div>
                  </div>
                  <div className="bg-slate-950/60 p-2 rounded">
                    <div className="text-[10px] text-slate-500">Table Size</div>
                    <div className="font-medium text-slate-200">
                      {formatBytes(metadata.table_size_bytes)}
                    </div>
                  </div>
                  <div className="bg-slate-950/60 p-2 rounded">
                    <div className="text-[10px] text-slate-500">Created</div>
                    <div className="font-medium text-slate-200 truncate" title={metadata.creation_date_time}>
                      {formatDateTime(metadata.creation_date_time)}
                    </div>
                  </div>
                </div>
              </div>

              {/* TTL & Streams */}
              <div className="bg-slate-900 border border-slate-800 rounded p-2.5 space-y-2">
                <div className="flex items-center gap-1.5 text-slate-300 font-semibold">
                  <Clock className="w-3.5 h-3.5 text-sky-400" />
                  <span>TTL & Streams</span>
                </div>
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between items-center bg-slate-950/60 px-2 py-1 rounded">
                    <span className="text-slate-400">TTL Status:</span>
                    <span className="font-medium text-slate-200">{metadata.ttl?.status || "DISABLED"}</span>
                  </div>
                  <div className="flex justify-between items-center bg-slate-950/60 px-2 py-1 rounded">
                    <span className="text-slate-400">DynamoDB Streams:</span>
                    <span className="font-medium text-slate-200">
                      {metadata.stream_specification?.stream_enabled ? "ENABLED" : "DISABLED"}
                    </span>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <pre className="text-[11px] font-mono bg-slate-950 p-2.5 rounded border border-slate-800 text-slate-300 overflow-x-auto whitespace-pre-wrap">
              {metadata.raw_json || JSON.stringify(metadata, null, 2)}
            </pre>
          )
        ) : (
          <div className="text-center py-8 text-slate-500">No metadata available</div>
        )}
      </div>
    </aside>
  );
};
