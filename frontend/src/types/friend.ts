import z from "zod";

export interface Friend {
  id: string;
  username: string;
  isFriend: boolean;
  profilePath: string | null;
  notificationsEnabled?: boolean;
}

export const fetchFriendsSchema = z.array(
  z.object({
    id: z.uuid(),
    username: z.string(),
    isFriend: z.boolean().default(true),
    profilePath: z.string().nullable(),
    notificationsEnabled: z.boolean().optional(),
  }),
);
export interface FriendPreview {
  id: string;
  username: string;
  profilePath: string | null;
  friendStatus: string | null;
}

export const suggestedMatchesSchema = z.array(
  z.object({
    id: z.uuid(),
    username: z.string(),
    profilePath: z.string().nullable(),
    matchReason: z.array(z.enum(["country", "currentStatus"])),
  }),
);

export type SuggestedMatch = z.infer<typeof suggestedMatchesSchema>[number];

export const fetchFriendPreviewSchema = z.object({
  id: z.uuid(),
  username: z.string(),
  profilePath: z.string().nullable(),
  friendStatus: z.string().nullable(),
});

export const fetchFriendPreviewsSchema = z.array(
  z.object({
    id: z.uuid(),
    username: z.string(),
    profilePath: z.string().nullable(),
  }),
);
