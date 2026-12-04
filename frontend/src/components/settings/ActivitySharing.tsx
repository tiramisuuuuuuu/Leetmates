import { useState } from "react";
import { apiFetch } from "../../api/apiHelper";
import { fetchProfileSchema } from "../../types/profile";
import {
  notifyActivitySharingChanged,
  useProfile,
} from "../../store/profileStore";
import { useToast } from "../../store/toastStore";

export default function ActivitySharing() {
  const profile = useProfile((state) => state.profile);
  const [saving, setSaving] = useState(false);
  const showToast = useToast((state) => state.showToast);
  const enabled = profile?.activitySharing !== false;

  async function setActivitySharing(activitySharing: boolean) {
    if (!profile || saving) return;
    setSaving(true);
    try {
      const response = await apiFetch("/users/update", {
        method: "POST",
        body: JSON.stringify({ activitySharing }),
      });
      const parsed = fetchProfileSchema.safeParse(await response.json());
      if (!response.ok || !parsed.success) {
        throw new Error("Could not update activity sharing");
      }
      useProfile.getState().setProfile(parsed.data);
      notifyActivitySharingChanged(activitySharing);
      showToast(
        "success",
        activitySharing
          ? "Activity sharing enabled"
          : "Activity sharing disabled",
      );
    } catch (error) {
      showToast(
        "error",
        error instanceof Error
          ? error.message
          : "Could not update activity sharing",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 p-4 text-ink">
      <section className="rounded-xl border border-ink/10 bg-cream-accent p-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-ink">Share my activity</p>
            <p className="mt-0.5 text-[10px] text-ink-muted">
              {enabled
                ? "Friends can see when you are online or solving."
                : "Your friends see you as offline."}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Share my activity with friends"
            disabled={saving || !profile}
            onClick={() => void setActivitySharing(!enabled)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full p-0.5 transition-colors disabled:cursor-wait disabled:opacity-60 ${enabled ? "bg-clay" : "bg-ink/20"}`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-cream shadow-sm transition-transform ${enabled ? "translate-x-5" : "translate-x-0"}`}
            />
          </button>
        </div>
      </section>
      <p className="px-1 text-[11px] leading-relaxed text-ink-muted">
        When disabled, Leetmates will not publish your online or LeetCode
        activity or update your last seen time. You can still see friends,
        manage your profile, send and accept friend requests, and use the rest
        of the app. You will not appear in Suggested Matches or receive match
        suggestions.
      </p>
    </div>
  );
}
