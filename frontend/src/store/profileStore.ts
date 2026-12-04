/// <reference types="chrome" />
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
      version: 1,
      storage: createJSONStorage(() => chromeStorageAdapter),
      // Activity sharing is account-wide and comes from the backend. Keep it
      // in the in-memory profile only; persisting it here causes device drift.
      partialize: (state) => ({
        profile: state.profile
          ? ({
              ...state.profile,
              activitySharing: undefined,
            } as unknown as Profile)
          : null,
      }),
      migrate: (persistedState) => {
        const persistedProfile = (
          persistedState as { profile?: Profile | null } | null
        )?.profile;
        if (!persistedProfile) return { profile: null } as ProfileState;
        const profile = { ...persistedProfile } as Partial<Profile>;
        delete profile.activitySharing;
        return { profile: profile as unknown as Profile } as ProfileState;
      },
    },
  ),
);

export function notifyActivitySharingChanged(activitySharing: boolean) {
  if (!hasChromeStorage()) return;
  void chrome.runtime
    .sendMessage({
      type: "ACTIVITY_SHARING_SET",
      activitySharing,
    })
    .catch((error) =>
      console.error("Could not sync activity sharing with background:", error),
    );
}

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
      const syncedProfile = {
        ...parsed.data,
        activitySharing:
          current?.activitySharing ?? parsed.data.activitySharing,
      };
      if (JSON.stringify(current) !== JSON.stringify(syncedProfile)) {
        useProfile.getState().setProfile(syncedProfile);
      }
    } catch (error) {
      console.error("Could not sync profile from extension storage:", error);
    }
  };

  chrome.storage.onChanged.addListener(onChanged);
  const onRuntimeMessage = (message: {
    type?: string;
    activitySharing?: boolean;
  }) => {
    if (
      message.type !== "ACTIVITY_SHARING_SYNC" ||
      typeof message.activitySharing !== "boolean"
    ) {
      return;
    }

    const current = useProfile.getState().profile;
    if (current && current.activitySharing !== message.activitySharing) {
      useProfile.getState().setProfile({
        ...current,
        activitySharing: message.activitySharing,
      });
    }
  };
  chrome.runtime.onMessage.addListener(onRuntimeMessage);
  return () => {
    chrome.storage.onChanged.removeListener(onChanged);
    chrome.runtime.onMessage.removeListener(onRuntimeMessage);
  };
}
