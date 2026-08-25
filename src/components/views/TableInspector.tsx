import React, { useEffect, useState } from "react";
import { useActiveTabData } from "../../store/useActiveTabData";
import { useTableMetadataStore } from "../../store/useTableMetadataStore";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import { TableMetadata } from "../../types/dynamodb";
import {
  createBackup,
  createGsi,
  createLambdaTrigger,
  deleteGsi,
  deleteLambdaTrigger,
  describeContinuousBackups,
  describeKinesisStreaming,
  disableKinesisStreaming,
  enableKinesisStreaming,
  exportTableToS3,
  listBackups,
  listLambdaTriggers,
  listS3Exports,
  listTags,
  restoreTableFromBackup,
  tagResource,
  untagResource,
  updateBillingMode,
  updateContinuousBackups,
  updateDeletionProtection,
  updateTableStream,
  updateTimeToLive,
  updateWarmThroughput,
  BackupInfo,
  ContinuousBackupsSummary,
  KinesisDestinationSummary,
  LambdaTriggerSummary,
  S3ExportSummary,
  TagInfo,
} from "../../services/tauri/tables";
import {
  Key,
  Sparkles,
  Shield,
  RefreshCw,
  CheckCircle2,
  Trash2,
  Copy,
  Plus,
  Archive,
  Download,
  Zap,
  Tag as TagIcon,
  Clock,
  Flame,
} from "lucide-react";
import { formatBytes, formatNumber } from "../../utils/formatting";

type InspectorTab = "overview" | "capacity" | "indexes" | "backups" | "exports" | "streams" | "danger";

