import React, { useEffect } from "react";
import { useConnectionStore } from "../../store/useConnectionStore";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import {
  Database,
  Globe,
  Settings,
  BookOpen,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Activity,
  Layers,
  PanelLeft,
  PanelLeftClose,
} from "lucide-react";

export const AppDock: React.FC = () => {
  const {
    profiles,
    selectedProfile,
    selectedRegion,
    connectionStatus,
    isConnecting,
    loadProfiles,
    setSelectedProfile,
    setSelectedRegion,
    connect,
  } = useConnectionStore();

  const {
    openDialog,
    toggleRightInspector,
    toggleBottomOperations,
    toggleSidebar,
    sidebarOpen,
    rightInspectorOpen,
    bottomOperationsOpen,
  } = useWorkspaceStore();

  useEffect(() => {
    loadProfiles();
  }, []);

  const regions = [
    "us-east-1",
    "us-east-2",
    "us-west-1",
    "us-west-2",
    "eu-west-1",
    "eu-west-2",
    "eu-west-3",
    "eu-central-1",
    "eu-north-1",
    "ap-northeast-1",
    "ap-northeast-2",
    "ap-southeast-1",
    "ap-southeast-2",
    "ap-south-1",
    "sa-east-1",
    "ca-central-1",
  ];

  return (
    <header className="h-12 bg-slate-900 border-b border-slate-800 flex items-center justify-between px-4 text-xs select-none z-10">
      {/* Brand & Connection Controls */}
      <div className="flex items-center gap-3">
        {/* Toggle Sidebar Button */}
        <button
          onClick={toggleSidebar}
          className={`p-1.5 rounded transition border ${
            sidebarOpen
              ? "bg-slate-800 border-slate-700 text-amber-400"
              : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200"
          }`}
          title={sidebarOpen ? "Hide Tables Sidebar" : "Show Tables Sidebar"}
        >
          {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeft className="w-4 h-4" />}
        </button>

        <div className="flex items-center gap-2 font-bold text-slate-100 tracking-wide">
          <div className="w-6 h-6 rounded bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-slate-950 shadow">
            <Database className="w-3.5 h-3.5" />
          </div>
          <span className="text-sm bg-gradient-to-r from-orange-400 to-amber-200 bg-clip-text text-transparent">
            DynamoDB Studio
          </span>
        </div>

        <div className="h-4 w-px bg-slate-800 mx-1" />

        {/* Profile Selector */}
        <div className="flex items-center gap-1.5 bg-slate-950/70 border border-slate-800 rounded px-2 py-1">
          <span className="text-slate-400">Profile:</span>
          <select
            value={selectedProfile}
            onChange={(e) => setSelectedProfile(e.target.value)}
            className="bg-transparent text-slate-200 outline-none cursor-pointer font-medium hover:text-white"
          >
            {profiles.map((p) => (
              <option key={p.name} value={p.name} className="bg-slate-900 text-slate-200">
                {p.name} {p.is_sso ? "(SSO)" : ""}
              </option>
            ))}
          </select>
        </div>

        {/* Region Selector */}
        <div className="flex items-center gap-1.5 bg-slate-950/70 border border-slate-800 rounded px-2 py-1">
          <Globe className="w-3 h-3 text-slate-400" />
          <select
            value={selectedRegion}
            onChange={(e) => setSelectedRegion(e.target.value)}
            className="bg-transparent text-slate-200 outline-none cursor-pointer font-medium hover:text-white"
          >
            {regions.map((reg) => (
              <option key={reg} value={reg} className="bg-slate-900 text-slate-200">
                {reg}
              </option>
            ))}
          </select>
        </div>

        {/* Connection Status Badge */}
        <button
          onClick={() => connect()}
          disabled={isConnecting}
          title="Click to re-verify AWS connection"
          className={`flex items-center gap-1.5 px-2 py-1 rounded border transition-colors ${
            isConnecting
              ? "bg-amber-950/40 border-amber-800/50 text-amber-300"
              : connectionStatus?.connected
              ? "bg-emerald-950/40 border-emerald-800/50 text-emerald-300 hover:bg-emerald-900/40"
              : "bg-rose-950/40 border-rose-800/50 text-rose-300 hover:bg-rose-900/40"
          }`}
        >
          {isConnecting ? (
            <>
              <RefreshCw className="w-3 h-3 animate-spin" />
              <span>Verifying...</span>
            </>
          ) : connectionStatus?.connected ? (
            <>
              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
              <span>Connected ({connectionStatus.identity?.account || "AWS"})</span>
            </>
          ) : (
            <>
              <AlertCircle className="w-3 h-3 text-rose-400" />
              <span>Disconnected</span>
            </>
          )}
        </button>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => openDialog("cookbook")}
          className="flex items-center gap-1 px-2.5 py-1 text-slate-300 hover:text-white bg-slate-800/60 hover:bg-slate-800 rounded border border-slate-700/60 transition"
          title="Query Cookbook & Examples"
        >
          <BookOpen className="w-3.5 h-3.5 text-amber-400" />
          <span>Cookbook</span>
        </button>

        <button
          onClick={toggleRightInspector}
          className={`flex items-center gap-1 px-2.5 py-1 rounded border transition ${
            rightInspectorOpen
              ? "bg-orange-500/20 border-orange-500/40 text-orange-300"
              : "bg-slate-800/60 hover:bg-slate-800 border-slate-700/60 text-slate-300 hover:text-white"
          }`}
          title="Toggle Table Inspector Panel"
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Inspector</span>
        </button>

        <button
          onClick={toggleBottomOperations}
          className={`flex items-center gap-1 px-2.5 py-1 rounded border transition ${
            bottomOperationsOpen
              ? "bg-orange-500/20 border-orange-500/40 text-orange-300"
              : "bg-slate-800/60 hover:bg-slate-800 border-slate-700/60 text-slate-300 hover:text-white"
          }`}
          title="Toggle Background Operations Panel"
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Operations</span>
        </button>

        <div className="h-4 w-px bg-slate-800 mx-1" />

        <button
          onClick={() => openDialog("settings")}
          className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded transition"
          title="Settings & Safety Policies"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
