import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../api/apiHelper";
import { suggestedMatchesSchema } from "../types/friend";
import { useProfile } from "../store/profileStore";

export function useMatches(enabled: boolean) {
  const countryCode = useProfile((state) => state.profile?.countryCode);
  const currentStatus = useProfile((state) => state.profile?.currentStatus);
  const matchingPreference = useProfile(
    (state) => state.profile?.matchingPreference,
  );
  const activitySharing = useProfile(
    (state) => state.profile?.activitySharing,
  );

  return useQuery({
    queryKey: [
      "friend_matches",
      countryCode,
      currentStatus,
      matchingPreference,
      activitySharing,
    ],
    enabled,
    queryFn: async () => {
      const response = await apiFetch("/friends/matches");
      if (!response.ok) throw new Error(await response.text());
      const parsed = suggestedMatchesSchema.safeParse(await response.json());
      if (!parsed.success) throw new Error("Invalid matches response");
      return parsed.data;
    },
    staleTime: 60_000,
  });
}
