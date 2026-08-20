import React, { useState, useEffect } from "react";
import { useTableDataStore } from "../../store/useTableDataStore";
import { useConnectionStore } from "../../store/useConnectionStore";
import { dynamoItemToPlain, plainItemToDynamoItem } from "../../utils/dynamodb";
import { putItem } from "../../services/tauri/mutations";
import { JsonCodeEditor } from "../common/JsonCodeEditor";
import { ErrorBoundary } from "../common/ErrorBoundary";
import { Save, AlertCircle, CheckCircle2 } from "lucide-react";

export const JsonEditor: React.FC = () => {
  const { items, currentTable, refresh } = useTableDataStore();
  const { selectedProfile, selectedRegion } = useConnectionStore();

  const [jsonText, setJsonText] = useState("[]");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    try {
      const plainItems = items.map((item) => dynamoItemToPlain(item));
      setJsonText(JSON.stringify(plainItems, null, 2));
    } catch (_) {
      setJsonText("[]");
    }
  }, [items]);

  const handleSave = async () => {
    if (!currentTable) return;

    setIsSaving(true);
    setError(null);
    setSuccess(false);

    try {
      const parsed = JSON.parse(jsonText);
      if (!Array.isArray(parsed)) {
        throw new Error("Top-level JSON in bulk view must be an array of items [ { ... } ]");
      }

      for (const itemObj of parsed) {
        const dynamoItem = plainItemToDynamoItem(itemObj);
        await putItem(selectedProfile, selectedRegion, currentTable, dynamoItem);
      }

      setSuccess(true);
      await refresh();
      setTimeout(() => setSuccess(false), 2500);
    } catch (err: any) {
      setError(err.message || "Failed to parse/save items");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 p-4 space-y-3">
      {/* Top Banner */}
      <div className="flex items-center justify-between">
        <div className="text-xs text-slate-400">
          Showing <strong className="text-amber-400">{items.length}</strong> items in raw JSON format.
        </div>

        <button
          onClick={handleSave}
          disabled={isSaving}
          className="flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded font-bold transition text-xs shadow"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{isSaving ? "Saving..." : "Save Changes"}</span>
        </button>
      </div>

      {error && (
        <div className="p-2.5 bg-rose-950/40 border border-rose-800/60 rounded text-rose-300 flex items-center gap-2 text-xs">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-2.5 bg-emerald-950/40 border border-emerald-800/60 rounded text-emerald-300 flex items-center gap-2 text-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Changes successfully saved to DynamoDB table!</span>
        </div>
      )}

      {/* Editor Box */}
      <div className="flex-1 min-h-0">
        <ErrorBoundary fallbackTitle="Could not render JSON editor">
          <JsonCodeEditor
            value={jsonText}
            onChange={(val) => setJsonText(val)}
            height="100%"
          />
        </ErrorBoundary>
      </div>
    </div>
  );
};
