import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAssetPrefix } from "../store/assetPrefixStore";
import { fetchSignedUrl } from "../api/supabase";
import { useQuery } from "@tanstack/react-query";
import type { FriendPresence } from "../types/presence";
import { formatProblemSlug } from "../types/presence";
import { useFriends } from "../hooks/useFriends";
import { useFriendsCanvas } from "../store/friendsCanvasStore";
import { usePresence } from "../store/presenceStore";
import Scrollbar from "./ui/Scrollbar";
import { useUserProfile } from "../hooks/useProfile";
import useProfilePhoto from "../hooks/useProfilePhoto";
import { useMatches } from "../hooks/useMatches";
import { HiSparkles } from "react-icons/hi2";
import type { SuggestedMatch } from "../types/friend";
import { useLobbyNav } from "../store/lobbyNavStore";
import { useProfileForm } from "../store/profileFormStore";

const BG_SVG_WIDTH = 1200;
const BG_SVG_HEIGHT = 800;

const SVG_OUTFITS = [
  { path: "outfits/sweater.svg", width: 109.39, height: 163 },
  { path: "outfits/mug.svg", width: 92, height: 163 },
  { path: "outfits/book.svg", width: 92.49, height: 163 },
  { path: "outfits/beret.svg", width: 109.39, height: 163 },
];

const PROFILE_OFFSET_X = 12;
const PROFILE_OFFSET_Y = 16;
const PROFILE_WIDTH = 68;
const PROFILE_HEIGHT = 65;

const STATUS_PHRASES: Record<string, string> = {
  Undergrad: "Fellow undergrad",
  "Master's": "Also in Master's",
  PhD: "Fellow PhD",
  Working: "Also working",
};

interface MatchInfo {
  reasons: SuggestedMatch["matchReason"];
  countryCode: string | null;
  currentStatus: string | null;
  onOpen: () => void;
}

function MatchLabel({
  match,
  assetPrefix,
}: {
  match: MatchInfo;
  assetPrefix: string;
}) {
  const sameCountry = match.reasons.includes("country") && match.countryCode;
  const sameStatus =
    match.reasons.includes("currentStatus") && match.currentStatus;
  const statusText = sameStatus
    ? (STATUS_PHRASES[match.currentStatus!] ?? "Same status")
    : null;

  // Plain inline content (no flex) so the label measures and slides exactly
  // like a normal friend's text bubble.
  const text = sameCountry
    ? statusText
      ? `· ${statusText}`
      : "Same country"
    : statusText;

  return (
    <>
      {sameCountry && (
        <img
          src={assetPrefix + `flags/${match.countryCode}.svg`}
          alt=""
          className="inline-block h-2.5 w-auto max-w-none align-middle rounded-[1px] mr-1 -mt-px"
          draggable={false}
        />
      )}
      {text}
    </>
  );
}

