import { create } from 'zustand';
import { type Workspace, workspaceService } from '@/components/workspace/services/workspaceService';

type WorkspaceState = {
  currentWorkspace: Workspace | null;
  preferredWorkspaceId: number | null;
  isLoading: boolean;
  isInitialized: boolean;
  hasError: boolean;

  setCurrentWorkspace: (workspace: Workspace | null) => void;
  setPreferredWorkspaceId: (id: number | null) => void;
  loadPreferredWorkspace: () => Promise<void>;
  savePreferredWorkspace: (workspaceId: number | null) => Promise<void>;
  initializeWorkspace: () => Promise<void>;
  resetWorkspace: () => void;
};

// ignore stale loads
let workspaceGeneration = 0;

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  currentWorkspace: null,
  preferredWorkspaceId: null,
  isLoading: false,
  isInitialized: false,
  hasError: false,

  setCurrentWorkspace: (workspace) => {
    set({ currentWorkspace: workspace });
    const workspaceId = workspace?.id ?? null;
    get().savePreferredWorkspace(workspaceId);
  },

  setPreferredWorkspaceId: (id) => {
    set({ preferredWorkspaceId: id });
  },

  resetWorkspace: () => {
    workspaceGeneration += 1;
    set({
      currentWorkspace: null,
      preferredWorkspaceId: null,
      isLoading: false,
      isInitialized: false,
      hasError: false,
    });
  },

  loadPreferredWorkspace: async () => {
    try {
      set({ isLoading: true });
      const preferredId = await workspaceService.getPreferredWorkspace();
      set({ preferredWorkspaceId: preferredId, isLoading: false });
    } catch (error) {
      if (import.meta.env.DEV) console.error('Failed to load preferred workspace:', error);
      set({ isLoading: false });
      throw error;
    }
  },

  savePreferredWorkspace: async (workspaceId) => {
    try {
      await workspaceService.setPreferredWorkspace(workspaceId);
      set({ preferredWorkspaceId: workspaceId });
    } catch (error) {
      if (import.meta.env.DEV) console.error('Failed to save preferred workspace:', error);
    }
  },

  initializeWorkspace: async () => {
    if (get().isInitialized || get().isLoading) return;
    const generation = workspaceGeneration;

    try {
      set({ isLoading: true, hasError: false });
      const [preferredId, workspaces] = await Promise.all([
        workspaceService.getPreferredWorkspace(),
        workspaceService.getUserWorkspaces(),
      ]);
      if (generation !== workspaceGeneration) return;

      const currentId = get().currentWorkspace?.id;
      const workspace = workspaces.find(w => w.id === currentId)
        ?? workspaces.find(w => w.id === preferredId)
        ?? workspaces.find(w => w.is_default)
        ?? await workspaceService.getDefaultWorkspace();
      if (generation !== workspaceGeneration) return;

      set({
        preferredWorkspaceId: preferredId,
        currentWorkspace: workspace,
        isLoading: false,
        isInitialized: true,
        hasError: false,
      });
    } catch (error) {
      if (generation !== workspaceGeneration) return;
      if (import.meta.env.DEV) console.error('Failed to initialize workspace:', error);
      set({ isLoading: false, isInitialized: false, hasError: true });
    }
  },
}));
