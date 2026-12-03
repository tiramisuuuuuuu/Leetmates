import { useEffect } from "react";
import { useProfile } from "../store/profileStore";
import { apiFetch } from "../api/apiHelper";
import { fetchProfileSchema } from "../types/profile";
import { useProfileForm } from "../store/profileFormStore";
import { useAuth } from "../store/authStore";

export function useUserProfile() {
  const profile = useProfile((state) => state.profile);
  const isLoggedIn = useAuth((state) => state.session !== null);

  useEffect(() => {
    async function fetchProfile() {
      try {
        const response = await apiFetch("/users");
        const body = await response.json();
        const parsed = fetchProfileSchema.safeParse(body);

        if (!parsed.success) {
          console.log("Error ", parsed.error.issues);
          throw "Zod Error";
        }

        useProfile.getState().setProfile(parsed.data);
      } catch (err) {
        console.error("Failed to fetch profile: ", err);
      }
    }

    if (!profile) {
      if (isLoggedIn) {
        fetchProfile();
      }
    } else {
      useProfileForm.getState().initForm(profile);
    }
  }, [profile, isLoggedIn]);

  return profile;
}