function Friend({
  id,
  username,
  profilePath,
  presence,
  match,
  assetPrefix,
  scale,
}: {
  id: string;
  username: string;
  profilePath: string | null;
  presence?: FriendPresence;
  match?: MatchInfo;
  assetPrefix: string;
  scale: number;
}) {
  const { data: signedUrl } = useQuery({
    queryKey: [id],
    queryFn: async () => {
      if (!profilePath) {
        return null;
      }
      return await fetchSignedUrl(profilePath);
    },
    enabled: id != "self",
    staleTime: 55 * 1000,
  });
  const ownProfileUrl = useProfilePhoto(profilePath, id != "self");

  const outfitIdx = useMemo(() => {
    return Math.floor(Math.random() * 4);
  }, []);

  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [slideDistance, setSlideDistance] = useState(0);
  const [duration, setDuration] = useState(5);
  const [isHovered, setIsHovered] = useState(false);
  const presenceLabel = presence?.leetcodeProblem
    ? formatProblemSlug(presence.leetcodeProblem)
    : presence?.status === "online"
      ? "Browsing LeetCode"
      : presence?.status === "offline" && presence.lastSeen
        ? `Last seen ${formatRelativeTime(presence.lastSeen)}`
        : presence?.status === "offline"
          ? "Offline"
          : "Online";

  // Measures how far the label must slide left so its end lines up with the
  // bubble's right padding. Uses unrounded widths (getBoundingClientRect)
  // since offsetWidth rounds and can leave the last pixels clipped.
  const calculateSlide = () => {
    const container = containerRef.current;
    const textElement = textRef.current;
    if (!container || !textElement) return;

    const style = window.getComputedStyle(container);
    const paddingX =
      parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const borderX =
      parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);

    const visibleWidth =
      container.getBoundingClientRect().width - borderX - paddingX;
    const textWidth = textElement.getBoundingClientRect().width;
    const travelDistance =
      textWidth > visibleWidth ? visibleWidth - textWidth : 0;

    setSlideDistance(travelDistance);
    setDuration((-1 * travelDistance) / 40);
  };

  useEffect(() => {
    const container = containerRef.current;
    const textElement = textRef.current;
    if (!container || !textElement) return;

    const observer = new ResizeObserver(calculateSlide);
    observer.observe(container);
    observer.observe(textElement);

    return () => {
      observer.disconnect();
    };
  }, []);

  // Re-measure whenever the bubble's text changes.
  const labelKey = match
    ? `${match.reasons.join(",")}|${match.countryCode}|${match.currentStatus}`
    : presenceLabel;
  useEffect(() => {
    calculateSlide();
  }, [labelKey]);

  return (
    <div className="flex flex-col justify-center items-center relative">
      <div
        className="absolute bottom-[100%] left-0 flex justify-center items-center mb-2"
        style={{
          width: PROFILE_WIDTH * scale, // centered with the profile picture
          transform: `translate(${PROFILE_OFFSET_X * scale}px, ${PROFILE_OFFSET_Y * scale}px)`,
        }}
      >
        <div
          ref={containerRef}
          className={`max-w-24 overflow-x-clip overflow-y-visible text-[11px] leading-6 whitespace-nowrap px-2.5 text-white rounded-lg shadow-md after:content-[''] after:absolute after:top-full after:left-1/2 after:-translate-x-1/2 after:border-[5px] after:border-transparent ${match ? "bg-clay after:border-t-clay" : "bg-green-600 after:border-t-green-600"}`}
        >
          <motion.span
            ref={textRef}
            style={{
              display: "inline-block",
              whiteSpace: "nowrap",
            }}
            initial={{ x: 0 }}
            animate={{ x: isHovered ? slideDistance : 0 }}
            transition={
              isHovered
                ? {
                    duration: duration,
                    ease: "linear",
                  }
                : {
                    type: "spring",
                    stiffness: 300,
                    damping: 50,
                    velocity: 50,
                  }
            }
            onHoverStart={() => {
              calculateSlide();
              setIsHovered(true);
            }}
            onHoverEnd={() => setIsHovered(false)}
          >
            {match ? (
              <MatchLabel match={match} assetPrefix={assetPrefix} />
            ) : (
              presenceLabel
            )}
          </motion.span>
        </div>
      </div>
      <img
        src={
          id == "self" && ownProfileUrl
            ? ownProfileUrl
            : signedUrl
              ? signedUrl
              : assetPrefix + "defaultProfile.svg"
        }
        alt={username}
        className={`object-cover select-none absolute top-0 left-0 bg-white rounded-full ${match ? "border-2 border-dashed border-clay" : "border-1 border-[#3D2110]"}`}
        style={{
          width: PROFILE_WIDTH * scale,
          height: PROFILE_HEIGHT * scale,
          transform: `translate(${PROFILE_OFFSET_X * scale}px, ${PROFILE_OFFSET_Y * scale}px)`,
        }}
        draggable={false}
      />

      <img
        src={assetPrefix + SVG_OUTFITS[outfitIdx].path}
        id="sweater"
        alt="sweater covering profile photo"
        className="object-cover select-none z-10"
        style={{
          width: SVG_OUTFITS[outfitIdx].width * scale,
          height: SVG_OUTFITS[outfitIdx].height * scale,
        }}
        draggable={false}
      />
      <div className="absolute top-[100%] flex items-center gap-1 text-[12px] text-white font-semibold text-nowrap">
        {username}
        {match && (
          <button
            onClick={match.onOpen}
            title="Suggested match: view in Friends"
            aria-label={`Suggested match ${username}: view in Friends`}
            className="relative z-20 flex justify-center items-center w-4 h-4 rounded-full bg-cream text-clay border border-clay shadow-sm hover:bg-clay hover:text-cream cursor-pointer transition-colors"
          >
            <HiSparkles size={10} />
          </button>
        )}
      </div>
    </div>
  );
}