export const TableInspectorView: React.FC = () => {
  const tabData = useActiveTabData();
  const { fetchMetadata, isLoadingMetadata } = useTableMetadataStore();
  const { openDialog } = useWorkspaceStore();

  // Derive table name and connection details from the active tab's pinned connectionId
  const currentTable = tabData?.tableName ?? null;
  const connectionId = tabData?.connectionId ?? "";
  const colonIdx = connectionId.indexOf(":");
  const selectedProfile = colonIdx !== -1 ? connectionId.slice(0, colonIdx) : connectionId;
  const selectedRegion = colonIdx !== -1 ? connectionId.slice(colonIdx + 1) : "us-east-1";

  const [metadata, setMetadata] = useState<TableMetadata | null>(null);
  const [activeTab, setActiveTab] = useState<InspectorTab>("overview");
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Sub-states
  const [tags, setTags] = useState<TagInfo[]>([]);
  const [newTagKey, setNewTagKey] = useState("");
  const [newTagVal, setNewTagVal] = useState("");

  const [pitrInfo, setPitrInfo] = useState<ContinuousBackupsSummary | null>(null);
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [newBackupName, setNewBackupName] = useState("");

  const [s3Exports, setS3Exports] = useState<S3ExportSummary[]>([]);
  const [s3Bucket, setS3Bucket] = useState("");
  const [s3Prefix, setS3Prefix] = useState("");

  const [kinesisDestinations, setKinesisDestinations] = useState<KinesisDestinationSummary[]>([]);
  const [kinesisStreamArn, setKinesisStreamArn] = useState("");
  const [lambdaTriggers, setLambdaTriggers] = useState<LambdaTriggerSummary[]>([]);
  const [newTriggerFn, setNewTriggerFn] = useState("");

  // Edit Capacity State
  const [billingMode, setBillingMode] = useState<"PAY_PER_REQUEST" | "PROVISIONED">("PAY_PER_REQUEST");
  const [rcu, setRcu] = useState(5);
  const [wcu, setWcu] = useState(5);
  const [deletionProtection, setDeletionProtection] = useState(false);
  const [ttlEnabled, setTtlEnabled] = useState(false);
  const [ttlAttribute, setTtlAttribute] = useState("");
  const [warmRcu, setWarmRcu] = useState(0);
  const [warmWcu, setWarmWcu] = useState(0);

  // New GSI Form State
  const [showAddGsi, setShowAddGsi] = useState(false);
  const [newGsiName, setNewGsiName] = useState("");
  const [newGsiPk, setNewGsiPk] = useState("");
  const [newGsiPkType, setNewGsiPkType] = useState("S");
  const [newGsiSk, setNewGsiSk] = useState("");
  const [newGsiSkType, setNewGsiSkType] = useState("S");
  const [newGsiProj, setNewGsiProj] = useState("ALL");

  const loadAllDetails = async (m: TableMetadata) => {
    setBillingMode(m.billing_mode?.mode === "PROVISIONED" ? "PROVISIONED" : "PAY_PER_REQUEST");
    if (m.billing_mode?.provisioned_throughput) {
      setRcu(m.billing_mode.provisioned_throughput.read_capacity_units || 5);
      setWcu(m.billing_mode.provisioned_throughput.write_capacity_units || 5);
    }
    setTtlEnabled(m.ttl?.status === "ENABLED");
    setTtlAttribute(m.ttl?.attribute_name || "ttl");

    try {
      if (m.table_arn) {
        listTags(selectedProfile, selectedRegion, m.table_arn).then(setTags).catch(() => {});
        listS3Exports(selectedProfile, selectedRegion, m.table_arn).then(setS3Exports).catch(() => {});
      }
      describeContinuousBackups(selectedProfile, selectedRegion, m.table_name).then(setPitrInfo).catch(() => {});
      listBackups(selectedProfile, selectedRegion, m.table_name).then(setBackups).catch(() => {});
      describeKinesisStreaming(selectedProfile, selectedRegion, m.table_name).then(setKinesisDestinations).catch(() => {});
    } catch (_) {}
  };

  useEffect(() => {
    if (currentTable) {
      fetchMetadata(currentTable).then((m) => {
        if (m) {
          setMetadata(m);
          loadAllDetails(m);
        }
      });
    }
  }, [currentTable]);

  if (!currentTable) return null;
  const isLoading = isLoadingMetadata[currentTable];

  const handleRefresh = async () => {
    const m = await fetchMetadata(currentTable, true);
    if (m) {
      setMetadata(m);
      loadAllDetails(m);
    }
  };

  // Actions
  const handleSaveCapacity = async () => {
    setIsActionLoading(true);
    setActionMessage(null);
    try {
      await updateBillingMode(
        selectedProfile,
        selectedRegion,
        currentTable,
        billingMode,
        billingMode === "PROVISIONED" ? rcu : undefined,
        billingMode === "PROVISIONED" ? wcu : undefined
      );
      setActionMessage({ type: "success", text: "Capacity & billing mode updated successfully." });
      handleRefresh();
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message || "Failed to update billing mode" });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleSaveWarmThroughput = async () => {
    setIsActionLoading(true);
    setActionMessage(null);
    try {
      await updateWarmThroughput(selectedProfile, selectedRegion, currentTable, warmRcu, warmWcu);
      setActionMessage({ type: "success", text: "Warm throughput updated." });
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message || "Failed to update warm throughput" });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleSaveDeletionProtection = async (val: boolean) => {
    setIsActionLoading(true);
    setActionMessage(null);
    try {
      await updateDeletionProtection(selectedProfile, selectedRegion, currentTable, val);
      setDeletionProtection(val);
      setActionMessage({ type: "success", text: `Deletion protection ${val ? "enabled" : "disabled"}.` });
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message || "Failed to update deletion protection" });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleSaveTtl = async () => {
    if (ttlEnabled && !ttlAttribute.trim()) {
      setActionMessage({ type: "error", text: "TTL attribute name is required." });
      return;
    }
    setIsActionLoading(true);
    setActionMessage(null);
    try {
      await updateTimeToLive(selectedProfile, selectedRegion, currentTable, ttlEnabled, ttlAttribute.trim());
      setActionMessage({ type: "success", text: `TTL ${ttlEnabled ? "enabled" : "disabled"}.` });
      handleRefresh();
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message || "Failed to update TTL" });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleAddTag = async () => {
    if (!metadata?.table_arn || !newTagKey.trim()) return;
    setIsActionLoading(true);
    try {
      const updated = [...tags.filter((t) => t.key !== newTagKey.trim()), { key: newTagKey.trim(), value: newTagVal.trim() }];
      await tagResource(selectedProfile, selectedRegion, metadata.table_arn, updated);
      setTags(updated);
      setNewTagKey("");
      setNewTagVal("");
      setActionMessage({ type: "success", text: "Tag added successfully." });
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message || "Failed to tag resource" });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleRemoveTag = async (key: string) => {
    if (!metadata?.table_arn) return;
    setIsActionLoading(true);
    try {
      await untagResource(selectedProfile, selectedRegion, metadata.table_arn, [key]);
      setTags(tags.filter((t) => t.key !== key));
      setActionMessage({ type: "success", text: `Tag '${key}' removed.` });
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message || "Failed to untag resource" });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleCreateGsi = async () => {
    if (!newGsiName.trim() || !newGsiPk.trim()) {
      setActionMessage({ type: "error", text: "GSI Name and Partition Key are required." });
      return;
    }
    setIsActionLoading(true);
    try {
      await createGsi(
        selectedProfile,
        selectedRegion,
        currentTable,
        newGsiName.trim(),
        newGsiPk.trim(),
        newGsiPkType,
        newGsiSk.trim() || undefined,
        newGsiSk.trim() ? newGsiSkType : undefined,
        newGsiProj
      );
      setShowAddGsi(false);
      setNewGsiName("");
      setNewGsiPk("");
      setNewGsiSk("");
      setActionMessage({ type: "success", text: `GSI '${newGsiName}' creation requested.` });
      handleRefresh();
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message || "Failed to create GSI" });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleDeleteGsi = async (indexName: string) => {
    setIsActionLoading(true);
    try {
      await deleteGsi(selectedProfile, selectedRegion, currentTable, indexName);
      setActionMessage({ type: "success", text: `GSI '${indexName}' deletion requested.` });
      handleRefresh();
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message || "Failed to delete GSI" });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleTogglePitr = async () => {
    const targetState = pitrInfo?.point_in_time_recovery_status !== "ENABLED";
    setIsActionLoading(true);
    try {
      await updateContinuousBackups(selectedProfile, selectedRegion, currentTable, targetState);
      setActionMessage({ type: "success", text: `PITR ${targetState ? "enabled" : "disabled"}.` });
      describeContinuousBackups(selectedProfile, selectedRegion, currentTable).then(setPitrInfo);
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message || "Failed to toggle PITR" });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleCreateBackup = async () => {
    if (!newBackupName.trim()) return;
    setIsActionLoading(true);
    try {
      await createBackup(selectedProfile, selectedRegion, currentTable, newBackupName.trim());
      setNewBackupName("");
      setActionMessage({ type: "success", text: "Backup snapshot created." });
      listBackups(selectedProfile, selectedRegion, currentTable).then(setBackups);
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message || "Failed to create backup" });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleExportS3 = async () => {
    if (!metadata?.table_arn || !s3Bucket.trim()) {
      setActionMessage({ type: "error", text: "Destination S3 Bucket is required." });
      return;
    }
    setIsActionLoading(true);
    try {
      await exportTableToS3(selectedProfile, selectedRegion, metadata.table_arn, s3Bucket.trim(), s3Prefix.trim() || undefined);
      setActionMessage({ type: "success", text: `Export initiated to s3://${s3Bucket}/${s3Prefix}` });
      listS3Exports(selectedProfile, selectedRegion, metadata.table_arn).then(setS3Exports);
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message || "Failed to export to S3" });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleToggleStream = async (enabled: boolean, viewType: string = "NEW_AND_OLD_IMAGES") => {
    setIsActionLoading(true);
    try {
      await updateTableStream(selectedProfile, selectedRegion, currentTable, enabled, viewType);
      setActionMessage({ type: "success", text: `DynamoDB Stream ${enabled ? "enabled" : "disabled"}.` });
      handleRefresh();
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message || "Failed to update stream" });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleEnableKinesis = async () => {
    if (!kinesisStreamArn.trim()) return;
    setIsActionLoading(true);
    try {
      await enableKinesisStreaming(selectedProfile, selectedRegion, currentTable, kinesisStreamArn.trim());
      setKinesisStreamArn("");
      setActionMessage({ type: "success", text: "Kinesis streaming destination enabled." });
      describeKinesisStreaming(selectedProfile, selectedRegion, currentTable).then(setKinesisDestinations);
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message || "Failed to enable Kinesis destination" });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleDisableKinesis = async (arn: string) => {
    setIsActionLoading(true);
    try {
      await disableKinesisStreaming(selectedProfile, selectedRegion, currentTable, arn);
      setActionMessage({ type: "success", text: "Kinesis streaming destination disabled." });
      describeKinesisStreaming(selectedProfile, selectedRegion, currentTable).then(setKinesisDestinations);
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message || "Failed to disable Kinesis destination" });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleAddLambdaTrigger = async () => {
    if (!metadata?.table_arn || !newTriggerFn.trim()) return;
    setIsActionLoading(true);
    try {
      const streamArn = `${metadata.table_arn}/stream`;
      await createLambdaTrigger(selectedProfile, selectedRegion, streamArn, newTriggerFn.trim(), 100);
      setNewTriggerFn("");
      setActionMessage({ type: "success", text: `Lambda trigger attached to ${newTriggerFn}` });
      listLambdaTriggers(selectedProfile, selectedRegion, streamArn).then(setLambdaTriggers).catch(() => {});
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message || "Failed to create Lambda trigger" });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleDeleteLambdaTrigger = async (uuid: string) => {
    setIsActionLoading(true);
    try {
      await deleteLambdaTrigger(selectedProfile, selectedRegion, uuid);
      setLambdaTriggers(lambdaTriggers.filter((t) => t.uuid !== uuid));
      setActionMessage({ type: "success", text: "Lambda trigger removed." });
    } catch (err: any) {
      setActionMessage({ type: "error", text: err.message || "Failed to delete Lambda trigger" });
    } finally {
      setIsActionLoading(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-slate-950 text-slate-200 select-text custom-scrollbar">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Table Title Banner */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div>
            <div className="text-xs text-slate-400">DynamoDB Table Management</div>
            <h1 className="text-2xl font-bold text-slate-100 font-mono">{currentTable}</h1>
            <div className="flex items-center gap-3 mt-1 text-xs text-slate-400">
              <span className="flex items-center gap-1 text-emerald-400 font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {metadata?.table_status || "ACTIVE"}
              </span>
              <span>•</span>
              <span>Region: <strong className="text-slate-200">{selectedRegion}</strong></span>
              <span>•</span>
              <span>Profile: <strong className="text-slate-200">{selectedProfile}</strong></span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => openDialog("copyTable", { tableName: currentTable })}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-950/60 hover:bg-indigo-900/60 border border-indigo-800/80 rounded text-xs text-indigo-300 font-medium transition"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Clone / Copy Table</span>
            </button>

            <button
              onClick={handleRefresh}
              disabled={isLoading || isActionLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded text-xs text-slate-200 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading || isActionLoading ? "animate-spin text-amber-400" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Global Feedback Banner */}
        {actionMessage && (
          <div
            className={`p-3 rounded border text-xs flex items-center justify-between ${
              actionMessage.type === "success"
                ? "bg-emerald-950/40 border-emerald-800 text-emerald-300"
                : "bg-rose-950/40 border-rose-800 text-rose-300"
            }`}
          >
            <span>{actionMessage.text}</span>
            <button onClick={() => setActionMessage(null)} className="text-slate-400 hover:text-white font-bold ml-2">
              ×
            </button>
          </div>
        )}

        {/* Multi-Tab Navigation */}
        <div className="flex items-center gap-1 border-b border-slate-800 text-xs overflow-x-auto">
          {[
            { id: "overview", label: "Overview", icon: Key },
            { id: "capacity", label: "Capacity & Settings", icon: Shield },
            { id: "indexes", label: "Indexes (GSI/LSI)", icon: Sparkles },
            { id: "backups", label: "Backups & PITR", icon: Archive },
            { id: "exports", label: "S3 Exports", icon: Download },
            { id: "streams", label: "Streams & Triggers", icon: Zap },
            { id: "danger", label: "Danger Zone", icon: Trash2 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as InspectorTab)}
                className={`flex items-center gap-1.5 px-3.5 py-2 font-medium border-b-2 transition whitespace-nowrap ${
                  active
                    ? "border-amber-500 text-amber-400 bg-amber-500/10 font-bold"
                    : "border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: Overview */}
        {activeTab === "overview" && (
          <div className="space-y-4">
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="flex items-center gap-2 font-semibold text-slate-200 text-sm">
                <Key className="w-4 h-4 text-amber-400" />
                <span>Primary Key Schema</span>
              </div>
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div className="bg-slate-950 p-3 rounded border border-slate-800">
                  <div className="text-slate-500 font-medium mb-1">Partition Key (HASH)</div>
                  <div className="font-mono text-amber-300 font-bold text-sm">{metadata?.partition_key}</div>
                  <div className="text-slate-400 text-[11px] mt-0.5">Type: {metadata?.partition_key_type}</div>
                </div>
                <div className="bg-slate-950 p-3 rounded border border-slate-800">
                  <div className="text-slate-500 font-medium mb-1">Sort Key (RANGE)</div>
                  {metadata?.sort_key ? (
                    <>
                      <div className="font-mono text-blue-300 font-bold text-sm">{metadata.sort_key}</div>
                      <div className="text-slate-400 text-[11px] mt-0.5">Type: {metadata.sort_key_type || "S"}</div>
                    </>
                  ) : (
                    <div className="text-slate-500 italic">No Sort Key defined</div>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="font-semibold text-slate-200 text-sm">Storage & Metrics</div>
              <div className="grid grid-cols-4 gap-3 text-xs">
                <div className="bg-slate-950 p-3 rounded border border-slate-800">
                  <div className="text-slate-500 text-[11px]">Billing Mode</div>
                  <div className="font-semibold text-slate-200 text-sm mt-0.5">{metadata?.billing_mode.mode}</div>
                </div>
                <div className="bg-slate-950 p-3 rounded border border-slate-800">
                  <div className="text-slate-500 text-[11px]">Item Count</div>
                  <div className="font-semibold text-slate-200 text-sm mt-0.5">{formatNumber(metadata?.item_count)}</div>
                </div>
                <div className="bg-slate-950 p-3 rounded border border-slate-800">
                  <div className="text-slate-500 text-[11px]">Table Size</div>
                  <div className="font-semibold text-slate-200 text-sm mt-0.5">{formatBytes(metadata?.table_size_bytes)}</div>
                </div>
                <div className="bg-slate-950 p-3 rounded border border-slate-800">
                  <div className="text-slate-500 text-[11px]">Created At</div>
                  <div className="font-semibold text-slate-300 text-xs mt-0.5 truncate">{metadata?.creation_date_time || "N/A"}</div>
                </div>
              </div>
            </div>

            {metadata?.table_arn && (
              <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-3 text-xs flex items-center justify-between">
                <span className="text-slate-400">Table ARN:</span>
                <code className="font-mono text-slate-300 bg-slate-950 px-2 py-1 rounded border border-slate-800">{metadata.table_arn}</code>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Capacity & Settings */}
        {activeTab === "capacity" && (
          <div className="space-y-4 text-xs">
            {/* Read/Write Capacity */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="font-semibold text-slate-200 text-sm flex items-center gap-2">
                <Shield className="w-4 h-4 text-amber-400" />
                <span>Read / Write Capacity Mode</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label
                  onClick={() => setBillingMode("PAY_PER_REQUEST")}
                  className={`p-3 rounded border cursor-pointer transition ${
                    billingMode === "PAY_PER_REQUEST"
                      ? "bg-amber-500/10 border-amber-500/60 text-amber-300"
                      : "bg-slate-950 border-slate-800 text-slate-400"
                  }`}
                >
                  <div className="font-bold text-sm mb-1">On-Demand (Pay per request)</div>
                  <div className="text-[11px] text-slate-400">Automatically scales with traffic. Ideal for unpredictable workloads.</div>
                </label>

                <label
                  onClick={() => setBillingMode("PROVISIONED")}
                  className={`p-3 rounded border cursor-pointer transition ${
                    billingMode === "PROVISIONED"
                      ? "bg-amber-500/10 border-amber-500/60 text-amber-300"
                      : "bg-slate-950 border-slate-800 text-slate-400"
                  }`}
                >
                  <div className="font-bold text-sm mb-1">Provisioned Capacity</div>
                  <div className="text-[11px] text-slate-400">Specify explicit RCU and WCU units for predictable workloads.</div>
                </label>
              </div>

              {billingMode === "PROVISIONED" && (
                <div className="grid grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-slate-400 mb-1">Read Capacity Units (RCU):</label>
                    <input
                      type="number"
                      min={1}
                      value={rcu}
                      onChange={(e) => setRcu(Number(e.target.value))}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Write Capacity Units (WCU):</label>
                    <input
                      type="number"
                      min={1}
                      value={wcu}
                      onChange={(e) => setWcu(Number(e.target.value))}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200"
                    />
                  </div>
                </div>
              )}

              <button
                onClick={handleSaveCapacity}
                disabled={isActionLoading}
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded font-bold transition disabled:opacity-50"
              >
                Save Capacity Settings
              </button>
            </div>

            {/* Warm Throughput & Deletion Protection */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4 space-y-3">
                <div className="font-semibold text-slate-200 text-sm flex items-center gap-2">
                  <Flame className="w-4 h-4 text-orange-400" />
                  <span>Warm Throughput</span>
                </div>
                <div className="text-slate-400 text-[11px]">Pre-warm partition capacity for instant high-traffic events.</div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    placeholder="Read units/sec"
                    value={warmRcu || ""}
                    onChange={(e) => setWarmRcu(Number(e.target.value))}
                    className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-200"
                  />
                  <input
                    type="number"
                    placeholder="Write units/sec"
                    value={warmWcu || ""}
                    onChange={(e) => setWarmWcu(Number(e.target.value))}
                    className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-200"
                  />
                </div>
                <button
                  onClick={handleSaveWarmThroughput}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded font-medium"
                >
                  Update Warm Throughput
                </button>
              </div>

              <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4 space-y-3">
                <div className="font-semibold text-slate-200 text-sm flex items-center gap-2">
                  <Shield className="w-4 h-4 text-emerald-400" />
                  <span>Deletion Protection</span>
                </div>
                <div className="text-slate-400 text-[11px]">Prevents accidental deletion of the table from console or API.</div>
                <div className="pt-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={deletionProtection}
                      onChange={(e) => handleSaveDeletionProtection(e.target.checked)}
                      className="accent-emerald-500 rounded"
                    />
                    <span className="font-bold text-slate-200">
                      {deletionProtection ? "Protection ENABLED" : "Protection DISABLED"}
                    </span>
                  </label>
                </div>
              </div>
            </div>

            {/* Time to Live (TTL) */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="font-semibold text-slate-200 text-sm flex items-center gap-2">
                <Clock className="w-4 h-4 text-sky-400" />
                <span>Time to Live (TTL)</span>
              </div>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ttlEnabled}
                    onChange={(e) => setTtlEnabled(e.target.checked)}
                    className="accent-sky-500 rounded"
                  />
                  <span>Enable TTL</span>
                </label>
                {ttlEnabled && (
                  <input
                    type="text"
                    placeholder="Attribute name (e.g. expires_at)"
                    value={ttlAttribute}
                    onChange={(e) => setTtlAttribute(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded px-2.5 py-1 text-slate-200 font-mono text-xs w-64"
                  />
                )}
                <button
                  onClick={handleSaveTtl}
                  className="px-3 py-1 bg-sky-600 hover:bg-sky-700 text-white rounded font-bold"
                >
                  Save TTL
                </button>
              </div>
            </div>

            {/* AWS Tags Manager */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="font-semibold text-slate-200 text-sm flex items-center gap-2">
                <TagIcon className="w-4 h-4 text-emerald-400" />
                <span>Manage AWS Tags ({tags.length})</span>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Tag Key"
                  value={newTagKey}
                  onChange={(e) => setNewTagKey(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-200 w-40"
                />
                <input
                  type="text"
                  placeholder="Tag Value"
                  value={newTagVal}
                  onChange={(e) => setNewTagVal(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-200 w-64"
                />
                <button
                  onClick={handleAddTag}
                  className="flex items-center gap-1 px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Tag</span>
                </button>
              </div>

              {tags.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {tags.map((t) => (
                    <div
                      key={t.key}
                      className="flex items-center gap-1.5 bg-slate-950 px-2.5 py-1 rounded border border-slate-800 font-mono text-[11px]"
                    >
                      <span className="text-amber-400 font-bold">{t.key}:</span>
                      <span className="text-slate-200">{t.value}</span>
                      <button
                        onClick={() => handleRemoveTag(t.key)}
                        className="text-slate-500 hover:text-rose-400 font-bold ml-1"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 3: Indexes */}
        {activeTab === "indexes" && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400 font-semibold">Global Secondary Indexes (GSI)</span>
              <button
                onClick={() => setShowAddGsi(!showAddGsi)}
                className="flex items-center gap-1 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded font-bold shadow"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create New GSI</span>
              </button>
            </div>

            {showAddGsi && (
              <div className="bg-slate-900 border border-amber-500/40 rounded-lg p-4 space-y-3">
                <div className="font-bold text-amber-400 text-sm">Create Global Secondary Index</div>
                <div className="grid grid-cols-4 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">Index Name:</label>
                    <input
                      type="text"
                      placeholder="e.g. gsi_email"
                      value={newGsiName}
                      onChange={(e) => setNewGsiName(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-200 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Partition Key:</label>
                    <div className="flex gap-1">
                      <input
                        type="text"
                        placeholder="attr name"
                        value={newGsiPk}
                        onChange={(e) => setNewGsiPk(e.target.value)}
                        className="flex-1 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-200 font-mono"
                      />
                      <select
                        value={newGsiPkType}
                        onChange={(e) => setNewGsiPkType(e.target.value)}
                        className="bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-slate-200 font-mono"
                      >
                        <option value="S">S</option>
                        <option value="N">N</option>
                        <option value="B">B</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Sort Key (Optional):</label>
                    <div className="flex gap-1">
                      <input
                        type="text"
                        placeholder="optional attr"
                        value={newGsiSk}
                        onChange={(e) => setNewGsiSk(e.target.value)}
                        className="flex-1 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-200 font-mono"
                      />
                      <select
                        value={newGsiSkType}
                        onChange={(e) => setNewGsiSkType(e.target.value)}
                        className="bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-slate-200 font-mono"
                      >
                        <option value="S">S</option>
                        <option value="N">N</option>
                        <option value="B">B</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Projection:</label>
                    <select
                      value={newGsiProj}
                      onChange={(e) => setNewGsiProj(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-200 font-mono"
                    >
                      <option value="ALL">ALL</option>
                      <option value="KEYS_ONLY">KEYS_ONLY</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                  <button
                    onClick={() => setShowAddGsi(false)}
                    className="px-3 py-1 bg-slate-800 text-slate-300 rounded font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleCreateGsi}
                    disabled={isActionLoading}
                    className="px-3.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded font-bold"
                  >
                    Create GSI
                  </button>
                </div>
              </div>
            )}

            {metadata?.global_secondary_indexes.length === 0 ? (
              <div className="p-4 bg-slate-900 border border-slate-800 rounded-lg text-slate-500 text-center">
                No Global Secondary Indexes defined.
              </div>
            ) : (
              <div className="space-y-2">
                {metadata?.global_secondary_indexes.map((gsi) => (
                  <div
                    key={gsi.index_name}
                    className="bg-slate-900/80 border border-slate-800 rounded-lg p-3 flex items-center justify-between"
                  >
                    <div className="space-y-1">
                      <div className="font-bold text-slate-100 flex items-center gap-2">
                        <span>{gsi.index_name}</span>
                        <span className="text-[10px] text-emerald-400 bg-emerald-950/50 px-1.5 py-0.5 rounded font-mono">
                          {gsi.status || "ACTIVE"}
                        </span>
                      </div>
                      <div className="text-slate-300">
                        PK: <span className="text-amber-400 font-mono font-bold">{gsi.partition_key}</span>
                        {gsi.sort_key && (
                          <>
                            {" | "}SK: <span className="text-blue-400 font-mono font-bold">{gsi.sort_key}</span>
                          </>
                        )}
                        <span className="text-slate-500 ml-2">• Projection: {gsi.projection.projection_type}</span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleDeleteGsi(gsi.index_name)}
                      className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 rounded transition"
                      title="Delete GSI"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Backups & PITR */}
        {activeTab === "backups" && (
          <div className="space-y-4 text-xs">
            {/* Point in Time Recovery */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="font-semibold text-slate-200 text-sm flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Archive className="w-4 h-4 text-amber-400" />
                  <span>Point-in-Time Recovery (PITR)</span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                    pitrInfo?.point_in_time_recovery_status === "ENABLED"
                      ? "bg-emerald-950 text-emerald-400 border border-emerald-800"
                      : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {pitrInfo?.point_in_time_recovery_status || "DISABLED"}
                </span>
              </div>
              <p className="text-slate-400 leading-relaxed">
                Continuous backups protect against accidental write or delete operations with second-level granularity up to 35 days.
              </p>
              <button
                onClick={handleTogglePitr}
                className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded font-bold shadow"
              >
                {pitrInfo?.point_in_time_recovery_status === "ENABLED" ? "Disable PITR" : "Enable PITR"}
              </button>
            </div>

            {/* On-Demand Backups */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="font-semibold text-slate-200 text-sm">Create On-Demand Snapshot Backup</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder={`backup_${currentTable}_${Date.now()}`}
                  value={newBackupName}
                  onChange={(e) => setNewBackupName(e.target.value)}
                  className="flex-1 bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 font-mono"
                />
                <button
                  onClick={handleCreateBackup}
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold"
                >
                  Create Backup
                </button>
              </div>

              {backups.length > 0 && (
                <div className="space-y-2 pt-2">
                  <span className="text-slate-400 font-semibold block">Available Backups ({backups.length}):</span>
                  {backups.map((b) => (
                    <div key={b.backup_arn} className="bg-slate-950 p-2.5 rounded border border-slate-800 flex items-center justify-between">
                      <div>
                        <div className="font-bold text-slate-200 font-mono">{b.backup_name}</div>
                        <div className="text-slate-400 text-[10px]">Created: {b.backup_creation_date_time} • Status: {b.backup_status}</div>
                      </div>
                      <button
                        onClick={() => {
                          const target = prompt("Enter target table name to restore to:", `${currentTable}_restored`);
                          if (target) {
                            restoreTableFromBackup(selectedProfile, selectedRegion, target, b.backup_arn).then(() => {
                              alert(`Restore initiated to ${target}`);
                            });
                          }
                        }}
                        className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[11px]"
                      >
                        Restore to New Table
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 5: S3 Exports */}
        {activeTab === "exports" && (
          <div className="space-y-4 text-xs">
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="font-semibold text-slate-200 text-sm flex items-center gap-2">
                <Download className="w-4 h-4 text-sky-400" />
                <span>Export Table to Amazon S3</span>
              </div>
              <p className="text-slate-400">
                Initiate a point-in-time serverless export directly from DynamoDB to an S3 bucket without consuming read capacity units.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="S3 Bucket Name (e.g. my-exports-bucket)"
                  value={s3Bucket}
                  onChange={(e) => setS3Bucket(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 font-mono"
                />
                <input
                  type="text"
                  placeholder="S3 Prefix (Optional, e.g. dynamodb/exports/)"
                  value={s3Prefix}
                  onChange={(e) => setS3Prefix(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 font-mono"
                />
              </div>
              <button
                onClick={handleExportS3}
                className="px-4 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded font-bold"
              >
                Start S3 Export
              </button>
            </div>

            {s3Exports.length > 0 && (
              <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4 space-y-2">
                <div className="font-semibold text-slate-200">Recent S3 Exports ({s3Exports.length})</div>
                {s3Exports.map((exp) => (
                  <div key={exp.export_arn} className="bg-slate-950 p-2.5 rounded border border-slate-800 flex items-center justify-between">
                    <span className="font-mono text-slate-300 truncate">{exp.export_arn}</span>
                    <span className="text-emerald-400 font-bold bg-emerald-950/40 px-2 py-0.5 rounded text-[10px]">{exp.export_status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 6: Streams & Triggers */}
        {activeTab === "streams" && (
          <div className="space-y-4 text-xs">
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="font-semibold text-slate-200 text-sm flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-400" />
                <span>DynamoDB Stream</span>
              </div>
              <p className="text-slate-400">Captures item-level change data records for event-driven processing.</p>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => handleToggleStream(!metadata?.stream_specification?.stream_enabled)}
                  className={`px-3.5 py-1.5 rounded font-bold text-white transition ${
                    metadata?.stream_specification?.stream_enabled ? "bg-rose-600 hover:bg-rose-700" : "bg-amber-600 hover:bg-amber-700"
                  }`}
                >
                  {metadata?.stream_specification?.stream_enabled ? "Disable Stream" : "Enable Stream"}
                </button>
                {metadata?.stream_specification?.stream_enabled && (
                  <span className="text-slate-400">View Type: <strong className="text-amber-400">{metadata.stream_specification.stream_view_type}</strong></span>
                )}
              </div>
            </div>

            {/* Kinesis Data Streams Destination */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="font-semibold text-slate-200 text-sm">Amazon Kinesis Data Stream Destination</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Kinesis Stream ARN (arn:aws:kinesis:...)"
                  value={kinesisStreamArn}
                  onChange={(e) => setKinesisStreamArn(e.target.value)}
                  className="flex-1 bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 font-mono"
                />
                <button onClick={handleEnableKinesis} className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded font-bold">
                  Attach Stream
                </button>
              </div>
              {kinesisDestinations.map((k) => (
                <div key={k.stream_arn} className="bg-slate-950 p-2.5 rounded border border-slate-800 flex items-center justify-between">
                  <span className="font-mono text-slate-300 truncate">{k.stream_arn}</span>
                  <button onClick={() => handleDisableKinesis(k.stream_arn)} className="text-rose-400 hover:text-rose-300 font-bold ml-2">
                    Detach
                  </button>
                </div>
              ))}
            </div>

            {/* AWS Lambda Event Triggers */}
            {metadata?.stream_specification?.stream_enabled && (
              <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4 space-y-3">
                <div className="font-semibold text-slate-200 text-sm">AWS Lambda Triggers (Event Source Mapping)</div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Lambda Function Name or ARN (e.g. process-stream-records)"
                    value={newTriggerFn}
                    onChange={(e) => setNewTriggerFn(e.target.value)}
                    className="flex-1 bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 font-mono"
                  />
                  <button onClick={handleAddLambdaTrigger} className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded font-bold">
                    Create Trigger
                  </button>
                </div>
                {lambdaTriggers.map((t) => (
                  <div key={t.uuid} className="bg-slate-950 p-2.5 rounded border border-slate-800 flex items-center justify-between">
                    <span className="font-mono text-slate-300 truncate">{t.function_arn}</span>
                    <button onClick={() => handleDeleteLambdaTrigger(t.uuid)} className="text-rose-400 hover:text-rose-300 font-bold ml-2">
                      Delete Trigger
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 7: Danger Zone */}
        {activeTab === "danger" && (
          <div className="space-y-4 text-xs">
            <div className="bg-rose-950/20 border border-rose-900/50 rounded-lg p-5 space-y-4">
              <div className="flex items-center gap-2 font-bold text-rose-400 text-base">
                <Trash2 className="w-5 h-5" />
                <span>Delete Table Permanently</span>
              </div>
              <p className="text-slate-300 leading-relaxed">
                Deleting this table will remove all its data, secondary indexes, streams, and configurations permanently. This action cannot be undone.
              </p>
              <button
                onClick={() => openDialog("deleteTable", { tableName: currentTable })}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded font-bold shadow"
              >
                Delete Table {currentTable}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
