import React from "react";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import { useTableDataStore } from "../../store/useTableDataStore";
import { useActiveTabData } from "../../store/useActiveTabData";
import { useTableMetadataStore } from "../../store/useTableMetadataStore";
import { X, Sparkles, ArrowRight } from "lucide-react";

export const QueryCookbookModal: React.FC = () => {
  const { activeDialog, closeDialog } = useWorkspaceStore();
  const { setExpression } = useTableDataStore();
  const tabData = useActiveTabData();
  const { tableMetadataMap } = useTableMetadataStore();

  if (activeDialog !== "cookbook") return null;

  const currentTable = tabData?.tableName ?? null;
  const connectionId = tabData?.connectionId ?? "";
  const colonIdx = connectionId.indexOf(":");
  const profile = colonIdx !== -1 ? connectionId.slice(0, colonIdx) : connectionId;
  const region = colonIdx !== -1 ? connectionId.slice(colonIdx + 1) : "us-east-1";
  const cacheKey = currentTable ? `${profile}:${region}:${currentTable}` : null;
  const metadata = cacheKey ? tableMetadataMap[cacheKey] : null;

  const pk = metadata?.partition_key || "id";
  const sk = metadata?.sort_key || "created_at";
  const gsi = metadata?.global_secondary_indexes?.[0];

  const recipes = [
    {
      title: "Query by Partition Key (Get all items in partition)",
      description: "Fast, efficient query returning all matching items for a partition key.",
      expression: `${pk} = 'sample-partition-value'`,
      operation: "Query",
    },
    ...(metadata?.sort_key
      ? [
          {
            title: "Query by Partition Key and Sort Key Prefix (begins_with)",
            description: "Matches items within a partition having a sort key starting with a prefix.",
            expression: `${pk} = 'sample-value' AND begins_with(${sk}, 'PREFIX#')`,
            operation: "Query",
          },
          {
            title: "Query Range with BETWEEN operator",
            description: "Retrieves items between two sort key bounds.",
            expression: `${pk} = 'sample-value' AND ${sk} BETWEEN 1000 AND 2000`,
            operation: "Query",
          },
          {
            title: "Query Range with Comparison Operator (> / >=)",
            description: "Retrieves items with sort key greater than or equal to a timestamp or ID.",
            expression: `${pk} = 'sample-value' AND ${sk} >= 1700000000`,
            operation: "Query",
          },
        ]
      : []),
    ...(gsi
      ? [
          {
            title: `Query Global Secondary Index (${gsi.index_name})`,
            description: `Uses GSI partition key '${gsi.partition_key}' to query secondary index.`,
            expression: `${gsi.partition_key} = 'gsi-sample-value'`,
            operation: "Query (GSI)",
          },
        ]
      : []),
    {
      title: "Filter Expression with attribute_exists()",
      description: "Filters records having a specific optional attribute present.",
      expression: "attribute_exists(email) AND status = 'ACTIVE'",
      operation: "Scan (Filtered)",
    },
    {
      title: "Filter Expression with contains()",
      description: "Finds string substrings or items inside lists/sets.",
      expression: "contains(tags, 'vip') AND amount > 50",
      operation: "Scan (Filtered)",
    },
  ];

  const handleApply = (expr: string) => {
    setExpression(expr);
    closeDialog();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-lg shadow-2xl w-full max-w-2xl flex flex-col max-h-[580px] text-xs">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <div>
              <h2 className="font-bold text-slate-100 text-sm">Query Cookbook</h2>
              <div className="text-slate-400 text-[11px]">
                {currentTable ? `Recipes customized for table '${currentTable}'` : "Standard DynamoDB query patterns"}
              </div>
            </div>
          </div>
          <button
            onClick={closeDialog}
            className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Recipe list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 custom-scrollbar">
          {recipes.map((recipe, idx) => (
            <div
              key={idx}
              className="bg-slate-950/80 border border-slate-800 rounded-lg p-3 hover:border-slate-700 transition space-y-2"
            >
              <div className="flex items-center justify-between">
                <div className="font-bold text-slate-200">{recipe.title}</div>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-amber-300">
                  {recipe.operation}
                </span>
              </div>
              <div className="text-slate-400 text-[11px]">{recipe.description}</div>
              <div className="flex items-center justify-between gap-3 bg-slate-900 p-2 rounded border border-slate-800/80">
                <code className="font-mono text-amber-300 text-[11px] truncate flex-1">
                  {recipe.expression}
                </code>
                <button
                  onClick={() => handleApply(recipe.expression)}
                  className="flex items-center gap-1 px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded transition text-xs shrink-0"
                >
                  <span>Use Query</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
