import React, { useState } from "react";
import Editor from "@monaco-editor/react";
import { Code, Check, Copy, Sparkles } from "lucide-react";

interface JsonCodeEditorProps {
  value: string;
  onChange: (val: string) => void;
  readOnly?: boolean;
  height?: string | number;
}

export const JsonCodeEditor: React.FC<JsonCodeEditorProps> = ({
  value,
  onChange,
  readOnly = false,
  height = "100%",
}) => {
  const [copied, setCopied] = useState(false);

  const handleFormat = () => {
    try {
      const parsed = JSON.parse(value);
      onChange(JSON.stringify(parsed, null, 2));
    } catch (_) {}
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="w-full h-full flex flex-col rounded border border-slate-800 bg-slate-950 overflow-hidden text-xs">
      {/* Editor top mini bar */}
      <div className="px-3 py-1 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
        <div className="flex items-center gap-1.5 font-mono">
          <Code className="w-3.5 h-3.5 text-amber-500" />
          <span>JSON</span>
        </div>
        <div className="flex items-center gap-2">
          {!readOnly && (
            <button
              onClick={handleFormat}
              className="flex items-center gap-1 px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded transition"
              title="Format JSON"
            >
              <Sparkles className="w-3 h-3 text-amber-400" />
              <span>Format</span>
            </button>
          )}
          <button
            onClick={handleCopy}
            className="flex items-center gap-1 px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded transition"
            title="Copy to clipboard"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>
      </div>

      {/* Editor Canvas */}
      <div className="flex-1 min-h-0 relative">
        <Editor
          height={height}
          defaultLanguage="json"
          language="json"
          theme="vs-dark"
          value={value}
          onChange={(val) => onChange(val || "{}")}
          options={{
            minimap: { enabled: false },
            fontSize: 12,
            scrollBeyondLastLine: false,
            wordWrap: "on",
            automaticLayout: true,
            readOnly,
            tabSize: 2,
          }}
          loading={
            <div className="h-full flex items-center justify-center text-slate-500 font-mono">
              Loading editor...
            </div>
          }
        />
      </div>
    </div>
  );
};
