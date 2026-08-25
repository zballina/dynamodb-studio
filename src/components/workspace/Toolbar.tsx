import React, { useState } from "react";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import { useTableDataStore } from "../../store/useTableDataStore";
import { useActiveTabData } from "../../store/useActiveTabData";
import { useSettingsStore } from "../../store/useSettingsStore";
import { dynamoItemToPlain, dynamoItemToAwsJson } from "../../utils/dynamodb";
import {
  Plus,
  RefreshCw,
  Download,
  Upload,
  HardDriveDownload,
  Sparkles,
  Edit,
  Copy,
  Trash2,
  ChevronDown,
  Check,
  FileJson,
  FileSpreadsheet,
} from "lucide-react";

export const Toolbar: React.FC = () => {
  const { openDialog } = useWorkspaceStore();

  const { refresh } = useTableDataStore();
  const tabData = useActiveTabData();
  const { settings } = useSettingsStore();

  const [showCopyMenu, setShowCopyMenu] = useState(false);
  const [copyToast, setCopyToast] = useState<string | null>(null);

  // Guard: nothing to render if no active tab has been initialized
  if (!tabData) return null;

  const { tableName, isExecuting, selectedItems } = tabData;

  if (!tableName) return null;

  const hasSingleSelection = selectedItems.length === 1;
  const hasSelection = selectedItems.length > 0;
  const isExpertMode = settings.scanConfirmationMode === "EXPERT";

  const handleCopy = async (format: "json" | "dynamodb-json" | "tsv") => {
    if (!hasSelection) return;
    try {
      let text = "";
      if (format === "json") {
        const plains = selectedItems.map((item) => dynamoItemToPlain(item));
        text = JSON.stringify(hasSingleSelection ? plains[0] : plains, null, 2);
      } else if (format === "dynamodb-json") {
        const awsJsonItems = selectedItems.map((item) => dynamoItemToAwsJson(item));
        text = JSON.stringify(hasSingleSelection ? awsJsonItems[0] : awsJsonItems, null, 2);
      } else if (format === "tsv") {
        const plains = selectedItems.map((item) => dynamoItemToPlain(item));
        const allKeys = Array.from(new Set(plains.flatMap((p) => Object.keys(p))));
        const header = allKeys.join("\t");
        const rows = plains.map((p) =>
          allKeys.map((k) => (p[k] !== undefined ? (typeof p[k] === "object" ? JSON.stringify(p[k]) : String(p[k])) : "")).join("\t")
        );
        text = [header, ...rows].join("\n");
      }

      await navigator.clipboard.writeText(text);
      setCopyToast(`Copied ${selectedItems.length} item(s) to clipboard!`);
      setTimeout(() => setCopyToast(null), 2500);
    } catch (err) {
      console.warn("Failed to copy:", err);
    }
    setShowCopyMenu(false);
  };

  return (
    <div className="h-10 bg-slate-900 border-b border-slate-800 px-3 flex items-center justify-between text-xs select-none relative">
      {copyToast && (
        <div className="absolute top-1 left-1/2 -translate-x-1/2 z-50 bg-emerald-600 text-white font-medium text-xs px-3 py-1 rounded shadow-lg flex items-center gap-1.5 animate-in fade-in duration-200">
          <Check className="w-3.5 h-3.5" />
          <span>{copyToast}</span>
        </div>
      )}

      {/* Left: Mutations & Actions */}
      <div className="flex items-center gap-2">
        {/* Create */}
        <button
          onClick={() => openDialog("mutation", { mode: "create", tableName })}
          className="flex items-center gap-1.5 px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded shadow transition"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Item</span>
        </button>

        {/* Edit selected single item */}
        <button
          onClick={() => {
            if (hasSingleSelection) {
              openDialog("mutation", { mode: "edit", tableName, item: selectedItems[0] });
            }
          }}
          disabled={!hasSingleSelection}
          className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded transition disabled:opacity-40 disabled:hover:bg-slate-800 font-medium"
          title={hasSingleSelection ? "Edit selected item" : "Select exactly 1 item to edit"}
        >
          <Edit className="w-3.5 h-3.5 text-amber-400" />
          <span>Edit</span>
        </button>

        {/* Copy / Clipboard Dropdown Menu */}
        <div className="relative">
          <button
            onClick={() => setShowCopyMenu(!showCopyMenu)}
            disabled={!hasSelection}
            className="flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded transition disabled:opacity-40 font-medium"
            title={hasSelection ? "Copy selected row(s) in various formats" : "Select 1 or more rows to copy"}
          >
            <Copy className="w-3.5 h-3.5 text-emerald-400" />
            <span>Copy</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {showCopyMenu && hasSelection && (
            <div
              className="absolute left-0 top-full mt-1 z-50 bg-slate-900 border border-slate-800 rounded-lg shadow-2xl py-1 text-xs text-slate-200 min-w-[200px]"
              onMouseLeave={() => setShowCopyMenu(false)}
            >
              <button
                onClick={() => handleCopy("json")}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-800 flex items-center gap-2"
              >
                <FileJson className="w-3.5 h-3.5 text-sky-400" />
                <span>Copy as JSON</span>
              </button>
              <button
                onClick={() => handleCopy("dynamodb-json")}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-800 flex items-center gap-2"
              >
                <FileJson className="w-3.5 h-3.5 text-orange-400" />
                <span>Copy as DynamoDB-JSON</span>
              </button>
              <button
                onClick={() => handleCopy("tsv")}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-800 flex items-center gap-2"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>Copy as CSV / TSV (Excel)</span>
              </button>
            </div>
          )}
        </div>

        {/* Duplicate selected single item */}
        <button
          onClick={() => {
            if (hasSingleSelection) {
              openDialog("mutation", { mode: "create", tableName, item: selectedItems[0] });
            }
          }}
          disabled={!hasSingleSelection}
          className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded transition disabled:opacity-40 disabled:hover:bg-slate-800 font-medium"
          title={hasSingleSelection ? "Duplicate selected item as new" : "Select exactly 1 item to duplicate"}
        >
          <Copy className="w-3.5 h-3.5 text-sky-400" />
          <span>Duplicate</span>
        </button>

        {/* Delete selected 1 or multiple items */}
        <button
          onClick={() => {
            if (hasSelection) {
              openDialog("deleteConfirm", { tableName, items: selectedItems });
            }
          }}
          disabled={!hasSelection}
          className="flex items-center gap-1.5 px-2.5 py-1 bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-800/60 rounded transition disabled:opacity-30 font-medium"
          title={hasSelection ? `Delete ${selectedItems.length} selected item(s)` : "Select 1 or more items to delete"}
        >
          <Trash2 className="w-3.5 h-3.5 text-rose-400" />
          <span>Delete {hasSelection ? `(${selectedItems.length})` : ""}</span>
        </button>

        <div className="h-4 w-px bg-slate-800 mx-1" />

        {/* Refresh */}
        <button
          onClick={() => refresh()}
          disabled={isExecuting}
          className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded transition"
          title="Refresh current page"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isExecuting ? "animate-spin text-amber-400" : ""}`} />
          <span>Refresh</span>
        </button>

        {/* Full Table Scan - ONLY visible in EXPERT mode */}
        {isExpertMode && (
          <button
            onClick={() => openDialog("fullScanConfirm", { tableName })}
            className="flex items-center gap-1.5 px-2.5 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded transition"
            title="Administrative Full Table Scan (Expert Mode only)"
          >
            <HardDriveDownload className="w-3.5 h-3.5 text-amber-400" />
            <span>Full Table Scan</span>
          </button>
        )}
      </div>

      {/* Right: Import / Export & Cookbook */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => openDialog("import", { tableName })}
          className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 rounded transition"
        >
          <Upload className="w-3.5 h-3.5 text-sky-400" />
          <span>Import</span>
        </button>

        <button
          onClick={() => openDialog("export", { tableName })}
          className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 rounded transition"
        >
          <Download className="w-3.5 h-3.5 text-emerald-400" />
          <span>Export</span>
        </button>

        <button
          onClick={() => openDialog("cookbook", { tableName })}
          className="flex items-center gap-1.5 px-2.5 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded transition"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>Cookbook</span>
        </button>
      </div>
    </div>
  );
};
