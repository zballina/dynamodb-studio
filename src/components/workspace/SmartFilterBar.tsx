import React, { useState, useMemo, useRef, useEffect } from "react";
import { useTableDataStore } from "../../store/useTableDataStore";
import { useActiveTabData } from "../../store/useActiveTabData";
import { useTableMetadataStore } from "../../store/useTableMetadataStore";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import {
  Search,
  Play,
  Layers,
  AlertTriangle,
  Sparkles,
  Key,
  FunctionSquare,
  Table2,
  Code,
} from "lucide-react";

export const SmartFilterBar: React.FC = () => {
  const tabData = useActiveTabData();
  const { setExpression, setSelectedIndex, executeFirstPage } = useTableDataStore();
  const { tableMetadataMap, tables } = useTableMetadataStore();
  const { activeTabId, tabs, setDataView } = useWorkspaceStore();

  const [showPlanDetails, setShowPlanDetails] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);

  const activeTab = tabs.find((t) => t.id === activeTabId);

  // Build cache key from the tab's pinned connectionId
  const cacheKey = tabData
    ? `${tabData.connectionId.split(":")[0]}:${tabData.connectionId.slice(tabData.connectionId.indexOf(":") + 1)}:${tabData.tableName}`
    : null;
  const metadata = cacheKey ? tableMetadataMap[cacheKey] : null;
  const tableSummary = tabData ? tables.find((t) => t.name === tabData.tableName) : null;

  const pkName = metadata?.partition_key || tableSummary?.partition_key;
  const skName = metadata?.sort_key || tableSummary?.sort_key;

  // Extract all attribute names present in metadata & currently loaded items
  const attributeNames = useMemo(() => {
    const set = new Set<string>();
    if (pkName) set.add(pkName);
    if (skName) set.add(skName);
    metadata?.global_secondary_indexes.forEach((g) => {
      set.add(g.partition_key);
      if (g.sort_key) set.add(g.sort_key);
    });
    tabData?.items.forEach((item) => {
      Object.keys(item).forEach((k) => set.add(k));
    });
    return Array.from(set);
  }, [pkName, skName, metadata, tabData?.items]);

  // Dynamic filter suggestions
  const suggestions = useMemo(() => {
    const list: { label: string; insertText: string; type: "attribute" | "function" | "keyword"; desc: string }[] = [];

    attributeNames.forEach((attr) => {
      const isPk = attr === pkName;
      const isSk = attr === skName;
      list.push({
        label: attr,
        insertText: attr,
        type: "attribute",
        desc: isPk ? "Partition Key" : isSk ? "Sort Key" : "Attribute",
      });
    });

    list.push(
      { label: "begins_with(attr, 'prefix')", insertText: "begins_with(", type: "function", desc: "Sort key or string prefix condition" },
      { label: "contains(attr, 'value')", insertText: "contains(", type: "function", desc: "Checks substring or set element" },
      { label: "attribute_exists(attr)", insertText: "attribute_exists(", type: "function", desc: "Checks if attribute exists" },
      { label: "attribute_not_exists(attr)", insertText: "attribute_not_exists(", type: "function", desc: "Checks if attribute is missing" },
      { label: "BETWEEN low AND high", insertText: "BETWEEN ", type: "keyword", desc: "Range condition for sort key or number" }
    );

    return list;
  }, [attributeNames, pkName, skName]);

  // Close suggestions when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        suggestionsRef.current &&
        !suggestionsRef.current.contains(e.target as Node) &&
        inputRef.current &&
        !inputRef.current.contains(e.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  if (!tabData || !activeTab) return null;

  const { expression, selectedIndex, plan, isExecuting } = tabData;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      setShowSuggestions(false);
      executeFirstPage();
    } else if (e.key === "Escape") {
      setShowSuggestions(false);
    }
  };

  const handleSelectSuggestion = (insertText: string) => {
    const updated = expression.trim() ? `${expression.trim()} ${insertText}` : insertText;
    setExpression(updated);
    setShowSuggestions(false);
    requestAnimationFrame(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        const len = inputRef.current.value.length;
        inputRef.current.setSelectionRange(len, len);
      }
    });
  };

  return (
    <div className="bg-slate-900/90 border-b border-slate-800 p-2.5 space-y-2 text-xs select-none relative">
      <div className="flex items-center gap-2">

        {/* Data sub-view switcher: Table | JSON */}
        <div className="flex items-center gap-0.5 bg-slate-950 border border-slate-800 rounded p-0.5 shrink-0">
          <button
            onClick={() => setDataView(activeTab.id, "table")}
            className={`flex items-center gap-1 px-2 py-0.5 rounded transition text-[11px] ${
              activeTab.dataView === "table"
                ? "bg-amber-500/20 text-amber-300 font-medium"
                : "text-slate-400 hover:text-slate-200"
            }`}
            title="Table grid view"
          >
            <Table2 className="w-3 h-3" />
            <span>Table</span>
          </button>
          <button
            onClick={() => setDataView(activeTab.id, "json")}
            className={`flex items-center gap-1 px-2 py-0.5 rounded transition text-[11px] ${
              activeTab.dataView === "json"
                ? "bg-amber-500/20 text-amber-300 font-medium"
                : "text-slate-400 hover:text-slate-200"
            }`}
            title="Raw JSON view"
          >
            <Code className="w-3 h-3" />
            <span>JSON</span>
          </button>
        </div>

        {/* Index Selector */}
        <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-300">
          <Layers className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <select
            value={selectedIndex || ""}
            onChange={(e) => setSelectedIndex(e.target.value || null)}
            className="bg-transparent text-slate-200 outline-none cursor-pointer text-xs"
          >
            <option value="" className="bg-slate-900 text-slate-200">
              Base Table ({pkName || "PK"} {skName ? `+ ${skName}` : ""})
            </option>
            {metadata?.global_secondary_indexes.map((gsi) => (
              <option key={gsi.index_name} value={gsi.index_name} className="bg-slate-900 text-slate-200">
                GSI: {gsi.index_name} ({gsi.partition_key})
              </option>
            ))}
            {metadata?.local_secondary_indexes.map((lsi) => (
              <option key={lsi.index_name} value={lsi.index_name} className="bg-slate-900 text-slate-200">
                LSI: {lsi.index_name} ({lsi.sort_key})
              </option>
            ))}
          </select>
        </div>

        {/* Smart Expression Input with Autocomplete */}
        <div className="flex-1 relative">
          <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded px-3 py-1.5 focus-within:border-amber-500/70 focus-within:ring-1 focus-within:ring-amber-500/30 transition">
            <Search className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              placeholder={`e.g. ${pkName || "id"} = 'sample-123' AND begins_with(${skName || "created_at"}, '2026-')`}
              value={expression}
              onChange={(e) => setExpression(e.target.value)}
              onFocus={() => setShowSuggestions(true)}
              onKeyDown={handleKeyDown}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              className="bg-transparent outline-none w-full text-slate-200 font-mono text-xs placeholder:text-slate-600"
            />
            {expression && (
              <button
                type="button"
                onClick={() => setExpression("")}
                className="text-slate-500 hover:text-slate-300 px-1"
              >
                ×
              </button>
            )}
          </div>

          {/* Autocomplete Dropdown */}
          {showSuggestions && (
            <div
              ref={suggestionsRef}
              className="absolute left-0 right-0 top-full mt-1 bg-slate-900 border border-slate-700 rounded-lg shadow-2xl z-40 max-h-56 overflow-y-auto p-1 text-xs custom-scrollbar"
            >
              <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1 border-b border-slate-800 mb-1">
                <Sparkles className="w-3 h-3 text-amber-400" />
                <span>Smart Auto-completion for Table Fields & Functions</span>
              </div>
              <div className="space-y-0.5">
                {suggestions.map((item, idx) => (
                  <div
                    key={idx}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectSuggestion(item.insertText);
                    }}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded hover:bg-amber-500/10 hover:text-amber-200 cursor-pointer transition text-slate-300"
                  >
                    <div className="flex items-center gap-2 font-mono">
                      {item.type === "attribute" ? (
                        <Key className="w-3 h-3 text-amber-400 shrink-0" />
                      ) : (
                        <FunctionSquare className="w-3 h-3 text-sky-400 shrink-0" />
                      )}
                      <span className="font-semibold text-slate-100">{item.label}</span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-sans">{item.desc}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Run Button */}
        <button
          onClick={() => executeFirstPage()}
          disabled={isExecuting}
          className="flex items-center gap-1.5 px-4 py-1.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-bold rounded shadow transition disabled:opacity-50 shrink-0"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>{isExecuting ? "Executing..." : "Run"}</span>
        </button>
      </div>

      {/* Query Plan Summary Pill */}
      {plan && (
        <div className="flex items-center justify-between bg-slate-950/60 border border-slate-800/80 rounded px-2.5 py-1 text-[11px]">
          <div className="flex items-center gap-2">
            <span
              className={`px-1.5 py-0.5 rounded font-bold uppercase tracking-wider text-[10px] ${
                plan.operation_type === "GetItem"
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  : plan.operation_type === "Query"
                  ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                  : "bg-amber-500/20 text-amber-300 border border-amber-500/40"
              }`}
            >
              {plan.operation_type}
            </span>

            <span className="text-slate-300 truncate max-w-[500px]">
              {plan.reasons.length > 0 ? plan.reasons[0] : "Ready to execute"}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {plan.warnings.length > 0 && (
              <span className="flex items-center gap-1 text-amber-400 font-medium">
                <AlertTriangle className="w-3 h-3" />
                <span>Scan Notice</span>
              </span>
            )}
            <button
              onClick={() => setShowPlanDetails(!showPlanDetails)}
              className="text-slate-400 hover:text-amber-300 underline font-medium"
            >
              {showPlanDetails ? "Hide Plan Details" : "Explain Plan"}
            </button>
          </div>
        </div>
      )}

      {/* Expanded Plan Explanation */}
      {showPlanDetails && plan && (
        <div className="bg-slate-950 border border-slate-800 rounded p-3 space-y-2 text-xs animate-in fade-in duration-150">
          <div className="flex items-center justify-between border-b border-slate-800 pb-1.5 font-semibold text-slate-200">
            <span>Execution Plan Details</span>
            <span className="text-[11px] text-slate-400">Limit: {plan.limit} items</span>
          </div>

          <div className="space-y-1">
            <div className="text-slate-400 font-medium">Analysis & Decisions:</div>
            {plan.reasons.map((r, i) => (
              <div key={i} className="text-slate-300 font-mono text-[11px] pl-2">
                {r}
              </div>
            ))}
          </div>

          {plan.key_condition_expression && (
            <div className="space-y-1">
              <div className="text-slate-400 font-medium">Key Condition:</div>
              <pre className="bg-slate-900 p-1.5 rounded font-mono text-[11px] text-sky-300">
                {plan.key_condition_expression}
              </pre>
            </div>
          )}

          {plan.filter_expression && (
            <div className="space-y-1">
              <div className="text-slate-400 font-medium">Filter Expression:</div>
              <pre className="bg-slate-900 p-1.5 rounded font-mono text-[11px] text-amber-300">
                {plan.filter_expression}
              </pre>
            </div>
          )}

          {plan.warnings.length > 0 && (
            <div className="bg-amber-950/30 border border-amber-800/40 rounded p-2 text-amber-200 text-[11px] space-y-0.5">
              {plan.warnings.map((w, i) => (
                <div key={i}>⚠️ {w}</div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
