import React, { useState } from "react";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import { useConnectionStore } from "../../store/useConnectionStore";
import { exportTable } from "../../services/tauri/operations";
import { AlertTriangle, HardDriveDownload, X } from "lucide-react";

export const FullScanConfirmDialog: React.FC = () => {
  const { activeDialog, dialogData, closeDialog, toggleBottomOperations } = useWorkspaceStore();
  const { selectedProfile, selectedRegion } = useConnectionStore();

  const [pageSize, setPageSize] = useState(50);
  const [isStarting, setIsStarting] = useState(false);

  if (activeDialog !== "fullScanConfirm") return null;
  const tableName = dialogData?.tableName;

  const handleStart = async () => {
    setIsStarting(true);
    const opId = `fullscan-${Date.now()}`;

    try {
      exportTable(opId, selectedProfile, selectedRegion, tableName, "/tmp/discard", "JSON", pageSize).catch(() => {});
      closeDialog();
      toggleBottomOperations();
    } catch (_) {
      setIsStarting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-lg shadow-2xl w-full max-w-md p-4 space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
            <AlertTriangle className="w-4 h-4" />
            <span>FULL TABLE SCAN</span>
          </div>
          <button onClick={closeDialog} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2 text-slate-300">
          <div>
            Table: <strong className="text-slate-100">{tableName}</strong>
          </div>
          <p className="text-slate-400">
            This operation will iterate through the entire table using consecutive paginated requests.
            It may consume significant read capacity (RCU) and take a long time on large tables.
          </p>
        </div>

        <div className="bg-slate-950 p-3 rounded border border-slate-800 flex items-center justify-between">
          <span className="text-slate-400 font-medium">Page Size per Request:</span>
          <select
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            className="bg-slate-900 border border-slate-700 text-amber-400 font-bold rounded px-2 py-1 outline-none text-xs"
          >
            <option value={20}>20</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
            <option value={250}>250</option>
            <option value={500}>500</option>
          </select>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
          <button
            onClick={closeDialog}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded font-medium transition"
          >
            Cancel
          </button>
          <button
            onClick={handleStart}
            disabled={isStarting}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded font-bold transition shadow"
          >
            <HardDriveDownload className="w-3.5 h-3.5" />
            <span>Start Full Scan</span>
          </button>
        </div>
      </div>
    </div>
  );
};
