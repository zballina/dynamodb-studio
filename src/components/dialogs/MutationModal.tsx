import React, { useState, useEffect } from "react";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import { useTableDataStore } from "../../store/useTableDataStore";
import { useActiveTabData } from "../../store/useActiveTabData";
import { useTableMetadataStore } from "../../store/useTableMetadataStore";
import { useSettingsStore } from "../../store/useSettingsStore";
import { putItem } from "../../services/tauri/mutations";
import {
  dynamoItemToPlain,
  plainItemToDynamoItem,
  dynamoItemToAwsJson,
  awsJsonToDynamoItem,
} from "../../utils/dynamodb";
import { DynamoItem } from "../../types/dynamodb";
import { JsonCodeEditor } from "../common/JsonCodeEditor";
import { ErrorBoundary } from "../common/ErrorBoundary";
import { X, Save, AlertCircle, Plus, Trash2, Key, ArrowUpDown, Code, FormInput, Braces } from "lucide-react";
import { ItemEditorMode } from "../../types/settings";

interface AttributeRow {
  key: string;
  type: "S" | "N" | "BOOL" | "NULL" | "JSON";
  value: any;
}

export const MutationModal: React.FC = () => {
  const { activeDialog, dialogData, closeDialog } = useWorkspaceStore();
  const tabData = useActiveTabData();
  const { refresh } = useTableDataStore();
  const { tableMetadataMap, tables } = useTableMetadataStore();
  const { settings } = useSettingsStore();

  // Derive profile/region from the active tab's pinned connectionId
  const connectionId = tabData?.connectionId ?? "";
  const colonIdx = connectionId.indexOf(":");
  const selectedProfile = colonIdx !== -1 ? connectionId.slice(0, colonIdx) : connectionId;
  const selectedRegion = colonIdx !== -1 ? connectionId.slice(colonIdx + 1) : "us-east-1";

  const [activeTab, setActiveTab] = useState<ItemEditorMode>(settings.defaultItemEditorMode || "json");
  const [standardJsonText, setStandardJsonText] = useState("{}");
  const [dynamoJsonText, setDynamoJsonText] = useState("{}");
  const [visualRows, setVisualRows] = useState<AttributeRow[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mode = dialogData?.mode || "create";
  const tableName = dialogData?.tableName;

  const cacheKey = `${selectedProfile}:${selectedRegion}:${tableName}`;
  const metadata = tableName ? tableMetadataMap[cacheKey] : null;
  const tableSummary = tables.find((t) => t.name === tableName);

  const pkName = metadata?.partition_key || tableSummary?.partition_key || "id";
  const skName = metadata?.sort_key || tableSummary?.sort_key;

  // Convert visual rows to plain object
  const rowsToPlainObject = (rows: AttributeRow[]): Record<string, any> => {
    const obj: Record<string, any> = {};
    rows.forEach((r) => {
      if (!r.key.trim()) return;
      if (r.type === "N") {
        obj[r.key.trim()] = Number(r.value) || 0;
      } else if (r.type === "BOOL") {
        obj[r.key.trim()] = Boolean(r.value);
      } else if (r.type === "NULL") {
        obj[r.key.trim()] = null;
      } else if (r.type === "JSON") {
        try {
          obj[r.key.trim()] = JSON.parse(r.value);
        } catch (_) {
          obj[r.key.trim()] = r.value;
        }
      } else {
        obj[r.key.trim()] = String(r.value ?? "");
      }
    });
    return obj;
  };

  // Convert plain object to visual rows
  const plainObjectToRows = (obj: Record<string, any>): AttributeRow[] => {
    const rows: AttributeRow[] = [];
    const keys = Object.keys(obj);

    // Put PK and SK first if present
    if (pkName && keys.includes(pkName)) {
      const val = obj[pkName];
      rows.push({
        key: pkName,
        type: typeof val === "number" ? "N" : "S",
        value: val,
      });
    } else if (pkName && mode === "create") {
      rows.push({ key: pkName, type: "S", value: "" });
    }

    if (skName && keys.includes(skName)) {
      const val = obj[skName];
      rows.push({
        key: skName,
        type: typeof val === "number" ? "N" : "S",
        value: val,
      });
    } else if (skName && mode === "create") {
      rows.push({ key: skName, type: "S", value: "" });
    }

    // Other attributes
    keys.forEach((k) => {
      if (k === pkName || k === skName) return;
      const val = obj[k];
      let type: AttributeRow["type"] = "S";
      let formattedVal = val;

      if (val === null) {
        type = "NULL";
      } else if (typeof val === "boolean") {
        type = "BOOL";
      } else if (typeof val === "number") {
        type = "N";
      } else if (typeof val === "object") {
        type = "JSON";
        formattedVal = JSON.stringify(val);
      }

      rows.push({ key: k, type, value: formattedVal });
    });

    return rows;
  };

  useEffect(() => {
    if (activeDialog === "mutation") {
      try {
        const rawDynamo: DynamoItem = dialogData?.item || {};
        const plain = dialogData?.item ? dynamoItemToPlain(dialogData.item) : {};

        if (mode === "create" && Object.keys(plain).length === 0) {
          const defaultObj: Record<string, any> = { [pkName]: "" };
          if (skName) defaultObj[skName] = "";
          const defaultRaw = plainItemToDynamoItem(defaultObj);
          setStandardJsonText(JSON.stringify(defaultObj, null, 2));
          setDynamoJsonText(JSON.stringify(dynamoItemToAwsJson(defaultRaw), null, 2));
          setVisualRows(plainObjectToRows(defaultObj));
        } else {
          setStandardJsonText(JSON.stringify(plain, null, 2));
          setDynamoJsonText(JSON.stringify(dynamoItemToAwsJson(rawDynamo), null, 2));
          setVisualRows(plainObjectToRows(plain));
        }
      } catch (err: any) {
        setStandardJsonText("{}");
        setDynamoJsonText("{}");
        setVisualRows([]);
      }
      setError(null);
      setIsSaving(false);
      setActiveTab(settings.defaultItemEditorMode || "json");
    }
  }, [activeDialog, dialogData]);

  if (activeDialog !== "mutation") return null;

  // Handle switching tabs with seamless synchronization
  const handleTabChange = (targetTab: ItemEditorMode) => {
    if (targetTab === activeTab) return;

    try {
      let currentPlain: Record<string, any> = {};

      if (activeTab === "visual") {
        currentPlain = rowsToPlainObject(visualRows);
      } else if (activeTab === "json") {
        currentPlain = JSON.parse(standardJsonText);
      } else if (activeTab === "dynamodb-json") {
        const parsedAwsJson = JSON.parse(dynamoJsonText);
        const dynamoItem = awsJsonToDynamoItem(parsedAwsJson);
        currentPlain = dynamoItemToPlain(dynamoItem);
      }

      // Sync target representations
      setStandardJsonText(JSON.stringify(currentPlain, null, 2));
      const dynamoItem = plainItemToDynamoItem(currentPlain);
      setDynamoJsonText(JSON.stringify(dynamoItemToAwsJson(dynamoItem), null, 2));
      setVisualRows(plainObjectToRows(currentPlain));
    } catch (_) {}

    setActiveTab(targetTab);
  };

  const handleAddAttribute = () => {
    setVisualRows([...visualRows, { key: "", type: "S", value: "" }]);
  };

  const handleRemoveAttribute = (index: number) => {
    const updated = [...visualRows];
    updated.splice(index, 1);
    setVisualRows(updated);
  };

  const handleRowChange = (index: number, partial: Partial<AttributeRow>) => {
    const updated = [...visualRows];
    updated[index] = { ...updated[index], ...partial };
    setVisualRows(updated);
  };

  const handleSave = async () => {
    setIsSaving(true);
    setError(null);
    try {
      let dynamoItem: DynamoItem;

      if (activeTab === "visual") {
        const plainObj = rowsToPlainObject(visualRows);
        dynamoItem = plainItemToDynamoItem(plainObj);
      } else if (activeTab === "json") {
        const parsedObj = JSON.parse(standardJsonText);
        if (typeof parsedObj !== "object" || parsedObj === null || Array.isArray(parsedObj)) {
          throw new Error("JSON root must be an Object.");
        }
        dynamoItem = plainItemToDynamoItem(parsedObj);
      } else {
        // Standard AWS DynamoDB JSON
        const parsedRaw = JSON.parse(dynamoJsonText);
        if (typeof parsedRaw !== "object" || parsedRaw === null || Array.isArray(parsedRaw)) {
          throw new Error("DynamoDB JSON root must be an Object.");
        }
        dynamoItem = awsJsonToDynamoItem(parsedRaw);
      }

      await putItem(selectedProfile, selectedRegion, tableName, dynamoItem);
      await refresh();
      closeDialog();
    } catch (err: any) {
      setError(err.message || "Failed to save item");
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-lg shadow-2xl w-full max-w-2xl flex flex-col h-[600px] text-xs">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="font-bold text-slate-100 text-sm">
                {mode === "create" ? "Create New Item" : "Edit Item"}
              </h2>
              <div className="text-slate-400 text-[11px]">Table: <strong className="text-slate-200">{tableName}</strong></div>
            </div>

            {/* Visual / Standard JSON / DynamoDB JSON Switcher */}
            <div className="flex items-center bg-slate-950 border border-slate-800 rounded p-0.5 text-xs ml-4">
              <button
                type="button"
                onClick={() => handleTabChange("visual")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded transition ${
                  activeTab === "visual"
                    ? "bg-amber-500 text-slate-950 font-bold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <FormInput className="w-3.5 h-3.5" />
                <span>Form</span>
              </button>

              <button
                type="button"
                onClick={() => handleTabChange("json")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded transition ${
                  activeTab === "json"
                    ? "bg-amber-500 text-slate-950 font-bold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Code className="w-3.5 h-3.5" />
                <span>JSON</span>
              </button>

              <button
                type="button"
                onClick={() => handleTabChange("dynamodb-json")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded transition ${
                  activeTab === "dynamodb-json"
                    ? "bg-amber-500 text-slate-950 font-bold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Braces className="w-3.5 h-3.5" />
                <span>DynamoDB-JSON</span>
              </button>
            </div>
          </div>

          <button
            onClick={closeDialog}
            className="text-slate-400 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Error Banner */}
        {error && (
          <div className="p-3 bg-rose-950/40 border-b border-rose-800/60 text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col p-4">
          {/* TAB 1: FORM / VISUAL MODE */}
          {activeTab === "visual" && (
            <div className="flex-1 overflow-y-auto space-y-3 custom-scrollbar pr-1">
              <div className="flex items-center justify-between text-slate-400 pb-1 border-b border-slate-800">
                <span className="font-semibold">Attributes ({visualRows.length})</span>
                <button
                  type="button"
                  onClick={handleAddAttribute}
                  className="flex items-center gap-1 px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-amber-400 rounded border border-slate-700 transition"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Attribute</span>
                </button>
              </div>

              {visualRows.map((row, idx) => {
                const isPk = row.key === pkName;
                const isSk = row.key === skName;

                return (
                  <div
                    key={idx}
                    className={`flex items-center gap-2 p-2 rounded border transition ${
                      isPk
                        ? "bg-amber-950/10 border-amber-800/40"
                        : isSk
                        ? "bg-blue-950/10 border-blue-800/40"
                        : "bg-slate-950/60 border-slate-800"
                    }`}
                  >
                    {/* Key Name */}
                    <div className="flex-1 min-w-[140px] relative">
                      <input
                        type="text"
                        placeholder="Attribute name"
                        value={row.key}
                        disabled={isPk || isSk}
                        onChange={(e) => handleRowChange(idx, { key: e.target.value })}
                        className={`w-full bg-slate-900 border rounded px-2.5 py-1.5 text-xs font-mono outline-none ${
                          isPk
                            ? "border-amber-800/60 text-amber-300 font-bold"
                            : isSk
                            ? "border-blue-800/60 text-blue-300 font-bold"
                            : "border-slate-800 text-slate-200 focus:border-amber-500"
                        }`}
                      />
                      {isPk && (
                        <span className="absolute right-2 top-2 flex items-center gap-0.5 text-[10px] text-amber-500 font-bold">
                          <Key className="w-3 h-3" />
                          PK
                        </span>
                      )}
                      {isSk && (
                        <span className="absolute right-2 top-2 flex items-center gap-0.5 text-[10px] text-blue-400 font-bold">
                          <ArrowUpDown className="w-3 h-3" />
                          SK
                        </span>
                      )}
                    </div>

                    {/* Data Type */}
                    <select
                      value={row.type}
                      onChange={(e) => handleRowChange(idx, { type: e.target.value as any })}
                      className="bg-slate-900 border border-slate-800 rounded px-2 py-1.5 text-slate-300 outline-none text-xs font-mono w-24 shrink-0"
                    >
                      <option value="S">String (S)</option>
                      <option value="N">Number (N)</option>
                      <option value="BOOL">Boolean</option>
                      <option value="NULL">Null</option>
                      <option value="JSON">Map/List (JSON)</option>
                    </select>

                    {/* Value Field */}
                    <div className="flex-[2] min-w-[180px]">
                      {row.type === "BOOL" ? (
                        <select
                          value={row.value ? "true" : "false"}
                          onChange={(e) => handleRowChange(idx, { value: e.target.value === "true" })}
                          className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 outline-none"
                        >
                          <option value="true">true</option>
                          <option value="false">false</option>
                        </select>
                      ) : row.type === "NULL" ? (
                        <input
                          type="text"
                          disabled
                          value="null"
                          className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-slate-500 italic"
                        />
                      ) : (
                        <input
                          type={row.type === "N" ? "number" : "text"}
                          placeholder={row.type === "JSON" ? '{"subKey": "val"}' : "Value"}
                          value={row.value ?? ""}
                          onChange={(e) => handleRowChange(idx, { value: e.target.value })}
                          className="w-full bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 font-mono outline-none focus:border-amber-500"
                        />
                      )}
                    </div>

                    {/* Delete row action */}
                    {!isPk && !isSk && (
                      <button
                        type="button"
                        onClick={() => handleRemoveAttribute(idx)}
                        className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-slate-800 rounded transition"
                        title="Remove attribute"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 2: STANDARD JSON MODE */}
          {activeTab === "json" && (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="text-[11px] text-slate-400 mb-1.5 flex items-center justify-between">
                <span>Standard plain JSON object. Type descriptors will be inferred automatically.</span>
                <span className="font-mono text-slate-500">JSON mode</span>
              </div>
              <div className="flex-1 min-h-0 border border-slate-800 rounded overflow-hidden">
                <ErrorBoundary fallbackTitle="Could not load JSON Editor">
                  <JsonCodeEditor
                    value={standardJsonText}
                    onChange={(val) => setStandardJsonText(val)}
                    height="100%"
                  />
                </ErrorBoundary>
              </div>
            </div>
          )}

          {/* TAB 3: DYNAMODB-JSON MODE */}
          {activeTab === "dynamodb-json" && (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="text-[11px] text-slate-400 mb-1.5 flex items-center justify-between">
                <span>Standard AWS DynamoDB typed format with {"{ S: ..., N: ..., BOOL: ... }"} descriptors.</span>
                <span className="font-mono text-amber-500">AWS DynamoDB-JSON mode</span>
              </div>
              <div className="flex-1 min-h-0 border border-slate-800 rounded overflow-hidden">
                <ErrorBoundary fallbackTitle="Could not load DynamoDB JSON Editor">
                  <JsonCodeEditor
                    value={dynamoJsonText}
                    onChange={(val) => setDynamoJsonText(val)}
                    height="100%"
                  />
                </ErrorBoundary>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-slate-800 bg-slate-950/60 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={closeDialog}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded font-medium transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded shadow transition disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSaving ? "Saving..." : mode === "create" ? "Create Item" : "Save Changes"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
