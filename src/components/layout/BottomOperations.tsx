import React from "react";
import { useOperationStore } from "../../store/useOperationStore";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import { Activity, X, StopCircle, CheckCircle2, AlertCircle, Clock } from "lucide-react";
import { formatNumber } from "../../utils/formatting";

export const BottomOperations: React.FC = () => {
  const { activeOperations, recentOperations, cancel } = useOperationStore();
  const { toggleBottomOperations } = useWorkspaceStore();

  const activeList = Object.values(activeOperations);
  const totalJobs = activeList.length + recentOperations.length;

  return (
    <div className="h-44 bg-slate-950 border-t border-slate-800 flex flex-col select-none text-xs z-10 shadow-2xl">
      {/* Header */}
      <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between bg-slate-900/70">
        <div className="flex items-center gap-2 font-semibold text-slate-200">
          <Activity className="w-3.5 h-3.5 text-orange-400" />
          <span>Background Operations ({activeList.length} active)</span>
        </div>
        <button
          onClick={toggleBottomOperations}
          className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Task List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5 custom-scrollbar">
        {totalJobs === 0 ? (
          <div className="text-center py-6 text-slate-500">
            No active or recent background operations (FullScan, Import, Export)
          </div>
        ) : (
          <>
            {/* Active Operations */}
            {activeList.map((op) => (
              <div
                key={op.operation_id}
                className="bg-slate-900 border border-slate-800 rounded p-2 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                  <span className="font-semibold text-amber-300">
                    {op.operation_type} ({op.table_name})
                  </span>
                </div>

                <div className="flex-1 text-slate-300 truncate font-mono text-[11px]">
                  {op.message || `Processed ${formatNumber(op.items_processed)} items across ${op.pages_processed} pages`}
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-slate-400 text-[11px]">
                    {(op.elapsed_time_ms / 1000).toFixed(1)}s
                  </span>
                  <button
                    onClick={() => cancel(op.operation_id)}
                    className="flex items-center gap-1 px-2 py-0.5 bg-rose-950/60 hover:bg-rose-900 border border-rose-800/80 text-rose-300 rounded transition"
                  >
                    <StopCircle className="w-3 h-3" />
                    <span>Cancel</span>
                  </button>
                </div>
              </div>
            ))}

            {/* Recent Completed / Cancelled Operations */}
            {recentOperations.map((op) => (
              <div
                key={op.operation_id}
                className="bg-slate-900/50 border border-slate-800/60 rounded p-1.5 flex items-center justify-between text-slate-400 text-[11px]"
              >
                <div className="flex items-center gap-2">
                  {op.status === "Completed" ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : op.status === "Cancelled" ? (
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                  )}
                  <span className="font-medium text-slate-300">
                    {op.operation_type} - {op.table_name}
                  </span>
                </div>
                <div>{op.message || `${op.status}: ${formatNumber(op.items_processed)} items`}</div>
                <div>{(op.elapsed_time_ms / 1000).toFixed(1)}s</div>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
};
