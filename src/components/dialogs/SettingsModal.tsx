import React, { useState, useEffect } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import { useSettingsStore } from "../../store/useSettingsStore";
import {
  Settings,
  X,
  ShieldAlert,
  Sun,
  Moon,
  Laptop,
  Info,
  Code,
  Heart,
  ExternalLink,
  Copy,
  Check,
  Database,
  GitBranch,
} from "lucide-react";
import { ItemEditorMode, ScanConfirmationMode } from "../../types/settings";

export const SettingsModal: React.FC = () => {
  const { activeDialog, closeDialog } = useWorkspaceStore();
  const {
    settings,
    setTheme,
    setDefaultPageSize,
    setScanConfirmationMode,
    setDefaultItemEditorMode,
    setAutoRun,
  } = useSettingsStore();

  const [copiedUrl, setCopiedUrl] = useState(false);
  const [appVersion, setAppVersion] = useState("0.1.0");

  useEffect(() => {
    getVersion().then((v) => setAppVersion(v)).catch(() => {});
  }, []);

  if (activeDialog !== "settings") return null;

  const repoUrl = "https://github.com/zballina/dynamodb-studio";

  const handleCopyRepo = async () => {
    try {
      await navigator.clipboard.writeText(repoUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch (_) {}
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-lg shadow-2xl w-full max-w-xl p-5 space-y-5 text-xs max-h-[90vh] overflow-y-auto custom-scrollbar">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-amber-500" />
            <h2 className="font-bold text-slate-100 text-sm">Preferences & Safety Policies</h2>
          </div>
          <button onClick={closeDialog} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Settings Body */}
        <div className="space-y-4 text-slate-300">
          {/* Theme Selector */}
          <div className="bg-slate-950 p-3 rounded border border-slate-800 space-y-2">
            <div className="font-semibold text-slate-200">Appearance & Theme</div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "dark", label: "Dark Mode", icon: Moon },
                { id: "light", label: "Light Mode", icon: Sun },
                { id: "system", label: "System Sync", icon: Laptop },
              ].map((th) => {
                const Icon = th.icon;
                const isSelected = settings.theme === th.id;
                return (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => setTheme(th.id as any)}
                    className={`flex items-center justify-center gap-2 p-2 rounded border transition font-medium text-xs ${
                      isSelected
                        ? "bg-amber-500/20 border-amber-500 text-amber-300 shadow-sm"
                        : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{th.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Default Item Editor View */}
          <div className="bg-slate-950 p-3 rounded border border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Code className="w-3.5 h-3.5 text-amber-400" />
                <span>Default Item Editor View:</span>
              </label>
              <select
                value={settings.defaultItemEditorMode}
                onChange={(e) => setDefaultItemEditorMode(e.target.value as ItemEditorMode)}
                className="bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-amber-400 font-bold outline-none cursor-pointer"
              >
                <option value="json">Standard JSON (Default)</option>
                <option value="dynamodb-json">DynamoDB Typed JSON</option>
                <option value="visual">Visual Key-Value Form</option>
              </select>
            </div>
            <p className="text-[11px] text-slate-400">
              Select which mode opens automatically when creating or editing an item. You can also toggle between them inside the editor modal.
            </p>
          </div>

          {/* Default Page Limit */}
          <div className="bg-slate-950 p-3 rounded border border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-slate-200">Default Page Limit:</label>
              <select
                value={settings.defaultPageSize}
                onChange={(e) => setDefaultPageSize(Number(e.target.value))}
                className="bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-amber-400 font-bold outline-none cursor-pointer"
              >
                <option value={10}>10 items</option>
                <option value={20}>20 items</option>
                <option value={50}>50 items (Default)</option>
                <option value={100}>100 items</option>
                <option value={250}>250 items</option>
                <option value={500}>500 items</option>
              </select>
            </div>
            <p className="text-[11px] text-slate-400">
              Mandatory safety limit applied per request. In DynamoDB Studio, unlimited retrieval is strictly forbidden by architecture to protect capacity units.
            </p>
          </div>

          {/* Auto-Run */}
          <div className="bg-slate-950 p-3 rounded border border-slate-800 flex items-center justify-between">
            <div className="space-y-0.5 max-w-[360px]">
              <div className="font-semibold text-slate-200">Auto-Run First Page on Table Open</div>
              <p className="text-[11px] text-slate-400">
                When opening a table, automatically executes a single request for page 1 up to the page limit.
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.autoRunOnTableOpen}
              onChange={(e) => setAutoRun(e.target.checked)}
              className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
            />
          </div>

          {/* Scan Confirmation Policy */}
          <div className="bg-slate-950 p-3 rounded border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-slate-200 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                <span>Scan Policy Mode:</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              {(["SAFE", "BALANCED", "EXPERT"] as ScanConfirmationMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setScanConfirmationMode(mode)}
                  className={`p-2 rounded border font-semibold transition ${
                    settings.scanConfirmationMode === mode
                      ? "bg-amber-500/20 border-amber-500 text-amber-300 shadow-sm"
                      : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            {/* Explanation box */}
            <div className="bg-slate-900 p-2.5 rounded border border-slate-800/80 space-y-1.5 text-[11px] text-slate-300">
              <div className="flex items-center gap-1.5 text-amber-400 font-bold">
                <Info className="w-3.5 h-3.5" />
                <span>¿Qué hace el Scan Policy Mode?</span>
              </div>
              <p className="text-slate-400 leading-relaxed">
                En DynamoDB, un <strong>Query</strong> es inmediato y de bajo costo porque busca directamente por la clave primaria (Partition Key). En cambio, un <strong>Scan</strong> examina cada elemento de la tabla consumiendo unidades de lectura (RCU).
              </p>
              <ul className="space-y-1 pl-3 list-disc text-slate-400">
                <li>
                  <strong className="text-emerald-400">SAFE (Recomendado):</strong> Ejecuta Queries automáticamente. Si la consulta es un Scan sin clave de partición, muestra una advertencia antes de ejecutarlo para evitar consumos inesperados en producción.
                </li>
                <li>
                  <strong className="text-sky-400">BALANCED:</strong> Ejecuta Queries y Scans pequeños automáticamente; advierte únicamente en tablas grandes (&gt; 10,000 elementos).
                </li>
                <li>
                  <strong className="text-amber-400">EXPERT:</strong> Ejecuta cualquier Query o Scan inmediatamente aplicando siempre el límite de página configurado y habilita la herramienta de Administrative Full Table Scan.
                </li>
              </ul>
            </div>
          </div>

          {/* About & Community Section */}
          <div className="bg-slate-950 p-4 rounded border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-slate-950 shadow">
                  <Database className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-slate-100 text-sm flex items-center gap-2">
                    <span>DynamoDB Studio</span>
                    <span className="text-[10px] font-normal px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 font-mono">
                      v{appVersion}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    High-performance native IDE for Amazon DynamoDB
                  </div>
                </div>
              </div>
              <div className="text-[10px] text-slate-500 font-mono bg-slate-900 px-2 py-1 rounded border border-slate-800">
                MIT License
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px]">
              <div className="flex items-center gap-1.5 text-slate-400">
                <span>Created with</span>
                <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500 inline" />
                <span>by</span>
                <strong className="text-slate-200">Francisco Ballina</strong>
                <span className="text-slate-500">(@zballina)</span>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-amber-400 rounded border border-slate-800 transition font-medium text-xs"
                >
                  <GitBranch className="w-3.5 h-3.5" />
                  <span>GitHub</span>
                  <ExternalLink className="w-3 h-3 text-slate-500" />
                </a>

                <button
                  type="button"
                  onClick={handleCopyRepo}
                  className="flex items-center gap-1 px-2 py-1 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded border border-slate-800 transition"
                  title="Copy GitHub repository URL"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
                  <span>{copiedUrl ? "Copied!" : "Copy URL"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={closeDialog}
            className="px-4 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded transition shadow"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
