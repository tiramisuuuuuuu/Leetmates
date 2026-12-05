import { useState, type ReactNode } from "react";
import {
  IoIosArrowBack,
  IoIosArrowForward,
  IoIosNotificationsOutline,
} from "react-icons/io";
import { TbSunMoon } from "react-icons/tb";
import { IoEyeOutline } from "react-icons/io5";
import Notifications from "./Notifications";
import {
  IoDocumentTextOutline,
  IoMailOutline,
  IoTrashOutline,
} from "react-icons/io5";
import { useAssetPrefix } from "../../store/assetPrefixStore";
import ContactTeam from "./ContactTeam";
import DeleteAccount from "./DeleteAccount";
import ActivitySharing from "./ActivitySharing";
import { useAuth } from "../../store/authStore";
import { useToast } from "../../store/toastStore";
import { apiFetch } from "../../api/apiHelper";
import ConfirmationPopup from "../ui/ConfirmationPopup";

function SettingButton({
  icon,
  header,
  subheader,
  onClick,
  hideArrow,
}: {
  icon: ReactNode;
  header: string;
  subheader: string;
  onClick: () => void;
  hideArrow?: boolean;
}) {
  return (
    <button
      className="w-full h-14  flex flex-row items-center py-4 gap-3 text-clay hover:text-clay-dark cursor-pointer"
      onClick={onClick}
    >
      <div className="w-6 flex justify-center items-center">{icon}</div>

      <div className="flex-1 flex flex-col items-start text-ink">
        <p className="font-semibold">{header}</p>
        <p className="text-ink/60 text-start text-[12px]">{subheader}</p>
      </div>

      {!hideArrow && <IoIosArrowForward className="shrink-0" size={16} />}
    </button>
  );
}

export default function SettingsPage({
  closeModal,
  toggleAppearance,
}: {
  closeModal: () => void;
  toggleAppearance: () => void;
}) {
  const [subpage, setSubpage] = useState<string | null>(null);
  const isMainPage = subpage === null;
  const assetPrefix = useAssetPrefix((state) => state.assetPrefix);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const clearLocalSession = useAuth((state) => state.clearLocalSession);
  const showToast = useToast((state) => state.showToast);

  async function deleteAccount() {
    setDeleting(true);
    try {
      const response = await apiFetch("/users/account", { method: "DELETE" });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error ?? "Could not delete account");
      }
      await clearLocalSession();
      setConfirmDelete(false);
      closeModal();
      showToast("success", "Your account has been deleted");
    } catch (error) {
      showToast(
        "error",
        error instanceof Error ? error.message : "Could not delete account",
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="absolute top-0 left-0 w-full h-full bg-cream/80 backdrop-blur-md flex flex-col text-xs text-start overflow-hidden">
      {/* menu board header */}
      <div className="relative flex flex-row justify-between items-center py-2 px-3 h-[45px] mr-1.5">
        <button
          onClick={() => {
            if (isMainPage) {
              closeModal();
            } else {
              setSubpage(null);
            }
          }}
          className="flex flex-row items-center gap-1 text-ink-muted hover:text-ink text-xs font-semibold cursor-pointer rounded-full  transition-colors"
        >
          <IoIosArrowBack size={14} />
          {isMainPage ? "Lobby" : "Back"}
        </button>

        <p className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-sm font-bold text-ink">
          {!subpage ? "Settings" : subpage}
        </p>
      </div>

      <div className="relative flex-1 flex flex-col overflow-y-scroll [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-ink/20 [&::-webkit-scrollbar-thumb]:rounded-full">
        {isMainPage && (
          <div className="flex flex-col divide-y divide-ink/[0.06] px-4">
            <SettingButton
              icon={<IoIosNotificationsOutline size={24} />}
              header="Notifications"
              subheader="Manage notification permissions"
              onClick={() => setSubpage("Notifications")}
            />
            <SettingButton
              icon={<IoDocumentTextOutline size={18} />}
              header="Terms and Conditions"
              subheader="Read our terms of use"
              onClick={() =>
                window.open(assetPrefix + "LeetmatesTermsAndConditions.pdf")
              }
            />
            <SettingButton
              icon={<TbSunMoon size={20} />}
              header="Appearance"
              subheader="Press to toggle light/dark mode"
              onClick={toggleAppearance}
              hideArrow
            />
            <SettingButton
              icon={<IoMailOutline size={20} />}
              header="Contact the Team"
              subheader="Get in touch with the Leetmates team"
              onClick={() => setSubpage("Contact the Team")}
            />
            <SettingButton
              icon={<IoEyeOutline size={20} />}
              header="Activity Sharing"
              subheader="Choose what friends can see"
              onClick={() => setSubpage("Activity Sharing")}
            />
            <SettingButton
              icon={<IoTrashOutline size={20} />}
              header="Delete Account"
              subheader="Permanently delete your account and data"
              onClick={() => setSubpage("Delete Account")}
            />
          </div>
        )}

        {subpage === "Notifications" && <Notifications />}
        {subpage === "Activity Sharing" && <ActivitySharing />}
        {subpage === "Contact the Team" && <ContactTeam />}
        {subpage === "Delete Account" && (
          <DeleteAccount
            setConfirmDelete={setConfirmDelete}
            deleting={deleting}
          />
        )}
      </div>

      {confirmDelete && (
        <ConfirmationPopup
          title="Delete your account?"
          message="This permanently deletes your account, profile images, and associated data. This action cannot be undone."
          confirmLabel="Delete account"
          destructive
          busy={deleting}
          onConfirm={() => void deleteAccount()}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </div>
  );
}
