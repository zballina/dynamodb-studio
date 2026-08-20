import React, { useMemo, useState, useEffect } from "react";
import { AgGridReact } from "ag-grid-react";
import { ColDef, ModuleRegistry, SelectionChangedEvent, CellContextMenuEvent } from "ag-grid-community";
import { AllCommunityModule } from "ag-grid-community";
import { useTableDataStore } from "../../store/useTableDataStore";
import { useTableMetadataStore } from "../../store/useTableMetadataStore";
import { useConnectionStore } from "../../store/useConnectionStore";
import { useSettingsStore } from "../../store/useSettingsStore";
import { dynamoItemToPlain, dynamoItemToAwsJson } from "../../utils/dynamodb";
import { Key, ArrowUpDown, Copy, Check, FileJson, FileSpreadsheet } from "lucide-react";

// Register AG Grid Community modules
ModuleRegistry.registerModules([AllCommunityModule]);

interface ContextMenuState {
  x: number;
  y: number;
  cellValue: any;
  colId: string;
  rawItem: any;
  plainItem: any;
}

export const DataGrid: React.FC = () => {
  const { items, currentTable, isExecuting, setSelectedItems, selectedItems } = useTableDataStore();
  const { tableMetadataMap, tables } = useTableMetadataStore();
  const { selectedProfile, selectedRegion } = useConnectionStore();
  const { isDark } = useSettingsStore();

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  const cacheKey = `${selectedProfile}:${selectedRegion}:${currentTable}`;
  const metadata = currentTable ? tableMetadataMap[cacheKey] : null;
  const tableSummary = tables.find((t) => t.name === currentTable);

  // Extract PK and SK reliably from full metadata or table summary fallback
  const pkName = metadata?.partition_key || tableSummary?.partition_key;
  const skName = metadata?.sort_key || tableSummary?.sort_key;

  // Close context menu on outside click
  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    window.addEventListener("click", handleClick);
    return () => window.removeEventListener("click", handleClick);
  }, []);

  const copyToClipboard = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyFeedback(`Copied ${label} to clipboard!`);
      setTimeout(() => setCopyFeedback(null), 2500);
    } catch (err) {
      console.warn("Failed to copy:", err);
    }
    setContextMenu(null);
  };

  // Extract all distinct attribute keys from items
  const { rowData, colDefs } = useMemo(() => {
    if (!items || items.length === 0) {
      return { rowData: [], colDefs: [] };
    }

    const attributeSet = new Set<string>();

    // Collect all column names
    items.forEach((item) => {
      Object.keys(item).forEach((k) => attributeSet.add(k));
    });

    const nonKeyCols = Array.from(attributeSet).filter(
      (k) => k !== pkName && k !== skName
    );
    nonKeyCols.sort();

    const cols: ColDef[] = [];

    // Pinned Partition Key Column with SINGLE checkbox selection
    if (pkName) {
      cols.push({
        field: pkName,
        headerName: `${pkName} (PK)`,
        pinned: "left",
        width: 220,
        checkboxSelection: true,
        headerCheckboxSelection: true,
        headerComponent: () => (
          <div className="flex items-center gap-1 font-bold text-amber-500">
            <Key className="w-3.5 h-3.5" />
            <span>{pkName} (PK)</span>
          </div>
        ),
        cellRenderer: (params: any) => (
          <span className="font-mono font-bold text-amber-500 select-text">
            {params.value !== undefined ? String(params.value) : ""}
          </span>
        ),
      });
    } else {
      cols.push({
        headerName: "",
        pinned: "left",
        width: 50,
        checkboxSelection: true,
        headerCheckboxSelection: true,
      });
    }

    // Pinned Sort Key Column
    if (skName) {
      cols.push({
        field: skName,
        headerName: `${skName} (SK)`,
        pinned: "left",
        width: 200,
        headerComponent: () => (
          <div className="flex items-center gap-1 font-bold text-blue-500">
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>{skName} (SK)</span>
          </div>
        ),
        cellRenderer: (params: any) => (
          <span className="font-mono font-medium text-blue-500 select-text">
            {params.value !== undefined ? String(params.value) : ""}
          </span>
        ),
      });
    }

    // Other non-key attributes
    nonKeyCols.forEach((col) => {
      cols.push({
        field: col,
        headerName: col,
        minWidth: 160,
        cellRenderer: (params: any) => {
          const val = params.value;
          if (val === undefined || val === null) {
            return <span className="text-slate-500 italic text-[11px]">null</span>;
          }
          if (typeof val === "boolean") {
            return (
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                  val ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" : "bg-rose-500/20 text-rose-600 dark:text-rose-300"
                }`}
              >
                {val ? "TRUE" : "FALSE"}
              </span>
            );
          }
          if (typeof val === "object") {
            return (
              <span className="font-mono text-slate-500 dark:text-slate-300 text-[11px] truncate block select-text" title={JSON.stringify(val)}>
                {JSON.stringify(val)}
              </span>
            );
          }
          return <span className="text-slate-800 dark:text-slate-200 select-text">{String(val)}</span>;
        },
      });
    });

    // Prepare row data
    const rows = items.map((rawItem) => {
      const plain = dynamoItemToPlain(rawItem);
      return {
        ...plain,
        __rawItem: rawItem,
      };
    });

    return { rowData: rows, colDefs: cols };
  }, [items, pkName, skName]);

  const handleSelectionChanged = (event: SelectionChangedEvent) => {
    const selectedNodes = event.api.getSelectedNodes();
    const rawItems = selectedNodes
      .map((node) => node.data?.__rawItem)
      .filter(Boolean);
    setSelectedItems(rawItems);
  };

  const handleCellContextMenu = (event: CellContextMenuEvent) => {
    if (event.event) {
      event.event.preventDefault();
      setContextMenu({
        x: (event.event as MouseEvent).clientX,
        y: (event.event as MouseEvent).clientY,
        cellValue: event.value,
        colId: event.column?.getColId() || "",
        rawItem: event.data?.__rawItem,
        plainItem: event.data,
      });
    }
  };

  const themeClass = isDark ? "ag-theme-quartz-dark" : "ag-theme-quartz";

  return (
    <div className={`flex-1 w-full h-full ${themeClass} select-text relative`}>
      {/* Toast Feedback */}
      {copyFeedback && (
        <div className="absolute top-3 right-4 z-40 bg-emerald-600 text-white font-medium text-xs px-3 py-1.5 rounded-md shadow-lg flex items-center gap-1.5 animate-in fade-in slide-in-from-top duration-200">
          <Check className="w-3.5 h-3.5" />
          <span>{copyFeedback}</span>
        </div>
      )}

      {isExecuting ? (
        <div className="h-full flex flex-col items-center justify-center text-slate-400">
          <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin mb-3" />
          <span>Retrieving page from DynamoDB...</span>
        </div>
      ) : rowData.length === 0 ? (
        <div className="h-full flex flex-col items-center justify-center text-slate-500 space-y-2">
          <div className="text-sm font-medium text-slate-400">No items returned</div>
          <div className="text-xs text-slate-500">
            Click <strong>Run</strong> to execute a scan or query with the configured limit
          </div>
        </div>
      ) : (
        <AgGridReact
          rowData={rowData}
          columnDefs={colDefs}
          defaultColDef={{
            resizable: true,
            sortable: true,
            filter: true,
            suppressMovable: false,
          }}
          enableCellTextSelection={true}
          ensureDomOrder={true}
          rowSelection={{
            mode: "multiRow",
            checkboxes: false,
            enableClickSelection: true,
          }}
          onSelectionChanged={handleSelectionChanged}
          onCellContextMenu={handleCellContextMenu}
          animateRows={false}
        />
      )}

      {/* Right Click Context Menu */}
      {contextMenu && (
        <div
          style={{
            top: `${Math.min(contextMenu.y, window.innerHeight - 250)}px`,
            left: `${Math.min(contextMenu.x, window.innerWidth - 240)}px`,
          }}
          className="fixed z-50 bg-slate-900 border border-slate-800 rounded-lg shadow-2xl py-1 text-xs text-slate-200 min-w-[220px] select-none"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-1.5 text-[10px] text-slate-500 border-b border-slate-800 font-bold uppercase tracking-wider">
            Copy Options
          </div>

          <button
            onClick={() => {
              const val = contextMenu.cellValue;
              const text = typeof val === "object" ? JSON.stringify(val, null, 2) : String(val ?? "");
              copyToClipboard(text, `cell (${contextMenu.colId})`);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-800 flex items-center gap-2 transition"
          >
            <Copy className="w-3.5 h-3.5 text-amber-400" />
            <span>Copy Cell Value</span>
          </button>

          {contextMenu.plainItem && (
            <>
              <button
                onClick={() => {
                  const { __rawItem, ...plain } = contextMenu.plainItem;
                  copyToClipboard(JSON.stringify(plain, null, 2), "row (JSON)");
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-800 flex items-center gap-2 transition"
              >
                <FileJson className="w-3.5 h-3.5 text-sky-400" />
                <span>Copy Row (JSON)</span>
              </button>

              {contextMenu.rawItem && (
                <button
                  onClick={() => {
                    const awsJson = dynamoItemToAwsJson(contextMenu.rawItem);
                    copyToClipboard(JSON.stringify(awsJson, null, 2), "row (DynamoDB JSON)");
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-slate-800 flex items-center gap-2 transition"
                >
                  <FileJson className="w-3.5 h-3.5 text-orange-400" />
                  <span>Copy Row (DynamoDB-JSON)</span>
                </button>
              )}
            </>
          )}

          {selectedItems.length > 0 && (
            <>
              <div className="my-1 border-t border-slate-800" />
              <button
                onClick={() => {
                  const plains = selectedItems.map((item) => dynamoItemToPlain(item));
                  copyToClipboard(JSON.stringify(plains, null, 2), `${selectedItems.length} selected rows`);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-800 flex items-center gap-2 transition"
              >
                <Copy className="w-3.5 h-3.5 text-emerald-400" />
                <span>Copy {selectedItems.length} Selected (JSON)</span>
              </button>

              <button
                onClick={() => {
                  const awsItems = selectedItems.map((item) => dynamoItemToAwsJson(item));
                  copyToClipboard(JSON.stringify(awsItems, null, 2), `${selectedItems.length} selected rows (DynamoDB-JSON)`);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-800 flex items-center gap-2 transition"
              >
                <FileJson className="w-3.5 h-3.5 text-amber-400" />
                <span>Copy {selectedItems.length} Selected (DynamoDB-JSON)</span>
              </button>

              <button
                onClick={() => {
                  const plains = selectedItems.map((item) => dynamoItemToPlain(item));
                  if (plains.length === 0) return;
                  const allKeys = Array.from(new Set(plains.flatMap((p) => Object.keys(p))));
                  const header = allKeys.join("\t");
                  const rows = plains.map((p) =>
                    allKeys.map((k) => (p[k] !== undefined ? (typeof p[k] === "object" ? JSON.stringify(p[k]) : String(p[k])) : "")).join("\t")
                  );
                  const tsv = [header, ...rows].join("\n");
                  copyToClipboard(tsv, `${selectedItems.length} selected rows as TSV`);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-800 flex items-center gap-2 transition"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>Copy {selectedItems.length} Selected (TSV / Excel)</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
