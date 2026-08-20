import React, { useState, useEffect, useMemo } from "react";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";
import { useConnectionStore } from "../../store/useConnectionStore";
import { copyTable, getTableMetadata, listTables } from "../../services/tauri/tables";
import { executeScan } from "../../services/tauri/queries";
import { importFile } from "../../services/tauri/operations";
import { TableMetadata, TableSummary } from "../../types/dynamodb";
import { open } from "@tauri-apps/plugin-dialog";
import {
  Upload,
  X,
  AlertCircle,
  FolderOpen,
  Plus,
  Minus,
  CheckCircle2,
  Code2,
  RefreshCw,
  Sparkles,
} from "lucide-react";

type ImporterType = "Copy Table" | "CSV" | "JSON" | "DynamoDB-JSON" | "Dump";

interface AttributeMapping {
  name: string;
  type: string;
  mappedTo: string;
}

export const ImportDialog: React.FC = () => {
  const { activeDialog, dialogData, closeDialog, toggleBottomOperations } = useWorkspaceStore();
  const { profiles, selectedProfile, selectedRegion } = useConnectionStore();

  const [importer, setImporter] = useState<ImporterType>("Copy Table");

  // Source options & dynamic table listing
  const [srcProfile, setSrcProfile] = useState(selectedProfile);
  const [srcRegion, setSrcRegion] = useState(selectedRegion);
  const [srcTables, setSrcTables] = useState<TableSummary[]>([]);
  const [isLoadingSrcTables, setIsLoadingSrcTables] = useState(false);
  const [srcTable, setSrcTable] = useState("");
  const [srcMetadata, setSrcMetadata] = useState<TableMetadata | null>(null);
  const [isLoadingAttributes, setIsLoadingAttributes] = useState(false);
  const [sourceFile, setSourceFile] = useState("");
  const [firstRowIsHeader, setFirstRowIsHeader] = useState(true);

  // Destination options & dynamic table listing
  const [dstProfile, setDstProfile] = useState(selectedProfile);
  const [dstRegion, setDstRegion] = useState(selectedRegion);
  const [dstTables, setDstTables] = useState<TableSummary[]>([]);
  const [isLoadingDstTables, setIsLoadingDstTables] = useState(false);
  const [dstMode, setDstMode] = useState<"new" | "existing">("new");
  const [dstNewTableName, setDstNewTableName] = useState("");
  const [dstExistingTable, setDstExistingTable] = useState("");
  const [dstMetadata, setDstMetadata] = useState<TableMetadata | null>(null);

  // Mapping & Settings
  const [mappings, setMappings] = useState<AttributeMapping[]>([]);
  const [ignoreErrors, setIgnoreErrors] = useState(false);
  const [batchSize, setBatchSize] = useState(25);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isVisible = activeDialog === "import" || activeDialog === "copyTable";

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

  // Initialize dialog state
  useEffect(() => {
    if (isVisible) {
      const defaultTbl = dialogData?.tableName || "";
      setSrcProfile(selectedProfile);
      setSrcRegion(selectedRegion);
      setDstProfile(selectedProfile);
      setDstRegion(selectedRegion);
      if (activeDialog === "copyTable") {
        setImporter("Copy Table");
        setDstMode("new");
        setDstNewTableName(defaultTbl ? `${defaultTbl}_copy` : "NewTable");
      } else {
        setImporter("JSON");
        setDstMode("existing");
      }
    }
  }, [isVisible, dialogData]);

  // Load Source Tables dynamically whenever srcProfile or srcRegion changes
  useEffect(() => {
    if (!isVisible || !srcProfile || !srcRegion) return;
    setIsLoadingSrcTables(true);
    listTables(srcProfile, srcRegion)
      .then(([tbls]) => {
        setSrcTables(tbls);
        const preferred = dialogData?.tableName;
        if (preferred && tbls.some((t) => t.name === preferred)) {
          setSrcTable(preferred);
        } else if (tbls.length > 0) {
          setSrcTable(tbls[0].name);
        } else {
          setSrcTable("");
        }
      })
      .catch((err) => {
        console.warn("Failed to load source tables:", err);
        setSrcTables([]);
        setSrcTable("");
      })
      .finally(() => setIsLoadingSrcTables(false));
  }, [isVisible, srcProfile, srcRegion]);

  // Load Destination Tables dynamically whenever dstProfile or dstRegion changes
  useEffect(() => {
    if (!isVisible || !dstProfile || !dstRegion) return;
    setIsLoadingDstTables(true);
    listTables(dstProfile, dstRegion)
      .then(([tbls]) => {
        setDstTables(tbls);
        if (tbls.length > 0 && (!dstExistingTable || !tbls.some((t) => t.name === dstExistingTable))) {
          setDstExistingTable(tbls[0].name);
        }
      })
      .catch((err) => {
        console.warn("Failed to load destination tables:", err);
        setDstTables([]);
        setDstExistingTable("");
      })
      .finally(() => setIsLoadingDstTables(false));
  }, [isVisible, dstProfile, dstRegion]);

  // Fetch Destination Table Metadata when in existing mode
  useEffect(() => {
    if (dstMode === "existing" && dstExistingTable && dstProfile && dstRegion) {
      getTableMetadata(dstProfile, dstRegion, dstExistingTable)
        .then((meta) => setDstMetadata(meta))
        .catch(() => setDstMetadata(null));
    } else {
      setDstMetadata(null);
    }
  }, [dstMode, dstExistingTable, dstProfile, dstRegion]);

  // Fetch Source Table Metadata AND sample scan to discover all actual schema attributes
  useEffect(() => {
    if (!isVisible) return;

    if (importer === "Copy Table" && srcTable && srcProfile && srcRegion) {
      setIsLoadingAttributes(true);

      Promise.allSettled([
        getTableMetadata(srcProfile, srcRegion, srcTable),
        executeScan(srcProfile, srcRegion, srcTable, { limit: 10 }),
      ])
        .then(([metaResult, scanResult]) => {
          const meta = metaResult.status === "fulfilled" ? metaResult.value : null;
          const scan = scanResult.status === "fulfilled" ? scanResult.value : null;

          setSrcMetadata(meta);

          const attributeMap = new Map<string, string>();

          // 1. Primary Key first
          if (meta?.partition_key) {
            attributeMap.set(meta.partition_key, meta.partition_key_type || "S");
          }
          // 2. Sort Key second
          if (meta?.sort_key) {
            attributeMap.set(meta.sort_key, meta.sort_key_type || "S");
          }

          // 3. Any defined attributes in metadata
          if (meta?.attribute_definitions) {
            meta.attribute_definitions.forEach((attr) => {
              if (!attributeMap.has(attr.attribute_name)) {
                attributeMap.set(attr.attribute_name, attr.attribute_type);
              }
            });
          }

          // 4. Discover all distinct attributes from sampled rows
          if (scan?.items && scan.items.length > 0) {
            scan.items.forEach((item) => {
              Object.entries(item).forEach(([key, val]) => {
                if (!attributeMap.has(key)) {
                  const type = val?.t || "Auto";
                  attributeMap.set(key, type);
                }
              });
            });
          }

          // Convert to ordered mappings: PK, SK, then alphabetically
          const keys = Array.from(attributeMap.keys());
          const pk = meta?.partition_key;
          const sk = meta?.sort_key;

          const nonKeys = keys.filter((k) => k !== pk && k !== sk).sort();
          const orderedKeys: string[] = [];
          if (pk) orderedKeys.push(pk);
          if (sk) orderedKeys.push(sk);
          orderedKeys.push(...nonKeys);

          const newMappings: AttributeMapping[] = orderedKeys.map((k) => ({
            name: k,
            type: attributeMap.get(k) || "Auto",
            mappedTo: k,
          }));

          setMappings(newMappings);
        })
        .catch((err) => {
          console.warn("Failed to inspect source table attributes:", err);
        })
        .finally(() => {
          setIsLoadingAttributes(false);
        });
    }
  }, [importer, srcTable, srcProfile, srcRegion, isVisible]);

  // Generate live preview JSON on right side
  const schemaPreview = useMemo(() => {
    if (!isVisible) return "";

    if (dstMode === "new") {
      const targetTable = dstNewTableName.trim() || "NewTable";
      const pk = srcMetadata?.partition_key || (mappings[0]?.mappedTo || "id");
      const sk = srcMetadata?.sort_key || (mappings[1]?.mappedTo || null);

      const attrDefs = [
        { AttributeName: pk, AttributeType: srcMetadata?.partition_key_type || "S" },
      ];
      if (sk) {
        attrDefs.push({ AttributeName: sk, AttributeType: srcMetadata?.sort_key_type || "S" });
      }

      const keySchema = [
        { AttributeName: pk, KeyType: "HASH" },
      ];
      if (sk) {
        keySchema.push({ AttributeName: sk, KeyType: "RANGE" });
      }

      const createTableDoc: Record<string, any> = {
        TableName: targetTable,
        BillingMode: "PAY_PER_REQUEST",
        AttributeDefinitions: attrDefs,
        KeySchema: keySchema,
        Source: importer === "Copy Table" ? `dynamodb://${srcProfile}/${srcRegion}/${srcTable}` : sourceFile || "local_file",
        AttributesToCopyCount: mappings.length,
      };

      return JSON.stringify(createTableDoc, null, 2);
    } else {
      // Existing table mapping summary
      const mappingDict: Record<string, string> = {};
      mappings.forEach((m) => {
        mappingDict[m.name] = m.mappedTo;
      });

      const summaryDoc = {
        TargetMode: "Copy into Existing Table",
        Source: importer === "Copy Table" ? `dynamodb://${srcProfile}/${srcRegion}/${srcTable}` : sourceFile || "local_file",
        Destination: `dynamodb://${dstProfile}/${dstRegion}/${dstExistingTable || "SelectedTable"}`,
        DestinationKeys: {
          PartitionKey: dstMetadata?.partition_key || "Auto-detected",
          SortKey: dstMetadata?.sort_key || null,
        },
        BatchWriteSize: batchSize,
        IgnoreErrors: ignoreErrors,
        AttributesCount: mappings.length,
        AttributeMappings: mappingDict,
      };

      return JSON.stringify(summaryDoc, null, 2);
    }
  }, [
    isVisible,
    importer,
    srcTable,
    srcProfile,
    srcRegion,
    dstMode,
    dstNewTableName,
    dstExistingTable,
    dstProfile,
    dstRegion,
    dstMetadata,
    mappings,
    sourceFile,
    srcMetadata,
    batchSize,
    ignoreErrors,
  ]);

  if (!isVisible) return null;

  const handleBrowseFile = async () => {
    try {
      const extensions =
        importer === "CSV"
          ? ["csv", "txt"]
          : importer === "JSON" || importer === "DynamoDB-JSON"
          ? ["json", "txt"]
          : ["dump", "json", "txt"];

      const selected = await open({
        multiple: false,
        title: `Select ${importer} Source File`,
        filters: [{ name: `${importer} Files`, extensions }],
      });
      if (selected && typeof selected === "string") {
        setSourceFile(selected);
      }
    } catch (err: any) {
      console.warn("Browse error:", err);
    }
  };

  const handleAddMapping = () => {
    setMappings([...mappings, { name: "attribute", type: "Auto", mappedTo: "attribute" }]);
  };

  const handleRemoveMapping = (idx: number) => {
    setMappings(mappings.filter((_, i) => i !== idx));
  };

  const handleUpdateMapping = (idx: number, field: keyof AttributeMapping, val: string) => {
    const next = [...mappings];
    next[idx] = { ...next[idx], [field]: val };
    setMappings(next);
  };

  const handleExecute = async () => {
    const targetTable = dstMode === "new" ? dstNewTableName.trim() : dstExistingTable.trim();
    if (!targetTable) {
      setError("Please specify or select a destination table name.");
      return;
    }

    setIsProcessing(true);
    setError(null);
    const opId = `${importer.toLowerCase().replace(/\s+/g, "-")}-${Date.now()}`;

    try {
      if (importer === "Copy Table") {
        if (!srcTable) {
          setError("Please select a source table.");
          setIsProcessing(false);
          return;
        }

        await copyTable(
          opId,
          srcProfile,
          srcRegion,
          srcTable,
          dstProfile,
          dstRegion,
          targetTable,
          dstMode === "new",
          true,
          batchSize
        );
      } else {
        if (!sourceFile.trim()) {
          setError("Please select a valid source file.");
          setIsProcessing(false);
          return;
        }

        const format = importer === "CSV" ? "CSV" : importer === "DynamoDB-JSON" ? "DYNAMODB_JSON" : "JSON";
        await importFile(
          opId,
          dstProfile,
          dstRegion,
          targetTable,
          sourceFile.trim(),
          format,
          batchSize
        );
      }

      closeDialog();
      toggleBottomOperations();
    } catch (err: any) {
      setError(err.message || "Failed to start operation");
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-lg shadow-2xl w-full max-w-5xl h-[84vh] flex flex-col text-xs overflow-hidden">
        {/* Header */}
        <div className="h-10 bg-slate-950 border-b border-slate-800 flex items-center justify-between px-4">
          <div className="flex items-center gap-2 font-bold text-slate-100 text-sm">
            <Upload className="w-4 h-4 text-amber-500" />
            <span>Import & Copy Data</span>
          </div>
          <button onClick={closeDialog} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="p-2.5 bg-rose-950/50 border-b border-rose-800 text-rose-300 flex items-center gap-2 px-4">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* 2-Column Body */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left Column (Options & Mappings) */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4 border-r border-slate-800 custom-scrollbar text-slate-300">
            {/* Importer Selector */}
            <div className="flex items-center gap-4">
              <label className="text-slate-400 font-semibold w-24">Importer:</label>
              <select
                value={importer}
                onChange={(e) => setImporter(e.target.value as ImporterType)}
                className="flex-1 bg-slate-950 border border-slate-800 focus:border-amber-500 rounded px-2.5 py-1.5 text-slate-100 font-medium outline-none"
              >
                <option value="Copy Table">Copy Table (Cross-Account / Region)</option>
                <option value="CSV">CSV</option>
                <option value="JSON">JSON</option>
                <option value="DynamoDB-JSON">DynamoDB-JSON</option>
                <option value="Dump">Dump</option>
              </select>
            </div>

            {/* Source Options Section */}
            <div className="space-y-2 pt-2 border-t border-slate-800/80">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Source Options
              </span>

              {importer === "Copy Table" ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-4">
                    <label className="text-slate-400 w-24">Connection:</label>
                    <div className="flex-1 grid grid-cols-2 gap-2">
                      <select
                        value={srcProfile}
                        onChange={(e) => setSrcProfile(e.target.value)}
                        className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-200 outline-none"
                      >
                        {profiles.map((p) => (
                          <option key={p.name} value={p.name}>
                            {p.name} {p.is_sso ? "(SSO)" : ""}
                          </option>
                        ))}
                      </select>
                      <select
                        value={srcRegion}
                        onChange={(e) => setSrcRegion(e.target.value)}
                        className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-200 outline-none"
                      >
                        {regions.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <label className="text-slate-400 w-24 flex items-center gap-1">
                      <span>Table:</span>
                      {isLoadingSrcTables && <RefreshCw className="w-3 h-3 animate-spin text-amber-400" />}
                    </label>
                    <select
                      value={srcTable}
                      onChange={(e) => setSrcTable(e.target.value)}
                      disabled={isLoadingSrcTables}
                      className="flex-1 bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-100 font-mono outline-none disabled:opacity-50"
                    >
                      {srcTables.length === 0 ? (
                        <option value="">{isLoadingSrcTables ? "Loading tables..." : "No tables in account/region"}</option>
                      ) : (
                        srcTables.map((t) => (
                          <option key={t.name} value={t.name}>
                            {t.name}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center gap-4">
                    <label className="text-slate-400 w-24">Source file:</label>
                    <div className="flex-1 flex gap-2">
                      <input
                        type="text"
                        placeholder="/path/to/source_file"
                        value={sourceFile}
                        onChange={(e) => setSourceFile(e.target.value)}
                        className="flex-1 bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 font-mono outline-none focus:border-amber-500"
                      />
                      <button
                        type="button"
                        onClick={handleBrowseFile}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded border border-slate-700 text-slate-200 font-medium flex items-center gap-1"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span>Browse</span>
                      </button>
                    </div>
                  </div>

                  {importer === "CSV" && (
                    <div className="pl-28">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={firstRowIsHeader}
                          onChange={(e) => setFirstRowIsHeader(e.target.checked)}
                          className="rounded accent-amber-500"
                        />
                        <span className="text-slate-300">First row is header</span>
                      </label>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Destination Options Section */}
            <div className="space-y-2 pt-2 border-t border-slate-800/80">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Destination Options
              </span>

              <div className="flex items-center gap-4">
                <label className="text-slate-400 w-24">Connection:</label>
                <div className="flex-1 grid grid-cols-2 gap-2">
                  <select
                    value={dstProfile}
                    onChange={(e) => setDstProfile(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-200 outline-none"
                  >
                    {profiles.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name} {p.is_sso ? "(SSO)" : ""}
                      </option>
                    ))}
                  </select>
                  <select
                    value={dstRegion}
                    onChange={(e) => setDstRegion(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-200 outline-none"
                  >
                    {regions.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-6 pl-28 py-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="dstMode"
                    checked={dstMode === "new"}
                    onChange={() => setDstMode("new")}
                    className="accent-amber-500"
                  />
                  <span className="font-medium">New table</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="dstMode"
                    checked={dstMode === "existing"}
                    onChange={() => setDstMode("existing")}
                    className="accent-amber-500"
                  />
                  <span className="font-medium">Existing table</span>
                </label>
              </div>

              <div className="flex items-center gap-4">
                <label className="text-slate-400 w-24 flex items-center gap-1">
                  <span>Table:</span>
                  {dstMode === "existing" && isLoadingDstTables && <RefreshCw className="w-3 h-3 animate-spin text-amber-400" />}
                </label>
                {dstMode === "new" ? (
                  <input
                    type="text"
                    placeholder="Enter new destination table name"
                    value={dstNewTableName}
                    onChange={(e) => setDstNewTableName(e.target.value)}
                    className="flex-1 bg-slate-950 border border-slate-800 focus:border-amber-500 rounded px-2.5 py-1.5 text-slate-100 font-mono outline-none"
                  />
                ) : (
                  <select
                    value={dstExistingTable}
                    onChange={(e) => setDstExistingTable(e.target.value)}
                    disabled={isLoadingDstTables}
                    className="flex-1 bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-100 font-mono outline-none disabled:opacity-50"
                  >
                    {dstTables.length === 0 ? (
                      <option value="">{isLoadingDstTables ? "Loading tables..." : "No tables in account/region"}</option>
                    ) : (
                      dstTables.map((t) => (
                        <option key={t.name} value={t.name}>
                          {t.name}
                        </option>
                      ))
                    )}
                  </select>
                )}
              </div>
            </div>

            {/* Attribute Mapping Table */}
            <div className="space-y-2 pt-2 border-t border-slate-800/80">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleAddMapping}
                    className="p-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded border border-slate-700"
                    title="Add mapped attribute"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => mappings.length > 0 && handleRemoveMapping(mappings.length - 1)}
                    className="p-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded border border-slate-700"
                    title="Remove last attribute"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                  {isLoadingAttributes && <RefreshCw className="w-3 h-3 animate-spin text-amber-400" />}
                  <span>{isLoadingAttributes ? "Discovering attributes..." : `Attribute Schema & Name Mapping (${mappings.length})`}</span>
                </div>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded overflow-hidden max-h-48 overflow-y-auto custom-scrollbar">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-900 border-b border-slate-800 text-slate-400 font-semibold sticky top-0 z-10">
                    <tr>
                      <th className="p-2">Name</th>
                      <th className="p-2 w-28">Type</th>
                      <th className="p-2">Mapped to</th>
                      <th className="p-2 w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {mappings.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="p-4 text-center text-slate-500 font-sans italic">
                          {isLoadingAttributes ? "Analyzing table schema..." : "No attributes found. Click + to add manual mappings."}
                        </td>
                      </tr>
                    ) : (
                      mappings.map((m, idx) => {
                        const isPk = m.name === srcMetadata?.partition_key;
                        const isSk = m.name === srcMetadata?.sort_key;

                        return (
                          <tr key={idx} className="hover:bg-slate-900/40">
                            <td className="p-1.5">
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  value={m.name}
                                  onChange={(e) => handleUpdateMapping(idx, "name", e.target.value)}
                                  className={`bg-transparent w-full outline-none ${
                                    isPk ? "text-amber-400 font-bold" : isSk ? "text-blue-400 font-bold" : "text-amber-300"
                                  }`}
                                />
                                {isPk && <span className="text-[9px] bg-amber-500/20 text-amber-300 px-1 py-0.2 rounded font-sans shrink-0">PK</span>}
                                {isSk && <span className="text-[9px] bg-blue-500/20 text-blue-300 px-1 py-0.2 rounded font-sans shrink-0">SK</span>}
                              </div>
                            </td>
                            <td className="p-1.5">
                              <select
                                value={m.type}
                                onChange={(e) => handleUpdateMapping(idx, "type", e.target.value)}
                                className="bg-slate-900 border border-slate-800 rounded px-1.5 py-0.5 text-slate-300 text-[10px] w-full"
                              >
                                <option value="Auto">Auto</option>
                                <option value="S">String (S)</option>
                                <option value="N">Number (N)</option>
                                <option value="BOOL">Boolean (BOOL)</option>
                                <option value="B">Binary (B)</option>
                                <option value="L">List (L)</option>
                                <option value="M">Map (M)</option>
                                <option value="SS">String Set (SS)</option>
                                <option value="NS">Number Set (NS)</option>
                                <option value="BS">Binary Set (BS)</option>
                              </select>
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                value={m.mappedTo}
                                onChange={(e) => handleUpdateMapping(idx, "mappedTo", e.target.value)}
                                className="bg-transparent text-slate-200 w-full outline-none focus:text-white"
                              />
                            </td>
                            <td className="p-1.5 text-center">
                              <button
                                onClick={() => handleRemoveMapping(idx)}
                                className="text-slate-500 hover:text-rose-400 font-bold px-1"
                              >
                                ×
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ignoreErrors}
                    onChange={(e) => setIgnoreErrors(e.target.checked)}
                    className="rounded accent-amber-500"
                  />
                  <span>Ignore errors</span>
                </label>

                <div className="flex items-center gap-2 text-slate-400">
                  <span>Batch write size:</span>
                  <select
                    value={batchSize}
                    onChange={(e) => setBatchSize(Number(e.target.value))}
                    className="bg-slate-950 border border-slate-800 rounded px-2 py-0.5 text-slate-200 text-xs"
                  >
                    <option value={25}>25 items/batch (Standard)</option>
                    <option value={50}>50 items/batch</option>
                    <option value={100}>100 items/batch</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column (Schema & CreateTable Preview) */}
          <div className="w-[42%] bg-slate-950 flex flex-col overflow-hidden text-xs">
            <div className="h-8 bg-slate-900 border-b border-slate-800 px-3 flex items-center justify-between text-slate-400 font-semibold">
              <div className="flex items-center gap-1.5">
                <Code2 className="w-3.5 h-3.5 text-amber-500" />
                <span>{dstMode === "new" ? "Preview: CreateTable JSON" : "Preview: Target Mapping Summary"}</span>
              </div>
              <div className="flex items-center gap-1 text-[10px] text-slate-500">
                <Sparkles className="w-3 h-3 text-amber-400" />
                <span>Live generated</span>
              </div>
            </div>

            <div className="flex-1 p-3 overflow-y-auto custom-scrollbar font-mono text-[11px] text-slate-300 leading-relaxed bg-[#020617]">
              <pre className="text-amber-300/90 whitespace-pre-wrap">{schemaPreview}</pre>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="h-12 bg-slate-950 border-t border-slate-800 flex items-center justify-end gap-2 px-4">
          <button
            onClick={closeDialog}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded font-medium transition"
          >
            Cancel
          </button>
          <button
            onClick={handleExecute}
            disabled={isProcessing}
            className="flex items-center gap-1.5 px-5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded font-bold transition shadow disabled:opacity-50"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{isProcessing ? "Starting..." : importer === "Copy Table" ? "Copy Table" : "Import Data"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
