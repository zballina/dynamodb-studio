import { create } from "zustand";
import { OperationProgress } from "../types/dynamodb";
import { cancelOperation } from "../services/tauri/operations";
import { listen } from "@tauri-apps/api/event";

interface OperationState {
  activeOperations: Record<string, OperationProgress>;
  recentOperations: OperationProgress[];
  registerProgress: (progress: OperationProgress) => void;
  cancel: (operationId: string) => Promise<boolean>;
  initListeners: () => void;
}

export const useOperationStore = create<OperationState>((set, get) => ({
  activeOperations: {},
  recentOperations: [],

  registerProgress: (progress: OperationProgress) => {
    set((state) => {
      const active = { ...state.activeOperations };
      if (progress.status === "Completed" || progress.status === "Cancelled" || progress.status === "Failed") {
        delete active[progress.operation_id];
        return {
          activeOperations: active,
          recentOperations: [progress, ...state.recentOperations.slice(0, 49)],
        };
      } else {
        active[progress.operation_id] = progress;
        return { activeOperations: active };
      }
    });
  },

  cancel: async (operationId: string) => {
    return cancelOperation(operationId);
  },

  initListeners: () => {
    try {
      listen<OperationProgress>("operation-progress", (event) => {
        get().registerProgress(event.payload);
      });
    } catch (_) {}
  },
}));
