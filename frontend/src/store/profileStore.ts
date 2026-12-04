import { create } from "zustand";
import type { Profile } from "../types/profile";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  chromeStorageAdapter,
  hasChromeStorage,
  PROFILE_STORAGE_KEY,
} from "../api/chromeStorage";
import { fetchProfileSchema } from "../types/profile";

interface ProfileState {
  profile: Profile | null;
  setProfile: (profile: Profile) => void;
  clearProfile: () => void;
}

export const useProfile = create<ProfileState>()(
  persist(
    (set) => ({
      profile: null,
      setProfile: (profile: Profile) =>
        set({
          profile,
        }),
      clearProfile: () =>
        set({
          profile: null,
        }),
    }),
    {
      name: PROFILE_STORAGE_KEY,
      storage: createJSONStorage(() => chromeStorageAdapter),
    },
  ),
);

export function initProfileSync() {
  if (!hasChromeStorage()) return () => {};

  const onChanged = (
    changes: { [key: string]: chrome.storage.StorageChange },
    areaName: string,
  ) => {
    if (areaName !== "local" || !changes[PROFILE_STORAGE_KEY]) return;

    const raw = changes[PROFILE_STORAGE_KEY].newValue as string | undefined;
    if (!raw) {
      if (useProfile.getState().profile !== null) {
        useProfile.getState().clearProfile();
      }
      return;
    }

    try {
      const persisted = JSON.parse(raw) as {
        state?: { profile?: unknown };
      };
      const next = persisted.state?.profile;
      if (next === null) {
        if (useProfile.getState().profile !== null) {
          useProfile.getState().clearProfile();
        }
        return;
      }

      const parsed = fetchProfileSchema.safeParse(next);
      if (!parsed.success) return;

      const current = useProfile.getState().profile;
      if (JSON.stringify(current) !== JSON.stringify(parsed.data)) {
        useProfile.getState().setProfile(parsed.data);
      }
    } catch (error) {
      console.error("Could not sync profile from extension storage:", error);
    }
  };

  chrome.storage.onChanged.addListener(onChanged);
  return () => chrome.storage.onChanged.removeListener(onChanged);
}
