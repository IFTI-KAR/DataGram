import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Dataset, DomainSlug } from '../types/dataset';

export interface SavedFolder {
  id: string;
  name: string;
  createdAt: string;
}

export interface SavedItemMeta {
  dataset: Dataset;
  folderId: string;
  note: string;
  customTags: string[];
  savedAt: string;
}

export interface ExploredEntry {
  dataset: Dataset;
  exploredAt: string;
}

interface UserLibraryState {
  theme: 'light' | 'dark';
  likedIds: string[];
  savedItems: Record<string, SavedItemMeta>;
  folders: SavedFolder[];
  followedDomains: DomainSlug[];
  compareQueue: Dataset[];
  exploredHistory: ExploredEntry[];
  digestFrequency: 'daily' | 'weekly';

  toggleTheme: () => void;
  setTheme: (theme: 'light' | 'dark') => void;
  toggleLike: (datasetId: string) => void;
  saveDataset: (dataset: Dataset, folderId?: string) => void;
  unsaveDataset: (datasetId: string) => void;
  moveDatasetToFolder: (datasetId: string, folderId: string) => void;
  updateDatasetNote: (datasetId: string, note: string, customTags?: string[]) => void;
  createFolder: (name: string) => SavedFolder;
  deleteFolder: (folderId: string) => void;
  toggleFollowDomain: (slug: DomainSlug) => void;
  toggleCompareDataset: (dataset: Dataset) => void;
  addToCompare: (dataset: Dataset) => void;
  removeFromCompare: (datasetId: string) => void;
  clearCompare: () => void;
  recordExplored: (dataset: Dataset) => void;
  setDigestFrequency: (freq: 'daily' | 'weekly') => void;
}

const DEFAULT_FOLDERS: SavedFolder[] = [
  { id: 'default', name: 'All Saved', createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'benchmarks', name: 'Benchmarks', createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'training', name: 'Fine-Tuning', createdAt: '2026-01-01T00:00:00.000Z' },
];

export const useLibraryStore = create<UserLibraryState>()(
  persist(
    (set, get) => ({
      theme: 'dark',
      likedIds: [],
      savedItems: {},
      folders: DEFAULT_FOLDERS,
      followedDomains: ['llm-nlp', 'computer-vision', 'tabular-ml', 'medical-bio'],
      compareQueue: [],
      exploredHistory: [],
      digestFrequency: 'weekly',

      toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),

      setTheme: (theme) => set({ theme }),

      toggleLike: (datasetId) =>
        set((s) => {
          const exists = s.likedIds.includes(datasetId);
          return {
            likedIds: exists
              ? s.likedIds.filter((id) => id !== datasetId)
              : [...s.likedIds, datasetId],
          };
        }),

      saveDataset: (dataset, folderId = 'default') =>
        set((s) => ({
          savedItems: {
            ...s.savedItems,
            [dataset.id]: {
              dataset,
              folderId,
              note: s.savedItems[dataset.id]?.note ?? '',
              customTags: s.savedItems[dataset.id]?.customTags ?? [],
              savedAt: new Date().toISOString(),
            },
          },
        })),

      unsaveDataset: (datasetId) =>
        set((s) => {
          const next = { ...s.savedItems };
          delete next[datasetId];
          return { savedItems: next };
        }),

      moveDatasetToFolder: (datasetId, folderId) =>
        set((s) => {
          const current = s.savedItems[datasetId];
          if (!current) return s;
          return {
            savedItems: {
              ...s.savedItems,
              [datasetId]: { ...current, folderId },
            },
          };
        }),

      updateDatasetNote: (datasetId, note, customTags) =>
        set((s) => {
          const current = s.savedItems[datasetId];
          if (!current) return s;
          return {
            savedItems: {
              ...s.savedItems,
              [datasetId]: {
                ...current,
                note,
                customTags: customTags ?? current.customTags,
              },
            },
          };
        }),

      createFolder: (name) => {
        const folder: SavedFolder = {
          id: `folder-${Date.now().toString(36)}`,
          name: name.trim() || 'Untitled Folder',
          createdAt: new Date().toISOString(),
        };
        set((s) => ({ folders: [...s.folders, folder] }));
        return folder;
      },

      deleteFolder: (folderId) => {
        if (folderId === 'default') return;
        set((s) => {
          const updatedItems: Record<string, SavedItemMeta> = {};
          for (const [id, item] of Object.entries(s.savedItems)) {
            updatedItems[id] = item.folderId === folderId ? { ...item, folderId: 'default' } : item;
          }
          return {
            folders: s.folders.filter((f) => f.id !== folderId),
            savedItems: updatedItems,
          };
        });
      },

      toggleFollowDomain: (slug) =>
        set((s) => {
          const exists = s.followedDomains.includes(slug);
          return {
            followedDomains: exists
              ? s.followedDomains.filter((d) => d !== slug)
              : [...s.followedDomains, slug],
          };
        }),

      toggleCompareDataset: (dataset) => {
        const exists = get().compareQueue.some((d) => d.id === dataset.id);
        if (exists) {
          get().removeFromCompare(dataset.id);
        } else {
          get().addToCompare(dataset);
        }
      },

      addToCompare: (dataset) =>
        set((s) => {
          if (s.compareQueue.some((d) => d.id === dataset.id)) return s;
          if (s.compareQueue.length >= 15) return s;
          return { compareQueue: [...s.compareQueue, dataset] };
        }),

      removeFromCompare: (datasetId) =>
        set((s) => ({
          compareQueue: s.compareQueue.filter((d) => d.id !== datasetId),
        })),

      clearCompare: () => set({ compareQueue: [] }),

      recordExplored: (dataset) =>
        set((s) => {
          const filtered = s.exploredHistory.filter((e) => e.dataset.id !== dataset.id);
          return {
            exploredHistory: [{ dataset, exploredAt: new Date().toISOString() }, ...filtered].slice(
              0,
              60
            ),
          };
        }),

      setDigestFrequency: (digestFrequency) => set({ digestFrequency }),
    }),
    {
      name: 'datagram-user-library-v1',
    }
  )
);
