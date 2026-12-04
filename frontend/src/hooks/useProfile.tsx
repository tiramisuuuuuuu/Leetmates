import { useEffect } from "react";
import {
  notifyActivitySharingChanged,
  useProfile,
} from "../store/profileStore";
import { apiFetch } from "../api/apiHelper";
import { fetchProfileSchema } from "../types/profile";
import { useProfileForm } from "../store/profileFormStore";
import { useAuth } from "../store/authStore";

let loadedUserId: string | null = null;
let inFlight: { userId: string; promise: Promise<void> } | null = null;

function fetchProfileForUser(userId: string) {
  if (loadedUserId === userId) return Promise.resolve();
  if (inFlight?.userId === userId) return inFlight.promise;

  const promise = (async () => {
    try {
      const response = await apiFetch("/users");
      if (!response.ok) throw new Error("Could not fetch profile");
      const parsed = fetchProfileSchema.safeParse(await response.json());
      if (!parsed.success) throw new Error("Invalid profile response");
      if (useAuth.getState().session?.user.id !== userId) return;

      useProfile.getState().setProfile(parsed.data);
      notifyActivitySharingChanged(parsed.data.activitySharing);
      loadedUserId = userId;
    } catch (error) {
      console.error("Failed to fetch profile:", error);
    }
  })().finally(() => {
    if (inFlight?.userId === userId) inFlight = null;
  });

  inFlight = { userId, promise };
  return promise;
}

export function useUserProfile() {
  const profile = useProfile((state) => state.profile);
  const session = useAuth((state) => state.session);
  const userId = session?.user.id ?? null;

  useEffect(() => {
    if (!userId) {
      loadedUserId = null;
      return;
    }
    void fetchProfileForUser(userId);
  }, [userId]);

  useEffect(() => {
    if (profile) useProfileForm.getState().initForm(profile);
  }, [profile]);

  return profile;
}
