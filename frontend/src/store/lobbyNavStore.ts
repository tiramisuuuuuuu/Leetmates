import { create } from "zustand";

export type LobbyPage = "friends" | "profile" | "settings";

interface LobbyNavState {
  page: LobbyPage | null;
  showMatchesOnOpen: boolean;
  matchesEnabled: boolean;
  openPage: (page: LobbyPage | null) => void;
  openMatches: () => void;
  clearShowMatches: () => void;
  toggleMatches: () => void;
}

export const useLobbyNav = create<LobbyNavState>()((set) => ({
  page: null,
  showMatchesOnOpen: false,
  matchesEnabled: false,
  openPage: (page) => set({ page, showMatchesOnOpen: false }),
  openMatches: () =>
    set({ page: "friends", showMatchesOnOpen: true, matchesEnabled: true }),
  clearShowMatches: () => set({ showMatchesOnOpen: false }),
  toggleMatches: () =>
    set((state) => ({ matchesEnabled: !state.matchesEnabled })),
}));
