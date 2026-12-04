import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CiInboxIn } from "react-icons/ci";
import { IoIosAdd, IoIosArrowBack } from "react-icons/io";
import { IoClose, IoMoonOutline } from "react-icons/io5";
import { MdOutlineNotificationsActive, MdPersonAdd } from "react-icons/md";
import { TbDotsVertical } from "react-icons/tb";
import { HiSparkles } from "react-icons/hi2";
import { useLobbyNav } from "../../store/lobbyNavStore";
import { fetchSignedUrl } from "../../api/supabase";
import { useAssetPrefix } from "../../store/assetPrefixStore";
import { useDarkMode } from "../../store/darkModeStore";
import { usePresence } from "../../store/presenceStore";
import { useToast } from "../../store/toastStore";
import { useFriends } from "../../hooks/useFriends";
import { useMatches } from "../../hooks/useMatches";
import { apiFetch } from "../../api/apiHelper";
import { useFriendsCanvas } from "../../store/friendsCanvasStore";
import { fetchFriendPreviewsSchema } from "../../types/friend";
import { useUserProfile } from "../../hooks/useProfile";
import type { Friend } from "../../types/friend";
import {
  formatProblemSlug,
  type FriendPresence,
  type PresenceStatus,
} from "../../types/presence";
import type { Friend as FriendData, SuggestedMatch } from "../../types/friend";
import AddFriend from "./AddFriend";
import IncomingRequests from "./IncomingRequests";
import ConfirmationPopup from "../ui/ConfirmationPopup";
import Modal from "../ui/Modal";
import Menu, { SpeechTriangle } from "../ui/Menu";

type FriendAction = { kind: "remove" | "report"; friend: Friend };

const STATUS_STYLES: Record<
  PresenceStatus,
  { label: string; dot: string; pill: string; border: string }
> = {
  solving: {
    label: "Solving",
    dot: "bg-emerald-500",
    pill: "bg-emerald-500/15 text-emerald-700",
    border: "border-clay",
  },
  online: {
    label: "Online",
    dot: "bg-amber-400",
    pill: "bg-amber-400/20 text-amber-700",
    border: "border-clay/60",
  },
  offline: {
    label: "Offline",
    dot: "",
    pill: "",
    border: "border-ink/20",
  },
};

const STATUS_ORDER: Record<PresenceStatus, number> = {
  solving: 0,
  online: 1,
  offline: 2,
};

