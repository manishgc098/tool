import { create } from 'zustand';
import type { Page, FilterSettings } from '@/types';

interface DocumentState {
  pages: Page[];
  activePageId: string | null;
  title: string;
  filterSettings: FilterSettings;
  addPage: (page: Page) => void;
  removePage: (id: string) => void;
  setActivePage: (id: string) => void;
  updatePage: (id: string, updates: Partial<Page>) => void;
  setTitle: (title: string) => void;
  updateFilters: (filters: Partial<FilterSettings>) => void;
  reorderPages: (fromIndex: number, toIndex: number) => void;
  clearAll: () => void;
}

const defaultFilters: FilterSettings = {
  brightness: 0,
  contrast: 0,
  grayscale: false,
  magicColor: true,
  invert: false,
  blackWhite: false,
  original: false,
  lighten: false,
};

export const useDocumentStore = create<DocumentState>((set) => ({
  pages: [],
  activePageId: null,
  title: 'Untitled Document',
  filterSettings: { ...defaultFilters },

  addPage: (page) =>
    set((state) => ({
      pages: [...state.pages, page],
      activePageId: page.id,
    })),

  removePage: (id) =>
    set((state) => {
      const pages = state.pages.filter((p) => p.id !== id);
      return {
        pages,
        activePageId:
          state.activePageId === id
            ? pages[pages.length - 1]?.id ?? null
            : state.activePageId,
      };
    }),

  setActivePage: (id) => set({ activePageId: id }),

  updatePage: (id, updates) =>
    set((state) => ({
      pages: state.pages.map((p) => (p.id === id ? { ...p, ...updates } : p)),
    })),

  setTitle: (title) => set({ title }),

  updateFilters: (filters) =>
    set((state) => ({
      filterSettings: { ...state.filterSettings, ...filters },
    })),

  reorderPages: (fromIndex, toIndex) =>
    set((state) => {
      const pages = [...state.pages];
      const [moved] = pages.splice(fromIndex, 1);
      pages.splice(toIndex, 0, moved);
      return { pages };
    }),

  clearAll: () =>
    set({ pages: [], activePageId: null, title: 'Untitled Document', filterSettings: { ...defaultFilters } }),
}));
