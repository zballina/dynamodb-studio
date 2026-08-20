import React, { useState } from "react";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import { useConnectionStore } from "../../store/useConnectionStore";
import { useTableMetadataStore } from "../../store/useTableMetadataStore";
import { deleteTable } from "../../services/tauri/tables";
import { Trash2, AlertTriangle, X } from "lucide-react";

export const DeleteTableModal: React.FC = () => {
  const { activeDialog, dialogData, closeDialog, closeTab, tabs } = useWorkspaceStore();
  const { selectedProfile, selectedRegion } = useConnectionStore();
  const { loadTables } = useTableMetadataStore();

  const [confirmName, setConfirmName] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (activeDialog !== "deleteTable") return null;
  const tableName = dialogData?.tableName || "";

  const handleDelete = async () => {
    if (confirmName !== tableName) {
      setError(`Table name does not match '${tableName}'.`);
      return;
    }

    setIsDeleting(true);
    setError(null);

    try {
      await deleteTable(selectedProfile, selectedRegion, tableName);
      // Close open tab for this table if open
      const tab = tabs.find((t) => t.tableName === tableName);
      if (tab) {
        closeTab(tab.id);
      }
      await loadTables();
      closeDialog();
    } catch (err: any) {
      setError(err.message || "Failed to delete table");
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-rose-900/60 rounded-lg shadow-2xl w-full max-w-md p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <div className="flex items-center gap-2 text-rose-400 font-bold text-sm">
            <Trash2 className="w-4 h-4" />
            <span>Delete Table Permanently</span>
          </div>
          <button onClick={closeDialog} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="p-2.5 bg-rose-950/50 border border-rose-800 rounded text-rose-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="p-3 bg-rose-950/20 border border-rose-900/40 rounded space-y-2 text-slate-300">
          <p className="font-semibold text-rose-300">Warning: This action is irreversible!</p>
          <p className="text-slate-400 leading-relaxed">
            Deleting table <strong className="text-rose-200 font-mono">{tableName}</strong> will permanently drop all its items, schema definitions, global secondary indexes, streams, and alarms.
          </p>
        </div>

        <div className="space-y-1">
          <label className="block text-slate-400">
            Type <strong className="text-slate-200 font-mono">{tableName}</strong> to confirm:
          </label>
          <input
            type="text"
            placeholder={tableName}
            value={confirmName}
            onChange={(e) => setConfirmName(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 focus:border-rose-500 rounded px-2.5 py-2 text-slate-100 font-mono outline-none text-xs"
            autoFocus
          />
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
          <button
            onClick={closeDialog}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded font-medium transition"
          >
            Cancel
          </button>
          <button
            onClick={handleDelete}
            disabled={confirmName !== tableName || isDeleting}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded font-bold transition shadow disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isDeleting ? "Deleting..." : "Delete Table"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
