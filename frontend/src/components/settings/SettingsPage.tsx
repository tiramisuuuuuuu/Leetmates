import { useState, type ReactNode } from "react";
import {
  IoIosArrowBack,
  IoIosArrowForward,
  IoIosNotificationsOutline,
} from "react-icons/io";
import { TbSunMoon } from "react-icons/tb";
import Notifications from "./Notifications";
import {
  IoDocumentTextOutline,
  IoMailOutline,
  IoTrashOutline,
} from "react-icons/io5";
import { useAssetPrefix } from "../../store/assetPrefixStore";
import ConfirmationPopup from "../ui/ConfirmationPopup";
import { apiFetch } from "../../api/apiHelper";
import { useAuth } from "../../store/authStore";
import { useToast } from "../../store/toastStore";

const TEAM_EMAIL = "leetmates.support@gmail.com";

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
      <div className="relative flex flex-row justify-between items-center py-2 px-3 h-[45px]">
        <button
          onClick={() => {
            isMainPage ? closeModal() : setSubpage(null);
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
                window.open(assetPrefix + "TermsAndConditions.pdf")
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
              icon={<IoTrashOutline size={20} />}
              header="Delete Account"
              subheader="Permanently delete your account and data"
              onClick={() => setSubpage("Delete Account")}
            />
          </div>
        )}

        {subpage === "Notifications" && <Notifications />}
        {subpage === "Contact the Team" && (
          <div className="flex flex-col gap-2 p-4 text-ink">
            <p className="text-xs leading-relaxed text-ink-muted">
              You can contact the Leetmates team by email:
            </p>
            <a
              className="text-xs font-semibold text-clay-dark underline underline-offset-2"
              href={`mailto:${TEAM_EMAIL}`}
            >
              {TEAM_EMAIL}
            </a>
          </div>
        )}
        {subpage === "Delete Account" && (
          <div className="flex flex-col gap-3 p-4 text-ink">
            <p className="text-xs leading-relaxed text-ink-muted">
              Deleting your account permanently removes your profile, profile
              images, and related account data.
            </p>
            <button
              type="button"
              disabled={deleting}
              onClick={() => setConfirmDelete(true)}
              className="rounded-md bg-red-700 px-3 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50"
            >
              Delete my account
            </button>
          </div>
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