export default function FriendsCanvas() {
  const assetPrefix = useAssetPrefix((state) => state.assetPrefix);
  const containerRef = useRef(null);
  const [scale, setScale] = useState(1);
  const profile = useUserProfile();

  const matchesEnabled = useLobbyNav((state) => state.matchesEnabled);
  const toggleMatches = useLobbyNav((state) => state.toggleMatches);
  const selfActivity = usePresence((state) => state.selfActivity);
  const activitySharing = profile?.activitySharing !== false;
  const canMatch = profile?.matchingPreference === "everyone";
  const overlayOpen = useLobbyNav((state) => state.page !== null);
  const profileFormOpen = useProfileForm(
    (state) => state.showModal || state.showNotificationsModal,
  );
  const showMatchesToggle = canMatch && !overlayOpen && !profileFormOpen;
  const matchesActive = matchesEnabled && canMatch && activitySharing;
  // Matches are based on country and status, so with neither set there is nothing to match on
  const missingMatchFields =
    !!profile && !profile.countryCode && !profile.currentStatus;
  const matches = useMatches(matchesActive && !missingMatchFields);
  const openMatches = useLobbyNav((state) => state.openMatches);
  const presenceFriends = usePresence((state) => state.friends);

  const friends = useFriends();
  const addUser = useFriendsCanvas((state) => state.addFriend);
  const removeUser = useFriendsCanvas((state) => state.removeFriend);
  const syncMatches = useFriendsCanvas((state) => state.syncMatches);
  const worldPositions = useFriendsCanvas((state) => state.worldPositions);
  const presenceById = new Map(
    presenceFriends.map((presence) => [presence.uid, presence]),
  );
  // A match who has since become a friend is drawn as a friend instead.
  const matchById = new Map(
    (matchesActive ? (matches.data ?? []) : [])
      .filter((match) => !Object.hasOwn(friends, match.id))
      .map((match) => [match.id, match]),
  );
  const matchIdsKey = [...matchById.keys()].join(",");

  useEffect(() => {
    syncMatches(matchIdsKey ? matchIdsKey.split(",") : []);
  }, [matchIdsKey, syncMatches]);

  // sanity check to ensure worldPositions, friends and matches agree
  const displayData = worldPositions.filter(
    ([uid]) =>
      (uid === "self" && activitySharing) ||
      matchById.has(uid) ||
      (Object.hasOwn(friends, uid) &&
        presenceById.get(uid)?.status !== undefined &&
        presenceById.get(uid)?.status !== "offline"),
  );

  const matchesHint =
    matchesEnabled && canMatch && !activitySharing
      ? "Turn on activity sharing in Settings to participate in suggested matches."
      : !matchesActive
        ? null
        : missingMatchFields
          ? "Add your country or current status on your Profile to get matches."
          : matches.isLoading
            ? "Finding matches…"
            : matches.isError
              ? "Could not load matches."
              : matchById.size === 0
                ? "No matches right now."
                : null;

  useEffect(() => {
    if (profile && activitySharing && selfActivity.onLeetcode) {
      addUser("self");
    } else {
      removeUser("self");
    }
  }, [profile, activitySharing, selfActivity.onLeetcode, addUser, removeUser]);

  useEffect(() => {
    const target = containerRef.current;
    if (!target) return;

    const observer = new ResizeObserver((entries) => {
      if (!entries || entries.length === 0) return;
      const { width, height } = entries[0].contentRect;

      let scale = 1;
      if (width / BG_SVG_WIDTH > height / BG_SVG_HEIGHT) {
        scale = width / BG_SVG_WIDTH;
      } else {
        scale = height / BG_SVG_HEIGHT;
      }

      setScale(scale);
    });

    observer.observe(target);

    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <div className="absolute inset-0">
      {showMatchesToggle && (
        <div className="absolute z-20 top-2 left-2 flex flex-col items-start gap-1">
          <button
            onClick={() => {
              const turningOn = !matchesEnabled;
              toggleMatches();
              if (turningOn && activitySharing) {
                void matches.refetch();
              }
            }}
            aria-pressed={matchesEnabled}
            className={`flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-semibold cursor-pointer transition-colors ${matchesEnabled ? "bg-clay text-cream border-clay" : "bg-cream text-clay border-clay hover:bg-clay hover:text-cream"}`}
          >
            <HiSparkles size={11} />
            Suggest Matches: {matchesEnabled ? "On" : "Off"}
          </button>
          {matchesHint && (
            <span
              className={`block max-w-52 whitespace-normal break-words rounded-lg border border-ink/10 bg-cream-accent px-2 py-1 text-[10px] leading-relaxed shadow-sm ${matches.isError ? "text-red-600" : "text-ink-muted"}`}
            >
              {matchesHint}
            </span>
          )}
        </div>
      )}
      {/* Actual scrollable world */}
      <div
        ref={containerRef}
        className="absolute inset-0 flex justify-start items-center overflow-hidden"
      >
        {displayData.map(([uid, position]) => (
          <div
            key={uid}
            className="absolute flex justify-center items-center"
            style={{
              transform: `translate(${position[0] * scale}px, ${position[1] * scale}px)`,
            }}
          >
            {matchById.has(uid) ? (
              <Friend
                assetPrefix={assetPrefix}
                id={uid}
                username={matchById.get(uid)!.username}
                profilePath={matchById.get(uid)!.profilePath}
                match={{
                  reasons: matchById.get(uid)!.matchReason,
                  countryCode: profile?.countryCode ?? null,
                  currentStatus: profile?.currentStatus ?? null,
                  onOpen: openMatches,
                }}
                scale={scale}
              />
            ) : uid != "self" ? (
              <Friend
                assetPrefix={assetPrefix}
                id={friends[uid].id}
                username={friends[uid].username}
                profilePath={friends[uid].profilePath}
                presence={presenceById.get(uid)}
                scale={scale}
              />
            ) : profile ? (
              <Friend
                assetPrefix={assetPrefix}
                id="self"
                username={profile.username}
                profilePath={profile.profilePath}
                presence={{
                  uid: "self",
                  username: profile.username,
                  profilePath: profile.profilePath,
                  status: selfActivity.leetcodeProblem ? "solving" : "online",
                  leetcodeProblem: selfActivity.leetcodeProblem,
                  lastSeen: null,
                }}
                scale={scale}
              />
            ) : (
              <></>
            )}
          </div>
        ))}
      </div>

      {/* Custom scrollbar */}
      <Scrollbar containerRef={containerRef} />
    </div>
  );
}

function formatRelativeTime(iso: string) {
  const elapsed = Math.max(0, Date.now() - new Date(iso).getTime());
  if (!Number.isFinite(elapsed)) return "some time ago";
  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}
