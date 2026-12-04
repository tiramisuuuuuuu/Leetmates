import { useState } from "react";
import {
  IoMailOutline,
  IoLockClosedOutline,
  IoPersonOutline,
} from "react-icons/io5";
import { useToast } from "../../store/toastStore";
import { signUpNewUser } from "../../api/supabase";
import { apiFetch } from "../../api/apiHelper";
import { useProfileForm } from "../../store/profileFormStore";
import { useAssetPrefix } from "../../store/assetPrefixStore";
import { notifyActivitySharingChanged } from "../../store/profileStore";
import { LEGAL_DOCUMENT_VERSION } from "../../legal";

export default function Register({
  onSwitchToLogin,
}: {
  onSwitchToLogin: () => void;
}) {
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptedLegalDocuments, setAcceptedLegalDocuments] = useState(false);
  const [acknowledgedActivitySharing, setAcknowledgedActivitySharing] =
    useState(false);
  const showToast = useToast((state) => state.showToast);
  const assetPrefix = useAssetPrefix((state) => state.assetPrefix);

  const handleSignUp = async () => {
    if (!email || !password || !confirmPassword || !displayName.trim()) {
      showToast("error", "Please fill in all fields");
      return;
    }

    if (!acceptedLegalDocuments || !acknowledgedActivitySharing) {
      showToast("error", "Please review and accept both disclosures");
      return;
    }

    if (password !== confirmPassword) {
      showToast("error", "Passwords do not match");
      return;
    }

    // Validate email format: x@x.x
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showToast("error", "Please enter a valid email address");
      return;
    }

    try {
      await signUpNewUser(email, password);

      const response = await apiFetch("/users/create", {
        method: "POST",
        body: JSON.stringify({
          username: displayName.trim(),
          legalVersion: LEGAL_DOCUMENT_VERSION,
          acceptedLegalDocuments,
          acknowledgedActivitySharing,
        }),
      });
      //   eslint-disable-next-line @typescript-eslint/no-throw-literal
      if (!response.ok)
        throw new Error("Could not create your account profile");

      // New accounts default to activity sharing enabled. Start background
      // tracking now that the backend user row exists, rather than waiting for
      // the profile fetch that may have run before account creation finished.
      notifyActivitySharingChanged(true);

      // The background worker may have attempted presence before this row
      // existed and stopped reconnecting after the server's 4004 close.
      chrome.runtime.sendMessage({ type: "PRESENCE_RECONNECT" }, () => {
        if (chrome.runtime.lastError) {
          console.warn(
            "Could not retry presence connection:",
            chrome.runtime.lastError.message,
          );
        }
      });

      // as long as email-verification is off in Supabase settings,
      // supabase onAuthStateChange will automatically update authStore
      // with SIGNED_IN state, when you signUpNewUser, and will trigger
      // rerender of its subscriber, ex. Lobby

      showToast("success", "Account created successfully");

      useProfileForm.getState().setShowModal(true);
    } catch (error: unknown) {
      showToast(
        "error",
        error instanceof Error ? error.message : "Account creation failed",
      );
    }
  };

  return (
    <div className="flex min-h-0 flex-1 mt-6 mb-2 flex-col gap-1.5 overflow-y-auto overscroll-contain pr-1 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-ink/20">
      <h3 className="hidden [@container(min-height:280px)]:block text-sm font-bold text-ink text-center">
        Sign Up
      </h3>

      <div className="flex items-center gap-2 bg-cream-muted border border-ink/30 rounded-md px-2.5 py-0.5">
        <IoMailOutline size={14} className="shrink-0 text-ink-muted" />
        <input
          type="email"
          placeholder="Email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full min-w-0 bg-transparent text-xs text-ink placeholder:text-ink-muted outline-none"
        />
      </div>

      <div className="flex items-center gap-2 bg-cream-muted border border-ink/30 rounded-md px-2.5 py-0.5">
        <IoPersonOutline size={14} className="shrink-0 text-ink-muted" />
        <input
          type="text"
          placeholder="Display name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          className="w-full min-w-0 bg-transparent text-xs text-ink placeholder:text-ink-muted outline-none"
        />
      </div>

      <div className="flex items-center gap-2 bg-cream-muted border border-ink/30 rounded-md px-2.5 py-0.5">
        <IoLockClosedOutline size={14} className="shrink-0 text-ink-muted" />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full min-w-0 bg-transparent text-xs text-ink placeholder:text-ink-muted outline-none"
        />
      </div>

      <div className="flex items-center gap-2 bg-cream-muted border border-ink/30 rounded-md px-2.5 py-0.5">
        <IoLockClosedOutline size={14} className="shrink-0 text-ink-muted" />
        <input
          type="password"
          placeholder="Confirm password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className="w-full min-w-0 bg-transparent text-xs text-ink placeholder:text-ink-muted outline-none"
        />
      </div>

      <div className="flex flex-col gap-2 rounded-md border border-ink/10 bg-cream-accent px-2 py-2 text-left">
        <label className="flex cursor-pointer items-start gap-2 text-[10px] leading-relaxed text-ink-muted">
          <input
            type="checkbox"
            checked={acceptedLegalDocuments}
            onChange={(event) =>
              setAcceptedLegalDocuments(event.target.checked)
            }
            className="mt-0.5 shrink-0 accent-clay"
          />
          <span>
            I agree to the{" "}
            <a
              href={assetPrefix + "LeetmatesTermsAndConditions.pdf"}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-clay-dark underline underline-offset-2"
            >
              Terms of Service
            </a>{" "}
            and acknowledge that I have read the{" "}
            <a
              href={assetPrefix + "LeetmatesPrivacyPolicy.pdf"}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-clay-dark underline underline-offset-2"
            >
              Privacy Policy
            </a>
            .
          </span>
        </label>

        <label className="flex cursor-pointer items-start gap-2 text-[10px] leading-relaxed text-ink-muted">
          <input
            type="checkbox"
            checked={acknowledgedActivitySharing}
            onChange={(event) =>
              setAcknowledgedActivitySharing(event.target.checked)
            }
            className="mt-0.5 shrink-0 accent-clay"
          />
          <span>
            I understand that Leetmates collects my current LeetCode problem
            title and shares my activity status with my accepted friends while I
            use the extension. This can be toggled in Settings.
          </span>
        </label>
      </div>

      <button
        onClick={handleSignUp}
        className="w-full flex items-center justify-center gap-1.5 bg-clay hover:bg-clay-dark text-white text-xs font-semibold rounded-md py-0.5 cursor-pointer"
      >
        Sign Up
      </button>

      <div className="flex flex-col gap-0.5">
        <div className="hidden [@container(min-height:320px)]:flex w-full items-center gap-2 text-[10px] text-ink-muted">
          <div className="flex-1 h-px bg-ink/20" />
          or
          <div className="flex-1 h-px bg-ink/20" />
        </div>

        <button
          onClick={onSwitchToLogin}
          className="w-full flex items-center justify-center gap-1.5 bg-transparent border border-ink/40 hover:bg-ink/10 text-ink text-xs font-semibold rounded-md py-0.5 cursor-pointer"
        >
          <IoPersonOutline size={14} />
          Log In Instead
        </button>
      </div>
    </div>
  );
}
