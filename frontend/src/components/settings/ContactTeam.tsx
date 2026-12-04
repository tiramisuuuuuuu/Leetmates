import { useState } from "react";
import { useToast } from "../../store/toastStore";

const TEAM_EMAIL = "leetmates.support@gmail.com";

export default function ContactTeam() {
  const showToast = useToast((state) => state.showToast);
  const [copying, setCopying] = useState(false);

  async function copyEmail() {
    if (copying) return;
    setCopying(true);
    try {
      await navigator.clipboard.writeText(TEAM_EMAIL);
      showToast("success", "Team email copied to clipboard");
    } catch {
      showToast("error", "Could not copy the email address");
    } finally {
      setCopying(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 p-4 text-ink">
      <div className="rounded-xl border border-ink/10 bg-cream-accent p-3">
        <p className="text-xs font-semibold text-ink">We’re here to help</p>
        <p className="mt-1 text-xs leading-relaxed text-ink-muted">
          Contact us about your account, if you need help, or if you have a
          question. You can also reach out if you would like to get involved
          with Leetmates.
        </p>
      </div>
      <div className="flex flex-col gap-2 rounded-xl border border-ink/10 bg-cream-accent p-3">
        <p className="text-xs font-semibold text-ink">Email the team</p>
        <p className="break-all text-xs text-ink-muted">{TEAM_EMAIL}</p>
        <button
          type="button"
          disabled={copying}
          onClick={() => void copyEmail()}
          className="w-full rounded-lg border border-clay px-3 py-2 text-xs font-semibold text-clay transition-colors hover:bg-clay hover:text-cream disabled:opacity-50"
        >
          Copy email address
        </button>
      </div>
    </div>
  );
}
