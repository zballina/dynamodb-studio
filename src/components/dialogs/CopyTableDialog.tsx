import React, { useState } from "react";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import { useConnectionStore } from "../../store/useConnectionStore";
import { copyTable } from "../../services/tauri/tables";
import { Copy, X, AlertCircle, ArrowRight } from "lucide-react";

export const CopyTableDialog: React.FC = () => {
  const { activeDialog, dialogData, closeDialog, toggleBottomOperations } = useWorkspaceStore();
  const { profiles, selectedProfile, selectedRegion } = useConnectionStore();

  const [dstProfile, setDstProfile] = useState(selectedProfile);
  const [dstRegion, setDstRegion] = useState(selectedRegion);
  const [dstTableName, setDstTableName] = useState("");
  const [copyData, setCopyData] = useState(true);
  const [batchSize, setBatchSize] = useState(25);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (activeDialog !== "copyTable") return null;
  const srcTable = dialogData?.tableName || "";

  const regions = [
    "us-east-1",
    "us-east-2",
    "us-west-1",
    "us-west-2",
    "eu-west-1",
    "eu-west-2",
    "eu-west-3",
    "eu-central-1",
    "eu-north-1",
    "ap-northeast-1",
    "ap-northeast-2",
    "ap-southeast-1",
    "ap-southeast-2",
    "ap-south-1",
    "sa-east-1",
    "ca-central-1",
  ];

  const handleCopy = async () => {
    const finalDstTable = dstTableName.trim() || srcTable;
    if (
      selectedProfile === dstProfile &&
      selectedRegion === dstRegion &&
      srcTable === finalDstTable
    ) {
      setError("Destination table cannot be identical to source in the same account and region. Choose a different name or destination.");
      return;
    }

    setIsStarting(true);
    setError(null);
    const opId = `copy-${Date.now()}`;

    try {
      await copyTable(
        opId,
        selectedProfile,
        selectedRegion,
        srcTable,
        dstProfile,
        dstRegion,
        finalDstTable,
        true,
        copyData,
        batchSize
      );
      closeDialog();
      toggleBottomOperations();
    } catch (err: any) {
      setError(err.message || "Failed to start cross-region table copy");
      setIsStarting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-lg shadow-2xl w-full max-w-lg p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <div className="flex items-center gap-2 text-indigo-400 font-bold text-sm">
            <Copy className="w-4 h-4" />
            <span>Copy Table Across Accounts / Regions</span>
          </div>
          <button onClick={closeDialog} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="p-2.5 bg-rose-950/40 border border-rose-800/60 rounded text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Visual pipeline representation */}
        <div className="grid grid-cols-5 items-center gap-2 bg-slate-950/60 p-3 rounded border border-slate-800 text-center">
          <div className="col-span-2 space-y-1">
            <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-bold">Source</span>
            <div className="font-mono font-bold text-amber-400 truncate">{srcTable}</div>
            <div className="text-[10px] text-slate-400 truncate">{selectedProfile} ({selectedRegion})</div>
          </div>

          <div className="col-span-1 flex justify-center text-slate-500">
            <ArrowRight className="w-5 h-5 text-indigo-400 animate-pulse" />
          </div>

          <div className="col-span-2 space-y-1">
            <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-bold">Destination</span>
            <div className="font-mono font-bold text-emerald-400 truncate">{dstTableName.trim() || srcTable}</div>
            <div className="text-[10px] text-slate-400 truncate">{dstProfile} ({dstRegion})</div>
          </div>
        </div>

        <div className="space-y-3 text-slate-300">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Destination Profile / Account:</label>
              <select
                value={dstProfile}
                onChange={(e) => setDstProfile(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 outline-none focus:border-indigo-500"
              >
                {profiles.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name} {p.is_sso ? "(SSO)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Destination Region:</label>
              <select
                value={dstRegion}
                onChange={(e) => setDstRegion(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 outline-none focus:border-indigo-500"
              >
                {regions.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Destination Table Name:</label>
            <input
              type="text"
              placeholder={srcTable}
              value={dstTableName}
              onChange={(e) => setDstTableName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 outline-none focus:border-indigo-500 font-mono text-xs"
            />
            <span className="text-[10px] text-slate-500 mt-0.5 block">Leave empty to use the same table name.</span>
          </div>

          <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={copyData}
                onChange={(e) => setCopyData(e.target.checked)}
                className="rounded accent-indigo-500"
              />
              <span>Copy Table Data (Full stream batch transfer)</span>
            </label>

            <select
              value={batchSize}
              onChange={(e) => setBatchSize(Number(e.target.value))}
              className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-300 text-xs"
            >
              <option value={25}>25 items/batch</option>
              <option value={50}>50 items/batch</option>
              <option value={100}>100 items/batch</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
          <button
            onClick={closeDialog}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded font-medium transition"
          >
            Cancel
          </button>
          <button
            onClick={handleCopy}
            disabled={isStarting}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded font-bold transition shadow disabled:opacity-50"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{isStarting ? "Starting..." : "Start Copy Pipeline"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
