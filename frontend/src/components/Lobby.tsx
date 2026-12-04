import { useAssetPrefix } from "../store/assetPrefixStore";
import { useAuth } from "../store/authStore";
import { useEffect, useRef } from "react";
import { useLobbyNav } from "../store/lobbyNavStore";
import { IoSettingsOutline } from "react-icons/io5";
import Auth from "./auth/Auth";
import Profile from "./auth/Profile";
import Toast from "./Toast";
import CompleteProfile from "./complete-profile/CompleteProfile";
import { useProfileForm } from "../store/profileFormStore";
import FriendsList from "./friends/FriendsList";
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";
import Modal from "./ui/Modal";
import EnableNotifications from "./notifications/EnableNotifications";
import SettingsPage from "./settings/SettingsPage";
import ProfilePage from "./profile/ProfilePage";
import { BsPeopleFill } from "react-icons/bs";
import FriendsCanvas from "./FriendsCanvas";
import { LuIdCard } from "react-icons/lu";
import { useDarkMode } from "../store/darkModeStore";
import { usePresence } from "../store/presenceStore";
import { useToast } from "../store/toastStore";
import { useFriendsCanvas } from "../store/friendsCanvasStore";
import type { Friend } from "../types/friend";

const queryClient = new QueryClient();

function ClearQueryCacheOnAccountChange() {
  const userId = useAuth((state) => state.session?.user.id ?? null);
  const queryClient = useQueryClient();
  const previousUserId = useRef(userId);

  useEffect(() => {
    if (previousUserId.current && previousUserId.current !== userId) {
      queryClient.clear();
    }
    previousUserId.current = userId;
  }, [userId, queryClient]);

  return null;
}

function FriendRequestListener() {
  const friendRequestEvent = usePresence((state) => state.friendRequestEvent);
  const friendshipEvent = usePresence((state) => state.friendshipEvent);
  const showToast = useToast((state) => state.showToast);
  const lastFriendRequestEvent = useRef<string | null>(null);
  const lastFriendshipEvent = useRef<string | null>(null);
  const queryClient = useQueryClient();
  const addCanvasFriend = useFriendsCanvas((state) => state.addFriend);
  const removeCanvasFriend = useFriendsCanvas((state) => state.removeFriend);

  useEffect(() => {
    if (
      !friendRequestEvent ||
      friendRequestEvent.id === lastFriendRequestEvent.current
    )
      return;
    lastFriendRequestEvent.current = friendRequestEvent.id;
    if (friendRequestEvent.showToast) {
      showToast(
        "notification",
        `${friendRequestEvent.username} sent you a friend request`,
      );
    }
    void queryClient.invalidateQueries({
      queryKey: ["incoming_friend_requests"],
    });
  }, [friendRequestEvent, queryClient, showToast]);

  useEffect(() => {
    if (!friendshipEvent || friendshipEvent.id === lastFriendshipEvent.current)
      return;
    lastFriendshipEvent.current = friendshipEvent.id;

    queryClient.setQueryData<Record<string, Friend>>(
      ["friends_list"],
      (current) => {
        if (!current) return current;
        const updated = { ...current };
        if (friendshipEvent.action === "removed") {
          delete updated[friendshipEvent.friendId];
        } else {
          updated[friendshipEvent.friend.uid] = {
            id: friendshipEvent.friend.uid,
            username: friendshipEvent.friend.username,
            profilePath: friendshipEvent.friend.profilePath,
            isFriend: true,
            notificationsEnabled: friendshipEvent.notificationsEnabled,
          };
        }
        return updated;
      },
    );

    if (friendshipEvent.action === "removed") {
      removeCanvasFriend(friendshipEvent.friendId);
    } else if (friendshipEvent.friend.status !== "offline") {
      addCanvasFriend(friendshipEvent.friend.uid);
    }
  }, [friendshipEvent, queryClient, addCanvasFriend, removeCanvasFriend]);

  return null;
}

export default function Lobby() {
  const assetPrefix = useAssetPrefix((state) => state.assetPrefix);
  const darkMode = useDarkMode((state) => state.darkMode);
  const toggleAppearance = useDarkMode((state) => state.toggleDarkMode);
  const isLoggedIn = useAuth((state) => state.session !== null);
  const authLoading = useAuth((state) => state.loading);
  const showProfileForm = useProfileForm((state) => state.showModal);
  const showNotificationsForm = useProfileForm(
    (state) => state.showNotificationsModal,
  );
  const setShowNotificationsForm = useProfileForm(
    (state) => state.setShowNotificationsModal,
  );
  const modalOpen = useLobbyNav((state) => state.page);
  const setModalOpen = useLobbyNav((state) => state.openPage);

  return (
    <QueryClientProvider client={queryClient}>
      <ClearQueryCacheOnAccountChange />
      <FriendRequestListener />
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
        }}
        className={`[container-type:size] ${darkMode ? "theme-dark" : "theme-light"}`}
      >
        <img
          src={assetPrefix + (darkMode ? "bgDark.svg" : "bg.svg")}
          id="bg-image"
          alt="cozy cafe background"
          className="absolute top-0 left-0 w-full h-full object-cover select-none"
          draggable={false}
        />

        {isLoggedIn && <FriendsCanvas />}

        {!authLoading && !isLoggedIn && (
          <div className="absolute inset-0 z-50 bg-black/20 p-4">
            <div className="absolute inset-5">
              <Auth />
            </div>
          </div>
        )}

        {isLoggedIn && (
          <div className="absolute bottom-1 left-1.5">
            <Profile />
          </div>
        )}

        {showNotificationsForm && (
          <div className="absolute inset-12 flex justify-center items-center">
            <Modal
              title="Push Notifications"
              closeModal={() => setShowNotificationsForm(false)}
            >
              <EnableNotifications
                closeModal={() => setShowNotificationsForm(false)}
              />
            </Modal>
          </div>
        )}

        {showProfileForm && (
          <div className="absolute inset-12 flex justify-center items-center">
            <CompleteProfile />
          </div>
        )}

        <div className="absolute top-1 right-0 flex flex-col justify-center items-center gap-2">
          <button
            className="text-gray-500 p-0.5 pr-1.5 pl-1 bg-cream border-clay border-1 border-r-0 rounded-l-[5px]"
            onClick={() => setModalOpen("friends")}
          >
            <BsPeopleFill size={14} className="text-clay-dark" />
          </button>

          <button
            className="text-gray-500 p-0.5 pr-1.5 pl-1 bg-cream border-clay border-1 border-r-0 rounded-l-[5px]"
            onClick={() => setModalOpen("profile")}
          >
            <LuIdCard size={14} className="text-clay-dark" />
          </button>
          <button
            className="text-gray-500 p-0.5 pr-1.5 pl-1 bg-cream border-clay border-1 border-r-0 rounded-l-[5px]"
            onClick={() => setModalOpen("settings")}
          >
            <IoSettingsOutline size={14} className="text-clay-dark" />
          </button>
        </div>

        {modalOpen === "friends" && (
          <FriendsList closeModal={() => setModalOpen(null)} />
        )}

        {modalOpen === "settings" && (
          <SettingsPage
            closeModal={() => setModalOpen(null)}
            toggleAppearance={toggleAppearance}
          />
        )}
        {modalOpen === "profile" && (
          <ProfilePage closeModal={() => setModalOpen(null)} />
        )}

        <Toast />
      </div>
    </QueryClientProvider>
  );
}
