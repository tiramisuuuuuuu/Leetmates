import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../api/apiHelper";
import { fetchFriendsSchema, type Friend } from "../types/friend";
import { useFriendsCanvas } from "../store/friendsCanvasStore";
import { usePresence } from "../store/presenceStore";

export function useFriends() {
  const syncFriends = useFriendsCanvas((state) => state.syncFriends);
  const presenceFriends = usePresence((state) => state.friends);

  const { data: friends } = useQuery({
    queryKey: ["friends_list"],
    queryFn: async () => {
      try {
        const response = await apiFetch("/friends");
        const body = await response.json();
        const parsed = fetchFriendsSchema.safeParse(body);

        if (!parsed.success) {
          console.log("Error ", parsed.error.issues);
          throw "Zod Error";
        }

        const friendsDict: Record<string, Friend> = {};
        for (const friend of parsed.data) {
          friendsDict[friend.id] = friend;
        }
        return friendsDict;
      } catch (err) {
        console.error("Failed to fetch profile: ", err);
        return {};
      }
    },
    staleTime: Infinity,
  });

  useEffect(() => {
    syncFriends(
      presenceFriends
        .filter((friend) => friend.status !== "offline")
        .map((friend) => friend.uid),
    );
  }, [syncFriends, presenceFriends]);

  return friends ?? {};
}
