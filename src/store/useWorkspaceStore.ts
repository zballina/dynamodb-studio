import { create } from "zustand";

export interface WorkspaceTab {
  id: string; // e.g. "table:users"
  title: string;
  tableName: string;
  view: "data" | "inspector" | "json";
}

interface WorkspaceState {
  tabs: WorkspaceTab[];
  activeTabId: string | null;
  sidebarOpen: boolean;
  sidebarWidth: number;
  rightInspectorOpen: boolean;
  bottomOperationsOpen: boolean;
  activeDialog:
    | "cookbook"
    | "mutation"
    | "settings"
    | "deleteConfirm"
    | "scanConfirm"
    | "fullScanConfirm"
    | "import"
    | "export"
    | "deleteTable"
    | "copyTable"
    | null;
  dialogData: any;

  openTableTab: (tableName: string) => void;
  closeTab: (tabId: string) => void;
  closeAllTabs: () => void;
  setActiveTabId: (tabId: string) => void;
  setTabView: (tabId: string, view: "data" | "inspector" | "json") => void;
  toggleSidebar: () => void;
  setSidebarWidth: (width: number) => void;
  toggleRightInspector: () => void;
  toggleBottomOperations: () => void;
  openDialog: (dialog: WorkspaceState["activeDialog"], data?: any) => void;
  closeDialog: () => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  tabs: [],
  activeTabId: null,
  sidebarOpen: true,
  sidebarWidth: 320,
  rightInspectorOpen: false,
  bottomOperationsOpen: false,
  activeDialog: null,
  dialogData: null,

  openTableTab: (tableName: string) => {
    const tabId = `table:${tableName}`;
    const existing = get().tabs.find((t) => t.id === tabId);

    if (!existing) {
      const newTab: WorkspaceTab = {
        id: tabId,
        title: tableName,
        tableName,
        view: "data",
      };
      set({
        tabs: [...get().tabs, newTab],
        activeTabId: tabId,
      });
    } else {
      set({ activeTabId: tabId });
    }
  },

  closeTab: (tabId: string) => {
    const tabs = get().tabs.filter((t) => t.id !== tabId);
    let nextActive = get().activeTabId;

    if (get().activeTabId === tabId) {
      nextActive = tabs.length > 0 ? tabs[tabs.length - 1].id : null;
    }

    set({ tabs, activeTabId: nextActive });
  },

  closeAllTabs: () => {
    set({ tabs: [], activeTabId: null });
  },

  setActiveTabId: (tabId: string) => {
    set({ activeTabId: tabId });
  },

  setTabView: (tabId: string, view: "data" | "inspector" | "json") => {
    set({
      tabs: get().tabs.map((t) => (t.id === tabId ? { ...t, view } : t)),
    });
  },

  toggleSidebar: () => set({ sidebarOpen: !get().sidebarOpen }),
  setSidebarWidth: (width: number) => set({ sidebarWidth: Math.min(Math.max(width, 220), 700) }),
  toggleRightInspector: () => set({ rightInspectorOpen: !get().rightInspectorOpen }),
  toggleBottomOperations: () => set({ bottomOperationsOpen: !get().bottomOperationsOpen }),

  openDialog: (dialog, data) => set({ activeDialog: dialog, dialogData: data }),
  closeDialog: () => set({ activeDialog: null, dialogData: null }),
}));
