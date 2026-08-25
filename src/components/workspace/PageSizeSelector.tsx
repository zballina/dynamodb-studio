import React from "react";
import { useTableDataStore } from "../../store/useTableDataStore";
import { useActiveTabData } from "../../store/useActiveTabData";
import {
  ChevronLeft,
  ChevronRight,
  Zap,
  Clock,
  FileSpreadsheet,
  Database,
} from "lucide-react";
import { formatNumber } from "../../utils/formatting";

export const PageSizeSelector: React.FC = () => {
  const tabData = useActiveTabData();
  const { setPageSize, nextPage, previousPage } = useTableDataStore();

  if (!tabData) return null;

  const {
    tableName,
    connectionId,
    pageSize,
    count,
    scannedCount,
    consumedCapacity,
    executionTimeMs,
    currentPageIndex,
    hasMorePages,
    isExecuting,
  } = tabData;

  const colonIdx = (connectionId || "").indexOf(":");
  const profile = colonIdx !== -1 ? connectionId.slice(0, colonIdx) : connectionId;
  const region = colonIdx !== -1 ? connectionId.slice(colonIdx + 1) : "us-east-1";

  const pageSizes = [10, 20, 50, 100, 250, 500];

  return (
    <div className="h-10 bg-slate-950 border-t border-slate-800 px-3 flex items-center justify-between text-xs select-none">
      {/* Left: Table Connection Badge & Metrics */}
      <div className="flex items-center gap-3 text-slate-400">
        {/* Table & Connection Tag */}
        <div
          className="flex items-center gap-2 px-2.5 py-0.5 bg-slate-900 border border-slate-800 rounded font-mono text-[11px]"
          title={`Target Table: ${tableName} | AWS Profile: ${profile} | Region: ${region}`}
        >
          <div className="flex items-center gap-1 text-slate-100 font-semibold">
            <Database className="w-3 h-3 text-amber-500 shrink-0" />
            <span>{tableName}</span>
          </div>

          <span className="text-slate-700 font-sans">|</span>

          <div className="flex items-center gap-1 text-amber-400 font-medium">
            <span className="text-slate-500 font-sans text-[10px]">Account:</span>
            <span>{profile}</span>
          </div>

          <span className="text-slate-700 font-sans">|</span>

          <div className="flex items-center gap-1 text-sky-400 font-medium">
            <span className="text-slate-500 font-sans text-[10px]">Region:</span>
            <span>{region}</span>
          </div>
        </div>

        <div className="h-4 w-px bg-slate-800" />

        <div className="flex items-center gap-1.5 font-medium text-slate-200">
          <FileSpreadsheet className="w-3.5 h-3.5 text-amber-500" />
          <span>
            Showing <strong className="text-amber-400">{formatNumber(count)}</strong> items
          </span>
          {scannedCount > count && (
            <span className="text-slate-500 text-[11px]" title="Items scanned by DynamoDB before applying filter">
              ({formatNumber(scannedCount)} scanned)
            </span>
          )}
        </div>

        {consumedCapacity !== null && (
          <div
            className="flex items-center gap-1 text-emerald-400 font-mono text-[11px]"
            title="Read Capacity Units consumed in this request"
          >
            <Zap className="w-3 h-3 fill-current" />
            <span>{consumedCapacity.toFixed(1)} RCU</span>
          </div>
        )}

        {executionTimeMs > 0 && (
          <div className="flex items-center gap-1 text-slate-500 text-[11px]">
            <Clock className="w-3 h-3" />
            <span>{executionTimeMs}ms</span>
          </div>
        )}
      </div>

      {/* Right: Page Size & Navigation */}
      <div className="flex items-center gap-3">
        {/* Page size selector */}
        <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded px-2 py-1 text-slate-300">
          <span className="text-slate-400 text-[11px]">Page Limit:</span>
          <select
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            className="bg-transparent text-amber-400 font-bold outline-none cursor-pointer text-xs"
          >
            {pageSizes.map((size) => (
              <option key={size} value={size} className="bg-slate-900 text-slate-200">
                {size}
              </option>
            ))}
          </select>
        </div>

        {/* Page Navigation */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => previousPage()}
            disabled={currentPageIndex <= 0 || isExecuting}
            className="flex items-center gap-1 px-2.5 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-800 disabled:opacity-40 disabled:hover:bg-slate-900 text-slate-200 rounded transition font-medium text-xs"
            title="Go to previous page"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Previous</span>
          </button>

          <span className="px-2 text-slate-400 font-mono text-[11px]">
            Page {currentPageIndex + 1}
          </span>

          <button
            onClick={() => nextPage()}
            disabled={!hasMorePages || isExecuting}
            className="flex items-center gap-1 px-2.5 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-800 disabled:opacity-40 disabled:hover:bg-slate-900 text-slate-200 rounded transition font-medium text-xs"
            title="Fetch next page using LastEvaluatedKey"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
