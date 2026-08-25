import React, { useState } from "react";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import { useTableDataStore } from "../../store/useTableDataStore";
import { useActiveTabData } from "../../store/useActiveTabData";
import { useTableMetadataStore } from "../../store/useTableMetadataStore";
import { deleteItem, batchWrite } from "../../services/tauri/mutations";
import { DynamoItem, DynamoValue } from "../../types/dynamodb";
import { dynamoItemToPlain } from "../../utils/dynamodb";
import { Trash2, AlertTriangle, X, Key, ArrowUpDown } from "lucide-react";

export const DeleteConfirmDialog: React.FC = () => {
  const { activeDialog, dialogData, closeDialog } = useWorkspaceStore();
  const tabData = useActiveTabData();
  const { tableMetadataMap, tables } = useTableMetadataStore();
  const { refresh, setSelectedItems } = useTableDataStore();

  // Resolve profile/region from the active tab's pinned connectionId
  const connectionId = tabData?.connectionId ?? "";
  const colonIdx = connectionId.indexOf(":");
  const selectedProfile = colonIdx !== -1 ? connectionId.slice(0, colonIdx) : connectionId;
  const selectedRegion = colonIdx !== -1 ? connectionId.slice(colonIdx + 1) : "us-east-1";

  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (activeDialog !== "deleteConfirm") return null;

  const tableName = dialogData?.tableName;
  const itemsToDelete: DynamoItem[] = dialogData?.items || (dialogData?.item ? [dialogData.item] : []);

  const cacheKey = `${selectedProfile}:${selectedRegion}:${tableName}`;
  const metadata = tableName ? tableMetadataMap[cacheKey] : null;
  const tableSummary = tables.find((t) => t.name === tableName);

  const pkName = metadata?.partition_key || tableSummary?.partition_key;
  const skName = metadata?.sort_key || tableSummary?.sort_key;

  const handleDelete = async () => {
    if (!tableName || itemsToDelete.length === 0 || !pkName) return;

    setIsDeleting(true);
    setError(null);

    try {
      if (itemsToDelete.length === 1) {
        const rawItem = itemsToDelete[0];
        const keyMap: Record<string, DynamoValue> = {};
        if (rawItem[pkName]) {
          keyMap[pkName] = rawItem[pkName];
        }
        if (skName && rawItem[skName]) {
          keyMap[skName] = rawItem[skName];
        }
        await deleteItem(selectedProfile, selectedRegion, tableName, keyMap);
      } else {
        // Multi-item batch deletion
        const deleteKeys: Record<string, DynamoValue>[] = itemsToDelete.map((rawItem) => {
          const keyMap: Record<string, DynamoValue> = {};
          if (rawItem[pkName]) {
            keyMap[pkName] = rawItem[pkName];
          }
          if (skName && rawItem[skName]) {
            keyMap[skName] = rawItem[skName];
          }
          return keyMap;
        });

        await batchWrite(selectedProfile, selectedRegion, tableName, [], deleteKeys);
      }

      setSelectedItems([]);
      await refresh();
      closeDialog();
    } catch (err: any) {
      setError(err.message || "Failed to delete item(s)");
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-lg shadow-2xl w-full max-w-lg p-5 space-y-4 text-xs max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-2.5 shrink-0">
          <div className="flex items-center gap-2 text-rose-400 font-bold text-sm">
            <AlertTriangle className="w-4 h-4" />
            <span>Confirm Deletion</span>
          </div>
          <button onClick={closeDialog} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-slate-300 shrink-0">
          Are you sure you want to permanently delete{" "}
          <strong className="text-rose-300 font-bold">
            {itemsToDelete.length} {itemsToDelete.length === 1 ? "item" : "items"}
          </strong>{" "}
          from table <strong className="text-slate-100">{tableName}</strong>?
        </p>

        {/* Keys Details Preview */}
        <div className="flex-1 min-h-0 bg-slate-950 border border-slate-800 rounded-md p-2.5 overflow-y-auto custom-scrollbar space-y-1.5">
          <div className="text-[11px] font-bold text-slate-400 mb-1">
            Target Keys (Partition & Sort values):
          </div>
          {itemsToDelete.map((rawItem, idx) => {
            const plain = dynamoItemToPlain(rawItem);
            const pkVal = pkName ? String(plain[pkName] ?? "") : "N/A";
            const skVal = skName ? String(plain[skName] ?? "") : null;

            return (
              <div
                key={idx}
                className="bg-slate-900 border border-slate-800/80 rounded px-2.5 py-1.5 flex flex-col gap-1 text-[11px]"
              >
                <div className="flex items-center gap-1.5">
                  <Key className="w-3 h-3 text-amber-400 shrink-0" />
                  <span className="text-slate-400 font-medium">{pkName}:</span>
                  <span className="font-mono text-amber-300 font-bold truncate">{pkVal}</span>
                </div>
                {skName && (
                  <div className="flex items-center gap-1.5 pl-4">
                    <ArrowUpDown className="w-3 h-3 text-blue-400 shrink-0" />
                    <span className="text-slate-400 font-medium">{skName}:</span>
                    <span className="font-mono text-blue-300 truncate">{skVal ?? "null"}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {error && (
          <div className="p-2.5 bg-rose-950/40 border border-rose-800/60 rounded text-rose-300 shrink-0">
            {error}
          </div>
        )}

        {/* Footer */}
        <div className="flex justify-end gap-2 pt-2 border-t border-slate-800 shrink-0">
          <button
            onClick={closeDialog}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded font-medium transition"
          >
            Cancel
          </button>
          <button
            onClick={handleDelete}
            disabled={isDeleting}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded font-bold transition shadow"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isDeleting ? "Deleting..." : `Delete ${itemsToDelete.length === 1 ? "Item" : `${itemsToDelete.length} Items`}`}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