function formatLastSeen(iso: string, now: number) {
  const elapsed = Math.max(0, now - new Date(iso).getTime());
  if (!Number.isFinite(elapsed)) return "time unknown";
  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function FriendRow({
  data,
  presence,
  assetPrefix,
  now,
  onAction,
}: {
  data: Friend;
  presence?: FriendPresence;
  assetPrefix: string;
  now: number;
  onAction: (action: FriendAction) => void;
}) {
  const status = presence?.status ?? "offline";
  const style = STATUS_STYLES[status];
  const { data: signedUrl } = useQuery({
    queryKey: ["profilePhoto", data.profilePath],
    queryFn: () => fetchSignedUrl(data.profilePath!),
    enabled: !!data.profilePath,
    staleTime: 55 * 60 * 1000,
  });

  const [disablePing, setDisablePing] = useState(false);
  const [timerEnd, setTimerEnd] = useState<Date | null>(null);
  const [showTooltip, setShowTooltip] = useState(false);
  const [showActions, setShowActions] = useState(false);
  const actionMenuRef = useRef<HTMLDivElement>(null);
  const showToast = useToast((state) => state.showToast);

  async function handlePingPressed() {
    try {
      setDisablePing(true);
      const response = await apiFetch("/push/ping", {
        method: "POST",
        body: JSON.stringify({ friendUid: data.id }),
      });

      if (!response.ok && response.status !== 429) {
        throw new Error("Error code received");
      }

      const initialTime =
        response.status === 429
          ? ((await response.json())?.timeLeftMs ?? 5 * 60 * 1000)
          : 5 * 60 * 1000;
      setTimerEnd(new Date(Date.now() + initialTime));
      setTimeout(() => {
        setDisablePing(false);
        setShowTooltip(false);
        setTimerEnd(null);
      }, initialTime);

      if (response.status === 429) {
        showToast("error", "Last pinged less than 5 min. ago");
      } else {
        showToast("success", "Successfully pinged friend");
      }
    } catch (error) {
      console.error("Error pinging friend:", error);
      showToast("error", "Failed to ping friend");
      setDisablePing(false);
    }
  }

  return (
    <div className="group relative flex flex-row items-center gap-2 py-2 px-1">
      <div className="relative shrink-0">
        <img
          src={signedUrl ?? assetPrefix + "defaultProfile.svg"}
          alt={data.username}
          className={`h-8 w-8 rounded-full border-2 bg-white object-cover ${style.border} ${status === "offline" ? "opacity-60" : ""}`}
          draggable={false}
        />
        {status !== "offline" && (
          <span
            className={`absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-cream ${style.dot}`}
          />
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col items-start leading-tight">
        <div className="flex max-w-full flex-row items-center gap-1.5">
          <span className="truncate text-[13px] font-semibold text-ink">
            {data.username}
          </span>
          {status !== "offline" && (
            <span
              className={`shrink-0 rounded-full px-1.5 text-[9.5px] font-semibold ${style.pill}`}
            >
              {style.label}
            </span>
          )}
        </div>

        {status === "solving" && presence?.leetcodeProblem ? (
          <div className="max-w-full truncate text-[10.5px] text-ink/60">
            now brewing —{" "}
            <a
              href={`https://leetcode.com/problems/${presence.leetcodeProblem}/`}
              target="_blank"
              rel="noreferrer"
              className="text-clay hover:underline"
            >
              {formatProblemSlug(presence.leetcodeProblem)}
            </a>
          </div>
        ) : status === "online" ? (
          <div className="text-[10.5px] text-ink/60">browsing LeetCode</div>
        ) : (
          <div className="text-[10.5px] text-ink/40">
            {presence?.lastSeen
              ? `last seen ${formatLastSeen(presence.lastSeen, now)}`
              : "last seen unavailable"}
          </div>
        )}
      </div>

      <div className="flex shrink-0 flex-row items-center gap-1">
        {data.isFriend && status === "offline" && data.notificationsEnabled && (
          <button
            aria-label={`Ping ${data.username}`}
            className={`relative flex shrink-0 flex-row items-center gap-1 rounded-full border px-2 py-1 text-[10.5px] font-semibold transition-colors ${!disablePing ? "cursor-pointer border-clay text-clay hover:bg-clay hover:text-cream" : "border-transparent bg-ink/6 text-gray-500"}`}
            onClick={() => !disablePing && handlePingPressed()}
            onMouseEnter={() => disablePing && setShowTooltip(true)}
            onMouseLeave={() => setShowTooltip(false)}
          >
            <MdOutlineNotificationsActive size={12} />
            Ping
            {showTooltip && (
              <Menu position="top">
                <p className="w-14 text-ink">
                  Ping again after{" "}
                  {timerEnd
                    ? Math.max(
                        0,
                        Math.ceil((timerEnd.getTime() - now) / (1000 * 60)),
                      )
                    : "a few"}{" "}
                  min.
                </p>
              </Menu>
            )}
          </button>
        )}

        {!data.isFriend && (
          <button className="flex shrink-0 flex-row items-center gap-1 rounded-full border border-clay px-2 py-1 text-[10.5px] font-semibold text-clay transition-colors hover:bg-clay hover:text-cream">
            <MdPersonAdd size={12} />
            Add
          </button>
        )}

        <div
          ref={actionMenuRef}
          className="relative"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setShowActions(false);
            }
          }}
        >
          <button
            aria-label={`Actions for ${data.username}`}
            aria-expanded={showActions}
            onClick={() => setShowActions((shown) => !shown)}
            className="shrink-0 cursor-pointer text-ink-muted transition-colors hover:text-ink"
          >
            <TbDotsVertical size={15} />
          </button>
          {showActions && (
            <div className="absolute right-0 top-full z-20 mt-1 min-w-28 rounded-md border border-ink/20 bg-cream p-1 shadow-md">
              <SpeechTriangle
                direction="up"
                background="cream"
                borderOpacity={0.2}
                className="right-[2px] bottom-[calc(100%-1px)]"
              />
              <button
                className="block w-full rounded px-2 py-1.5 text-left text-[11px] text-ink hover:bg-ink/10"
                onClick={() => {
                  setShowActions(false);
                  onAction({ kind: "remove", friend: data });
                }}
              >
                Remove friend
              </button>
              <button
                className="block w-full rounded px-2 py-1.5 text-left text-[11px] text-red-700 hover:bg-red-500/10"
                onClick={() => {
                  setShowActions(false);
                  onAction({ kind: "report", friend: data });
                }}
              >
                Report user
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function MatchRow({
  match,
  assetPrefix,
  onSendRequest,
  onDismiss,
}: {
  match: SuggestedMatch;
  assetPrefix: string;
  onSendRequest: (uid: string) => Promise<void>;
  onDismiss: (uid: string) => Promise<void>;
}) {
  const [sending, setSending] = useState(false);
  const { data: signedUrl } = useQuery({
    queryKey: ["profilePhoto", match.profilePath],
    queryFn: () => fetchSignedUrl(match.profilePath!),
    enabled: !!match.profilePath,
    staleTime: 55 * 60 * 1000,
  });
  const reasons = match.matchReason
    .map((reason) => (reason === "country" ? "country" : "current status"))
    .join(" and ");

  async function handleSend() {
    setSending(true);
    try {
      await onSendRequest(match.id);
    } finally {
      setSending(false);
    }
  }

  async function handleDismiss() {
    setSending(true);
    try {
      await onDismiss(match.id);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-row items-center gap-2 py-2 px-1">
      <div className="relative shrink-0">
        <img
          src={signedUrl ?? assetPrefix + "defaultProfile.svg"}
          alt={match.username}
          className="rounded-full w-8 h-8 bg-white object-cover border-2 border-clay/60"
          draggable={false}
        />
        <span
          aria-hidden
          className="absolute -bottom-0.5 -right-0.5 flex justify-center items-center w-3.5 h-3.5 rounded-full bg-clay text-cream border border-cream"
        >
          <HiSparkles size={8} />
        </span>
      </div>
      <div className="flex-1 min-w-0 flex flex-col items-start leading-tight">
        <span className="font-semibold text-[13px] text-ink truncate max-w-full">
          {match.username}
        </span>
        <span className="text-[10.5px] text-ink/50">Same {reasons}</span>
      </div>
      <button
        onClick={handleSend}
        disabled={sending}
        aria-label={`Send friend request to ${match.username}`}
        title="Send friend request"
        className="shrink-0 p-1 rounded-full text-clay hover:bg-clay/10 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-default"
      >
        <MdPersonAdd size={16} />
      </button>
      <button
        onClick={handleDismiss}
        disabled={sending}
        aria-label={`Dismiss suggestion ${match.username}`}
        title="Not interested"
        className="shrink-0 p-1 rounded-full text-ink-muted hover:text-ink hover:bg-ink/10 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-default"
      >
        <IoClose size={16} />
      </button>
    </div>
  );
}

function MenuHeading({ label, count }: { label: string; count: number }) {
  return (
    <div className="flex flex-row items-center gap-2 px-1 pt-3 pb-1">
      <span className="text-[13px] text-clay-dark">{label}</span>
      <span className="text-[11px] text-ink/40">({count})</span>
      <div className="h-px flex-1 bg-ink/15" />
    </div>
  );
}

export default function FriendsList({
  closeModal,
}: {
  closeModal: () => void;
}) {
  const assetPrefix = useAssetPrefix((state) => state.assetPrefix);
  const [modalDisplayed, setModalDisplayed] = useState<
    "add" | "friendRequest" | null
  >(null);
  const [pendingAction, setPendingAction] = useState<FriendAction | null>(null);
  const [actionInProgress, setActionInProgress] = useState(false);
  const connected = usePresence((state) => state.connected);
  const [showConnectingSpinner, setShowConnectingSpinner] = useState(true);
  const presenceFriends = usePresence((state) => state.friends);
  const removeCanvasFriend = useFriendsCanvas((state) => state.removeFriend);
  const friends = useFriends();

  const profile = useUserProfile();
  const canMatch = profile?.matchingPreference === "everyone";
  const activitySharing = profile?.activitySharing !== false;
  const [openedFromMatch] = useState(
    () => useLobbyNav.getState().showMatchesOnOpen,
  );
  const clearShowMatches = useLobbyNav((state) => state.clearShowMatches);
  const matchesEnabled = useLobbyNav((state) => state.matchesEnabled);
  const toggleMatches = useLobbyNav((state) => state.toggleMatches);
  const matchesActive = matchesEnabled && canMatch && activitySharing;
  // Matches are based on country and status, so with neither set there is nothing to match on
  const missingMatchFields =
    !!profile && !profile.countryCode && !profile.currentStatus;
  const matchesQuery = useMatches(matchesActive && !missingMatchFields);
  const matchesSectionRef = useRef<HTMLDivElement>(null);
  const showToast = useToast((state) => state.showToast);

  useEffect(() => {
    clearShowMatches();
  }, [clearShowMatches]);

  useEffect(() => {
    if (openedFromMatch && matchesQuery.data) {
      matchesSectionRef.current?.scrollIntoView({ block: "start" });
    }
  }, [openedFromMatch, matchesQuery.data]);
  const now = useNow();
  const queryClient = useQueryClient();
  const darkMode = useDarkMode((state) => state.darkMode);
  const { data: incomingRequests = [] } = useQuery({
    queryKey: ["incoming_friend_requests"],
    queryFn: async () => {
      const response = await apiFetch("/friends/incoming-requests");
      if (!response.ok) throw new Error("Could not load friend requests");
      const parsed = fetchFriendPreviewsSchema.safeParse(await response.json());
      if (!parsed.success) throw new Error("Invalid friend request response");
      return parsed.data;
    },
    staleTime: 30_000,
  });

  useEffect(() => {
    if (connected) {
      const resetTimer = setTimeout(() => setShowConnectingSpinner(true), 0);
      return () => clearTimeout(resetTimer);
    }
    const timer = setTimeout(() => setShowConnectingSpinner(false), 7_000);
    return () => clearTimeout(timer);
  }, [connected]);

  async function confirmFriendAction() {
    if (!pendingAction || actionInProgress) return;
    setActionInProgress(true);
    try {
      const isRemoval = pendingAction.kind === "remove";
      const response = await apiFetch(
        isRemoval ? "/friends/remove" : "/friends/report",
        {
          method: "POST",
          body: JSON.stringify({ friendUid: pendingAction.friend.id }),
        },
      );
      if (!response.ok) throw new Error(await response.text());
      showToast("success", isRemoval ? "Friend removed" : "Report submitted");
      setPendingAction(null);
      if (isRemoval) {
        removeCanvasFriend(pendingAction.friend.id);
        await queryClient.invalidateQueries({ queryKey: ["friends_list"] });
      }
    } catch (error) {
      console.error("Failed to process friend action:", error);
      showToast(
        "error",
        pendingAction.kind === "remove"
          ? "Could not remove friend"
          : "Could not submit report",
      );
    } finally {
      setActionInProgress(false);
    }
  }

  const presenceById = new Map(
    presenceFriends.map((presence) => [presence.uid, presence]),
  );
  const sorted = Object.values(friends)
    .map((data) => ({ data, presence: presenceById.get(data.id) }))
    .sort(
      (a, b) =>
        STATUS_ORDER[a.presence?.status ?? "offline"] -
          STATUS_ORDER[b.presence?.status ?? "offline"] ||
        a.data.username.localeCompare(b.data.username),
    );
  const online = sorted.filter(
    ({ presence }) => (presence?.status ?? "offline") !== "offline",
  );
  const inactive = sorted.filter(
    ({ presence }) => (presence?.status ?? "offline") === "offline",
  );

  async function sendFriendRequest(uid: string) {
    try {
      const response = await apiFetch("/friends/request", {
        method: "POST",
        body: JSON.stringify({ recipientUid: uid }),
      });
      if (!response.ok) throw new Error(await response.text());
      showToast("success", "Friend request sent");
      await matchesQuery.refetch();
    } catch (error) {
      console.error("Failed to send friend request:", error);
      showToast("error", "Error sending request");
    }
  }

  async function dismissMatch(uid: string) {
    try {
      const response = await apiFetch("/friends/dismiss-match", {
        method: "POST",
        body: JSON.stringify({ matchUid: uid }),
      });
      if (!response.ok) throw new Error(await response.text());
      queryClient.setQueriesData<SuggestedMatch[]>(
        { queryKey: ["friend_matches"] },
        (matches) => matches?.filter((match) => match.id !== uid),
      );
    } catch (error) {
      console.error("Failed to dismiss match:", error);
      showToast("error", "Could not dismiss suggestion");
    }
  }

  return (
    <div className="absolute top-0 left-0 flex h-full w-full flex-col overflow-hidden bg-cream/80 text-start text-xs backdrop-blur-md">
      <div className="relative mr-1.5 flex flex-row items-center justify-between px-3 py-2">
        <button
          onClick={closeModal}
          className="flex shrink-0 cursor-pointer flex-row items-center gap-1 rounded-full text-xs font-semibold text-ink-muted transition-colors hover:text-ink"
        >
          <IoIosArrowBack size={14} />
          Lobby
        </button>

        <div className="flex shrink-0 flex-row items-center gap-1">
          {canMatch && (
            <button
              aria-pressed={matchesEnabled}
              onClick={() => {
                const turningOn = !matchesEnabled;
                toggleMatches();
                if (turningOn && activitySharing) {
                  void matchesQuery.refetch();
                }
              }}
              className={`flex h-6 shrink-0 items-center gap-1 rounded-full border px-2 text-[10px] font-semibold cursor-pointer transition-colors [@container(max-width:480px)]:px-1.5 [@container(max-width:480px)]:text-[9px] ${matchesEnabled ? "bg-clay text-cream border-clay" : "bg-cream text-clay border-clay hover:bg-clay hover:text-cream"}`}
            >
              <HiSparkles size={10} />
              <span className="[@container(max-width:480px)]:hidden">
                Suggest Matches:
              </span>
              {matchesEnabled ? "On" : "Off"}
            </button>
          )}
          {incomingRequests.length > 0 && (
            <button
              aria-label="Incoming friend requests"
              className="relative flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-clay bg-cream text-clay shadow-sm transition-colors hover:bg-clay hover:text-cream"
              onClick={() => setModalDisplayed("friendRequest")}
            >
              <CiInboxIn size={15} />
              <div className="absolute -right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full border border-cream bg-clay px-0.5 text-[8px] font-bold leading-none text-cream">
                {incomingRequests.length}
              </div>
            </button>
          )}

          <button
            aria-label="Add a friend"
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-clay bg-cream text-clay shadow-sm transition-colors hover:bg-clay hover:text-cream"
            onClick={() => setModalDisplayed("add")}
          >
            <IoIosAdd size={20} />
          </button>
        </div>

        <p className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-sm font-bold text-ink">
          Friends
        </p>
      </div>

      <div className="relative flex flex-1 flex-col overflow-y-scroll [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-ink/20">
        {!connected ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-8 text-center">
            {showConnectingSpinner ? (
              <>
                <span className="h-7 w-7 animate-spin rounded-full border-2 border-clay/20 border-t-clay" />
                <p className="text-[12px] font-semibold text-clay-dark">
                  Connecting to your friends
                </p>
              </>
            ) : (
              <>
                <p className="text-[12px] font-semibold text-clay-dark">
                  Having trouble connecting
                </p>
                <p className="max-w-52 text-[10px] leading-relaxed text-ink-muted">
                  The websocket is having trouble connecting. Please try again
                  later.
                </p>
              </>
            )}
          </div>
        ) : sorted.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-8 pb-5 text-center">
            <img
              src={assetPrefix + (darkMode ? "grayCat.svg" : "orangeCat.svg")}
              alt="A cat waiting at a table"
              className="mb-3 h-28 w-36 select-none object-contain"
              draggable={false}
            />
            <p className="text-[13px] font-semibold text-ink">
              Your table is open
            </p>
            <p className="mt-1 max-w-56 text-[11px] leading-relaxed text-ink-muted">
              Add a friend to study together.
              {profile?.matchingPreference === "everyone" &&
                activitySharing &&
                " Or hang out here and we’ll match you with a new Leetmate."}
            </p>
            <button
              onClick={() => setModalDisplayed("add")}
              className="mt-3 rounded-full border border-clay px-3 py-1 text-[11px] font-semibold text-clay transition-colors hover:bg-clay hover:text-cream"
            >
              Add a friend
            </button>
          </div>
        ) : (
          <div className="flex flex-col divide-y divide-ink/[0.06] px-3 pb-2">
            <div>
              <MenuHeading label="Online" count={online.length} />
              {online.map(({ data, presence }) => (
                <FriendRow
                  key={data.id}
                  data={data}
                  presence={presence}
                  assetPrefix={assetPrefix}
                  now={now}
                  onAction={setPendingAction}
                />
              ))}
              {online.length === 0 && inactive.length > 0 && (
                <div className="flex items-center gap-2 px-1.5 py-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink/[0.06] text-ink-muted">
                    <IoMoonOutline size={15} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium text-ink-muted">
                      No one online right now
                    </p>
                    <p className="text-[9px] text-ink/40">
                      Your friends are just below.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {inactive.length > 0 && (
              <div>
                <MenuHeading label="Offline" count={inactive.length} />
                {inactive.map(({ data, presence }) => (
                  <FriendRow
                    key={data.id}
                    data={data}
                    presence={presence}
                    assetPrefix={assetPrefix}
                    now={now}
                    onAction={setPendingAction}
                  />
                ))}
              </div>
            )}
          </div>
        )}
        {connected && matchesEnabled && canMatch && (
          <div ref={matchesSectionRef} className="flex flex-col px-3 pb-2">
            <MenuHeading
              label="Suggested Matches"
              count={matchesQuery.data?.length ?? 0}
            />
            {!activitySharing ? (
              <p className="my-2 rounded-lg border border-clay/20 bg-cream-muted/70 px-3 py-2 text-[10px] leading-relaxed text-ink-muted">
                Suggested matches are unavailable while activity sharing is off.
                Turn it on in Settings to participate and receive suggestions.
              </p>
            ) : missingMatchFields ? (
              <p className="my-2 rounded-lg border border-clay/20 bg-cream-muted/70 px-3 py-2 text-[10px] leading-relaxed text-ink-muted">
                Suggested matches are based on your country and current status.
                Add at least one on your Profile to get suggestions.
              </p>
            ) : matchesQuery.isLoading ? (
              <div
                aria-live="polite"
                className="my-2 flex items-center gap-2 rounded-lg border border-ink/10 bg-cream-accent px-3 py-3"
              >
                <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-clay/20 border-t-clay" />
                <div>
                  <p className="text-[11px] font-semibold text-ink">
                    Finding study buddies
                  </p>
                  <p className="mt-0.5 text-[10px] text-ink-muted">
                    Looking for Leetmates who match your profile.
                  </p>
                </div>
              </div>
            ) : matchesQuery.data?.length ? (
              matchesQuery.data.map((match) => (
                <MatchRow
                  key={match.id}
                  match={match}
                  assetPrefix={assetPrefix}
                  onSendRequest={sendFriendRequest}
                  onDismiss={dismissMatch}
                />
              ))
            ) : (
              <div
                aria-live="polite"
                className="my-2 flex flex-col items-center rounded-lg border border-dashed border-clay/30 bg-cream-muted/70 px-3 py-4 text-center"
              >
                <span className="mb-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-clay/10 text-clay">
                  <HiSparkles size={14} />
                </span>
                <p className="text-[11px] font-semibold text-ink">
                  No study buddies at the café yet
                </p>
                <p className="mt-1 max-w-52 text-[10px] leading-relaxed text-ink-muted">
                  Keep your seat warm. New Leetmates may join soon.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {modalDisplayed && (
        <div className="absolute inset-12 z-40 flex items-center justify-center">
          <Modal
            title={
              modalDisplayed === "add" ? "Add Friend" : "Incoming Requests"
            }
            closeModal={() => setModalDisplayed(null)}
          >
            {modalDisplayed === "add" ? <AddFriend /> : <IncomingRequests />}
          </Modal>
        </div>
      )}

      {pendingAction && (
        <ConfirmationPopup
          title={
            pendingAction.kind === "remove" ? "Remove friend?" : "Report user?"
          }
          message={
            pendingAction.kind === "remove"
              ? `Remove ${pendingAction.friend.username} from your friends?`
              : `Send a report about ${pendingAction.friend.username} to the Leetmates team?`
          }
          confirmLabel={pendingAction.kind === "remove" ? "Remove" : "Report"}
          destructive={pendingAction.kind === "report"}
          busy={actionInProgress}
          onConfirm={confirmFriendAction}
          onCancel={() => setPendingAction(null)}
        />
      )}
    </div>
  );
}
