import { create } from "zustand";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../api/supabase";
import { AUTH_STORAGE_KEY, hasChromeStorage } from "../api/chromeStorage";
import { useProfileForm } from "./profileFormStore";
import { useProfile } from "./profileStore";
import { syncLoginWithNotifications } from "../api/enableNotifications";

let signOutCleanupDone = false;

async function clearSignedOutState() {
  if (signOutCleanupDone) return;
  signOutCleanupDone = true;

  // Clear user-scoped UI state immediately; notification sync is best effort
  // when the sign-out originated in another extension context.
  useProfileForm.getState().setShowModal(false);
  useProfileForm.getState().clearForm();
  useProfile.getState().clearProfile();
  await syncLoginWithNotifications(false);
}

interface AuthState {
  session: Session | null;
  loading: boolean;
  setSession: (session: Session | null) => void;
  signOut: () => Promise<void>;
}

export const useAuth = create<AuthState>()((set) => ({
  session: null,
  loading: true,
  setSession: (newSession: Session | null) => {
    const hadSession = useAuth.getState().session !== null;
    if (newSession) signOutCleanupDone = false;
    set({ session: newSession, loading: false });
    if (!newSession && hadSession) void clearSignedOutState();
  },
  signOut: async () => {
    // Run before invalidating auth so the backend request can use the session.
    await clearSignedOutState();
    await supabase.auth.signOut();
    useAuth.getState().setSession(null);
  },
}));

// Restores any persisted session, then keeps the store in sync with Supabase.
export function initAuth() {
  supabase.auth.getSession().then(({ data }) => {
    useAuth.getState().setSession(data.session);
  });

  const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
    useAuth.getState().setSession(newSession);
  });

  // handles edge case: monitors if the chrome storage deletes the auth tokens,
  // such as when user logs out in another instance of the ext. in another tab
  const onStorageChanged = (
    changes: { [key: string]: chrome.storage.StorageChange },
    areaName: string,
  ) => {
    if (areaName !== "local" || !changes[AUTH_STORAGE_KEY]) return;

    const newValue = changes[AUTH_STORAGE_KEY].newValue as string | undefined;
    if (!newValue) {
      supabase.auth.signOut({ scope: "local" });
      return;
    }

    const stored = JSON.parse(newValue);
    supabase.auth.setSession({
      access_token: stored.access_token,
      refresh_token: stored.refresh_token,
    });
  };

  if (hasChromeStorage()) {
    chrome.storage.onChanged.addListener(onStorageChanged);
  }

  return () => {
    data.subscription.unsubscribe();
    if (hasChromeStorage()) {
      chrome.storage.onChanged.removeListener(onStorageChanged);
    }
  };
}
