import React, { useState } from "react";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import { useConnectionStore } from "../../store/useConnectionStore";
import { exportTable } from "../../services/tauri/operations";
import { save } from "@tauri-apps/plugin-dialog";
import { Download, X, AlertCircle, FolderOpen } from "lucide-react";

export const ExportDialog: React.FC = () => {
  const { activeDialog, dialogData, closeDialog, toggleBottomOperations } = useWorkspaceStore();
  const { selectedProfile, selectedRegion } = useConnectionStore();

  const [format, setFormat] = useState<"JSON" | "DYNAMODB_JSON" | "CSV">("JSON");
  const [filePath, setFilePath] = useState("");
  const [pageSize, setPageSize] = useState(100);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (activeDialog !== "export") return null;
  const tableName = dialogData?.tableName || "table";

  const handleBrowseFile = async () => {
    try {
      const ext = format === "CSV" ? "csv" : "json";
      const selected = await save({
        title: "Select Export Destination",
        defaultPath: `${tableName}_export.${ext}`,
        filters: [
          {
            name: format === "CSV" ? "CSV File" : "JSON File",
            extensions: [ext],
          },
        ],
      });
      if (selected) {
        setFilePath(selected);
      }
    } catch (err: any) {
      console.warn("Native file picker unavailable, falling back to manual entry:", err);
    }
  };

  const handleExport = async () => {
    if (!filePath.trim()) {
      setError("Please choose or specify a target file path.");
      return;
    }

    setIsExporting(true);
    setError(null);
    const opId = `export-${Date.now()}`;

    try {
      await exportTable(
        opId,
        selectedProfile,
        selectedRegion,
        tableName,
        filePath.trim(),
        format,
        pageSize
      );
      closeDialog();
      toggleBottomOperations();
    } catch (err: any) {
      setError(err.message || "Failed to start export operation");
      setIsExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-lg shadow-2xl w-full max-w-md p-4 space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
            <Download className="w-4 h-4" />
            <span>Export Table Data</span>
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

        <div className="space-y-3 text-slate-300">
          <div>
            <span className="text-slate-400">Table:</span>{" "}
            <strong className="text-slate-100 font-mono">{tableName}</strong>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Target File Destination:</label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="/path/to/exported_file.json"
                value={filePath}
                onChange={(e) => setFilePath(e.target.value)}
                className="flex-1 bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 outline-none focus:border-emerald-500 font-mono text-xs"
              />
              <button
                type="button"
                onClick={handleBrowseFile}
                className="flex items-center gap-1 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-700 font-medium transition"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Browse</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Format:</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as any)}
                className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-200 outline-none"
              >
                <option value="JSON">Standard JSON</option>
                <option value="DYNAMODB_JSON">DynamoDB Lossless JSON</option>
                <option value="CSV">CSV</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Batch Scan Page Size:</label>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-200 outline-none"
              >
                <option value={50}>50 items/page</option>
                <option value={100}>100 items/page</option>
                <option value={250}>250 items/page</option>
              </select>
            </div>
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
            onClick={handleExport}
            disabled={isExporting}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold transition shadow disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isExporting ? "Starting..." : "Start Export"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
