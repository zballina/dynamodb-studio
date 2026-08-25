import React, { useMemo, useState, useEffect, useCallback } from "react";
import { AgGridReact } from "ag-grid-react";
import {
  ColDef,
  ModuleRegistry,
  CellContextMenuEvent,
  GridReadyEvent,
  FirstDataRenderedEvent,
  SelectionChangedEvent,
} from "ag-grid-community";
import { AllCommunityModule } from "ag-grid-community";
import { useTableDataStore } from "../../store/useTableDataStore";
import { useActiveTabData } from "../../store/useActiveTabData";
import { useTableMetadataStore } from "../../store/useTableMetadataStore";
import { useSettingsStore } from "../../store/useSettingsStore";
import { dynamoItemToPlain, dynamoItemToAwsJson } from "../../utils/dynamodb";
import { Key, ArrowUpDown, Copy, Check, FileJson, FileSpreadsheet, Filter } from "lucide-react";

// Register AG Grid Community modules once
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
  const tabData = useActiveTabData();
  const { setSelectedItems, setExpression } = useTableDataStore();
  const { tableMetadataMap, tables } = useTableMetadataStore();
  const { isDark } = useSettingsStore();

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [gridApi, setGridApi] = useState<any>(null);

  // Build metadata cache key from tab's pinned connectionId
  const cacheKey = tabData
    ? `${tabData.connectionId.split(":")[0]}:${tabData.connectionId.slice(tabData.connectionId.indexOf(":") + 1)}:${tabData.tableName}`
    : null;
  const metadata = cacheKey ? tableMetadataMap[cacheKey] : null;
  const tableSummary = tabData ? tables.find((t) => t.name === tabData.tableName) : null;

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

  const addToFilter = (colId: string, val: any, mode: "equals" | "begins_with" = "equals") => {
    if (val === undefined || val === null || !colId) return;

    let condition = "";
    if (typeof val === "number" || typeof val === "boolean") {
      condition = `${colId} = ${val}`;
    } else if (typeof val === "string") {
      if (mode === "begins_with") {
        condition = `begins_with(${colId}, '${val}')`;
      } else {
        condition = `${colId} = '${val}'`;
      }
    } else {
      condition = `${colId} = '${JSON.stringify(val)}'`;
    }

    const currentExpr = tabData?.expression?.trim() || "";
    const updated = currentExpr ? `${currentExpr} AND ${condition}` : condition;
    setExpression(updated);
    setContextMenu(null);
    setCopyFeedback(`Added "${condition}" to filter!`);
    setTimeout(() => setCopyFeedback(null), 2500);
  };

  // Auto-size all columns after data renders so UUIDs and text fit naturally
  const autoSize = useCallback(
    (api: any) => {
      if (api) {
        setTimeout(() => {
          api.autoSizeAllColumns(false);
        }, 100);
      }
    },
    []
  );

  const onGridReady = (event: GridReadyEvent) => {
    setGridApi(event.api);
  };

  const onFirstDataRendered = (event: FirstDataRenderedEvent) => {
    autoSize(event.api);
  };

  // Build a cell value display string for a given raw value
  const formatCellValue = (val: any): string => {
    if (val === null || val === undefined) return "";
    if (typeof val === "object") return JSON.stringify(val);
    return String(val);
  };

  // Build column definitions and row data
  const { rowData, colDefs } = useMemo(() => {
    const items = tabData?.items ?? [];
    if (!items || items.length === 0) {
      return { rowData: [], colDefs: [] };
    }

    const attributeSet = new Set<string>();
    items.forEach((item) => {
      Object.keys(item).forEach((k) => attributeSet.add(k));
    });

    const nonKeyCols = Array.from(attributeSet).filter(
      (k) => k !== pkName && k !== skName
    );
    nonKeyCols.sort();

    const cols: ColDef[] = [];

    // Partition Key column — pinned left, resizable, auto-sized
    if (pkName) {
      cols.push({
        field: pkName,
        headerName: `${pkName} (PK)`,
        pinned: "left",
        minWidth: 160,
        resizable: true,
        headerComponent: () => (
          <div className="flex items-center gap-1 font-bold text-amber-500">
            <Key className="w-3.5 h-3.5" />
            <span>{pkName} (PK)</span>
          </div>
        ),
        cellRenderer: (params: any) => {
          const str = formatCellValue(params.value);
          return (
            <span
              className="font-mono font-bold text-amber-400 truncate block select-text"
              title={str}
            >
              {str}
            </span>
          );
        },
      });
    }

    // Sort Key column — pinned left, resizable, auto-sized
    if (skName) {
      cols.push({
        field: skName,
        headerName: `${skName} (SK)`,
        pinned: "left",
        minWidth: 160,
        resizable: true,
        headerComponent: () => (
          <div className="flex items-center gap-1 font-bold text-blue-400">
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>{skName} (SK)</span>
          </div>
        ),
        cellRenderer: (params: any) => {
          const str = formatCellValue(params.value);
          return (
            <span
              className="font-mono font-medium text-blue-400 truncate block select-text"
              title={str}
            >
              {str}
            </span>
          );
        },
      });
    }

    // Other non-key attributes — resizable, auto-sized to content
    nonKeyCols.forEach((col) => {
      cols.push({
        field: col,
        headerName: col,
        minWidth: 120,
        resizable: true,
        cellRenderer: (params: any) => {
          const val = params.value;

          if (val === undefined || val === null) {
            return <span className="text-slate-500 italic text-[11px]">null</span>;
          }

          if (typeof val === "boolean") {
            return (
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                  val
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-rose-500/20 text-rose-300"
                }`}
              >
                {val ? "TRUE" : "FALSE"}
              </span>
            );
          }

          const str = formatCellValue(val);
          return (
            <span
              className="block truncate select-text text-slate-200 text-[12px]"
              title={str}
            >
              {str}
            </span>
          );
        },
      });
    });

    // Row data — flatten DynamoDB typed values to plain JS
    const rows = items.map((rawItem) => {
      const plain = dynamoItemToPlain(rawItem);
      return {
        ...plain,
        __rawItem: rawItem,
      };
    });

    return { rowData: rows, colDefs: cols };
  }, [tabData?.items, pkName, skName]);

  // Re-auto-size when items change and grid is already ready
  useEffect(() => {
    if (gridApi && rowData.length > 0) {
      autoSize(gridApi);
    }
  }, [rowData, gridApi, autoSize]);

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

  const isExecuting = tabData?.isExecuting ?? false;
  const selectedItems = tabData?.selectedItems ?? [];


  return (
    <div
      className={`flex-1 w-full h-full ${themeClass} select-text relative`}
      onContextMenu={(e) => e.preventDefault()}
    >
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
            wrapText: false,
            autoHeight: false,
            maxWidth: typeof window !== "undefined" ? Math.max(500, Math.floor(window.innerWidth * 0.75)) : 750,
            cellStyle: {
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              display: "flex",
              alignItems: "center",
            },
          }}
          // Pinned selection column at the very left (position 0, before PK/SK)
          selectionColumnDef={{
            pinned: "left",
            width: 44,
            minWidth: 44,
            maxWidth: 44,
            resizable: false,
            suppressMovable: true,
          }}
          // Cell range selection (AG Grid Community v33+)
          cellSelection={true}
          // Row selection for multi-row toolbar actions
          rowSelection={{
            mode: "multiRow",
            checkboxes: true,
            headerCheckbox: true,
            enableClickSelection: true,
          }}
          preventDefaultOnContextMenu={true}
          enableCellTextSelection={true}
          ensureDomOrder={true}
          onSelectionChanged={handleSelectionChanged}
          onCellContextMenu={handleCellContextMenu}
          onGridReady={onGridReady}
          onFirstDataRendered={onFirstDataRendered}
          animateRows={false}
          suppressRowClickSelection={false}
        />
      )}

      {/* Right Click Context Menu */}
      {contextMenu && (
        <div
          style={{
            top: `${Math.min(contextMenu.y, window.innerHeight - 340)}px`,
            left: `${Math.min(contextMenu.x, window.innerWidth - 280)}px`,
          }}
          className="fixed z-50 bg-slate-900 border border-slate-800 rounded-lg shadow-2xl py-1 text-xs text-slate-200 min-w-[240px] max-w-[360px] select-none"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Quick Filter Section */}
          <div className="px-3 py-1.5 text-[10px] text-slate-400 border-b border-slate-800 font-bold uppercase tracking-wider flex items-center gap-1.5">
            <Filter className="w-3 h-3 text-amber-400" />
            <span>Add to Query Filter</span>
          </div>

          {contextMenu.colId === pkName && (
            <button
              onClick={() => addToFilter(contextMenu.colId, contextMenu.cellValue, "equals")}
              className="w-full px-3 py-1.5 text-left hover:bg-amber-500/10 hover:text-amber-300 flex items-center gap-2 transition text-amber-400 font-medium"
            >
              <Key className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                Filter PK: <code className="font-mono text-amber-300">{pkName} = '{formatCellValue(contextMenu.cellValue)}'</code>
              </span>
            </button>
          )}

          {contextMenu.colId === skName && (
            <>
              <button
                onClick={() => addToFilter(contextMenu.colId, contextMenu.cellValue, "equals")}
                className="w-full px-3 py-1.5 text-left hover:bg-blue-500/10 hover:text-blue-300 flex items-center gap-2 transition text-blue-400 font-medium"
              >
                <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  Filter SK (=): <code className="font-mono text-blue-300">{skName} = '{formatCellValue(contextMenu.cellValue)}'</code>
                </span>
              </button>
              {typeof contextMenu.cellValue === "string" && (
                <button
                  onClick={() => addToFilter(contextMenu.colId, contextMenu.cellValue, "begins_with")}
                  className="w-full px-3 py-1.5 text-left hover:bg-blue-500/10 hover:text-blue-300 flex items-center gap-2 transition text-blue-400 font-medium"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    SK Prefix: <code className="font-mono text-blue-300">begins_with({skName}, '{formatCellValue(contextMenu.cellValue)}')</code>
                  </span>
                </button>
              )}
            </>
          )}

          {contextMenu.colId !== pkName && contextMenu.colId !== skName && contextMenu.colId && (
            <button
              onClick={() => addToFilter(contextMenu.colId, contextMenu.cellValue, "equals")}
              className="w-full px-3 py-1.5 text-left hover:bg-slate-800 hover:text-amber-200 flex items-center gap-2 transition text-slate-200"
            >
              <Filter className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="truncate">
                Filter: <code className="font-mono text-sky-300">{contextMenu.colId} = {typeof contextMenu.cellValue === "string" ? `'${formatCellValue(contextMenu.cellValue)}'` : formatCellValue(contextMenu.cellValue)}</code>
              </span>
            </button>
          )}

          <div className="my-1 border-t border-slate-800" />

          <div className="px-3 py-1.5 text-[10px] text-slate-500 border-b border-slate-800 font-bold uppercase tracking-wider">
            Copy Options
          </div>

          <button
            onClick={() => {
              const val = contextMenu.cellValue;
              const text = formatCellValue(val);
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
                    allKeys
                      .map((k) =>
                        p[k] !== undefined
                          ? typeof p[k] === "object"
                            ? JSON.stringify(p[k])
                            : String(p[k])
                          : ""
                      )
                      .join("\t")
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
