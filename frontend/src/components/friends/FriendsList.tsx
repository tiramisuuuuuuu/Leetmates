import { CiInboxIn } from "react-icons/ci";
import { IoIosAdd, IoIosArrowBack } from "react-icons/io";
import { TbDotsVertical } from "react-icons/tb";
import { MdPersonAdd } from "react-icons/md";
import { HiSparkles } from "react-icons/hi2";
import { useEffect, useRef, useState } from "react";
import { useLobbyNav } from "../../store/lobbyNavStore";
import { useQuery } from "@tanstack/react-query";
import { fetchSignedUrl } from "../../api/supabase";
import { useAssetPrefix } from "../../store/assetPrefixStore";
import { usePresence } from "../../store/presenceStore";
import { useFriends } from "../../hooks/useFriends";
import { useMatches } from "../../hooks/useMatches";
import { useUserProfile } from "../../hooks/useProfile";
import { apiFetch } from "../../api/apiHelper";
import { useToast } from "../../store/toastStore";
import {
  formatProblemSlug,
  type FriendPresence,
  type PresenceStatus,
} from "../../types/presence";
import type { Friend as FriendData, SuggestedMatch } from "../../types/friend";
import Modal from "../ui/Modal";
import AddFriend from "./AddFriend";
import IncomingRequests from "./IncomingRequests";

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
  offline: { label: "Offline", dot: "", pill: "", border: "border-ink/20" },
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
}: {
  data: FriendData;
  presence?: FriendPresence;
  assetPrefix: string;
  now: number;
}) {
  const status = presence?.status ?? "offline";
  const style = STATUS_STYLES[status];
  const { data: signedUrl } = useQuery({
    queryKey: ["profilePhoto", data.profilePath],
    queryFn: () => fetchSignedUrl(data.profilePath!),
    enabled: !!data.profilePath,
    staleTime: 55 * 60 * 1000,
  });

  return (
    <div className="group flex flex-row items-center gap-2 py-2 px-1">
      <div className="relative shrink-0">
        <img
          src={signedUrl ?? assetPrefix + "defaultProfile.svg"}
          alt={data.username}
          className={`rounded-full w-8 h-8 bg-white object-cover border-2 ${style.border} ${status === "offline" ? "opacity-60" : ""}`}
          draggable={false}
        />
        {status !== "offline" && (
          <span
            className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full border-2 border-cream ${style.dot}`}
          />
        )}
      </div>

      <div className="flex-1 min-w-0 flex flex-col items-start leading-tight">
        <div className="flex flex-row items-center gap-1.5 max-w-full">
          <span className="font-semibold text-[13px] text-ink truncate">
            {data.username}
          </span>
          {status !== "offline" && (
            <span
              className={`shrink-0 px-1.5 rounded-full text-[9.5px] font-semibold ${style.pill}`}
            >
              {style.label}
            </span>
          )}
        </div>
        {status === "solving" && presence?.leetcodeProblem ? (
          <div className="text-[10.5px] text-ink/60 truncate max-w-full">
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
      <button
        aria-label={`More options for ${data.username}`}
        className="shrink-0 p-1 text-ink-muted hover:text-ink transition-colors cursor-pointer"
      >
        <TbDotsVertical size={15} />
      </button>
    </div>
  );
}

function MatchRow({
  match,
  assetPrefix,
  onSendRequest,
}: {
  match: SuggestedMatch;
  assetPrefix: string;
  onSendRequest: (uid: string) => Promise<void>;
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
    </div>
  );
}

function MenuHeading({ label, count }: { label: string; count: number }) {
  return (
    <div className="flex flex-row items-center gap-2 px-1 pt-3 pb-1">
      <span className="text-[13px] text-clay-dark">{label}</span>
      <span className="text-[11px] text-ink/40">({count})</span>
      <div className="flex-1 h-px bg-ink/15" />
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
  const connected = usePresence((state) => state.connected);
  const presenceFriends = usePresence((state) => state.friends);
  const friends = useFriends();

  const profile = useUserProfile();
  const canMatch = profile?.matchingPreference === "everyone";
  const [openedFromMatch] = useState(
    () => useLobbyNav.getState().showMatchesOnOpen,
  );
  const clearShowMatches = useLobbyNav((state) => state.clearShowMatches);
  const matchesEnabled = useLobbyNav((state) => state.matchesEnabled);
  const toggleMatches = useLobbyNav((state) => state.toggleMatches);
  const matchesActive = matchesEnabled && canMatch;
  const matchesQuery = useMatches(matchesActive);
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
  const offline = sorted.filter(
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

  return (
    <div className="absolute top-0 left-0 w-full h-full bg-cream/90 flex flex-col text-xs text-start overflow-hidden">
      <div className="relative flex flex-row justify-between items-center py-2 px-3">
        <button
          onClick={closeModal}
          className="flex flex-row items-center gap-1 text-ink-muted hover:text-ink text-xs font-semibold cursor-pointer rounded-full transition-colors"
        >
          <IoIosArrowBack size={14} />
          Lobby
        </button>
        <div className="flex flex-row gap-1">
          {canMatch && (
            <button
              aria-pressed={matchesEnabled}
              onClick={toggleMatches}
              className={`rounded-full border px-2 h-6 text-[10px] font-semibold cursor-pointer transition-colors ${matchesEnabled ? "bg-clay text-cream border-clay" : "bg-cream text-clay border-clay hover:bg-clay hover:text-cream"}`}
            >
              Suggest Matches: {matchesEnabled ? "On" : "Off"}
            </button>
          )}
          <button
            aria-label="Incoming friend requests"
            className="relative rounded-full bg-cream border border-clay text-clay hover:bg-clay hover:text-cream shadow-sm w-6 h-6 cursor-pointer transition-colors flex justify-center items-center"
            onClick={() => setModalDisplayed("friendRequest")}
          >
            <CiInboxIn size={15} />
          </button>
          <button
            aria-label="Add a friend"
            className="rounded-full bg-cream border border-clay text-clay hover:bg-clay hover:text-cream shadow-sm w-6 h-6 cursor-pointer transition-colors flex justify-center items-center"
            onClick={() => setModalDisplayed("add")}
          >
            <IoIosAdd size={20} />
          </button>
        </div>
        <p className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-sm font-bold text-ink">
          Friends
        </p>
      </div>

      <div className="relative flex-1 flex flex-col overflow-y-scroll [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-ink/20 [&::-webkit-scrollbar-thumb]:rounded-full">
        {!connected ? (
          <div className="flex-1 flex justify-center items-center text-ink/50">
            Connecting…
          </div>
        ) : sorted.length === 0 && !matchesActive ? (
          <div className="flex-1 flex flex-col justify-center items-center gap-1 px-6 text-center text-ink/50">
            <span>No friends yet — add one with the + button</span>
            {profile && !canMatch && (
              <span className="text-[10.5px] text-ink/40">
                Turn on matching in your profile to discover new friends.
              </span>
            )}
          </div>
        ) : (
          <div className="flex flex-col px-3 pb-2 divide-y divide-ink/[0.06]">
            <div>
              <MenuHeading label="Online" count={online.length} />
              {online.map(({ data, presence }) => (
                <FriendRow
                  key={data.id}
                  data={data}
                  presence={presence}
                  assetPrefix={assetPrefix}
                  now={now}
                />
              ))}
            </div>
            <div>
              <MenuHeading label="Offline" count={offline.length} />
              {offline.map(({ data, presence }) => (
                <FriendRow
                  key={data.id}
                  data={data}
                  presence={presence}
                  assetPrefix={assetPrefix}
                  now={now}
                />
              ))}
            </div>
            {matchesActive && (
              <div ref={matchesSectionRef}>
                <MenuHeading
                  label="Suggested Matches"
                  count={matchesQuery.data?.length ?? 0}
                />
                {matchesQuery.isLoading ? (
                  <p className="py-2 px-1 text-ink/50">Finding matches…</p>
                ) : matchesQuery.isError ? (
                  <p className="py-2 px-1 text-red-600">
                    Could not load matches.
                  </p>
                ) : matchesQuery.data?.length ? (
                  matchesQuery.data.map((match) => (
                    <MatchRow
                      key={match.id}
                      match={match}
                      assetPrefix={assetPrefix}
                      onSendRequest={sendFriendRequest}
                    />
                  ))
                ) : (
                  <p className="py-2 px-1 text-ink/50">
                    No matches right now — check back later.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {modalDisplayed && (
        <div className="absolute inset-12 flex justify-center items-center">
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
    </div>
  );
}
