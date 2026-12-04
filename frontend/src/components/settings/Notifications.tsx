import { useEffect, useState } from "react";
import {
  enableNotifications,
  isSubscribedPushNotifications,
  unsubscribeNotifications,
} from "../../api/enableNotifications";
import { useAssetPrefix } from "../../store/assetPrefixStore";
import { useToast } from "../../store/toastStore";
import { apiFetch } from "../../api/apiHelper";
import { IoNotificationsOutline } from "react-icons/io5";

export default function Notifications() {
  const [toggled, setToggled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const assetPrefix = useAssetPrefix((state) => state.assetPrefix);
  const showToast = useToast((state) => state.showToast);

  useEffect(() => {
    async function fetchStatus() {
      try {
        setToggled(await isSubscribedPushNotifications());
      } catch {
        showToast("error", "Could not load notification settings");
      } finally {
        setLoading(false);
      }
    }

    fetchStatus();
  }, []);

  async function handleToggleOff() {
    setUpdating(true);
    try {
      await unsubscribeNotifications();
      showToast("success", "Successfully disabled notifications");
      setToggled(false);
    } catch {
      showToast("error", "Error disabling notifications");
    } finally {
      setUpdating(false);
    }
  }

  async function handleToggleOn() {
    setUpdating(true);
    try {
      await enableNotifications();
      showToast("success", "Successfully enabled notifications");
      setToggled(true);
    } catch {
      showToast("error", "Error enabling notifications");
    } finally {
      setUpdating(false);
    }
  }

  async function promptTestMessage() {
    try {
      const response = await apiFetch("/push/test", {
        method: "POST",
      });
      if (!response.ok) throw new Error("Test notification could not be sent");
      showToast("success", "Test notification sent");
    } catch {
      showToast("error", "Could not send test notification");
    }
  }

  return (
    <div className="flex flex-col gap-3 p-4 text-ink">
      <section className="rounded-xl border border-ink/10 bg-cream-accent p-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-clay/10 text-clay-dark">
              <IoNotificationsOutline size={17} />
            </div>
            <div>
              <p className="text-xs font-semibold text-ink">
                Push notifications
              </p>
              <p className="text-[10px] text-ink-muted">
                {loading
                  ? "Checking status..."
                  : toggled
                    ? "Enabled on this device"
                    : "Disabled on this device"}
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={toggled}
            aria-label="Toggle Push Notifications"
            disabled={loading || updating}
            onClick={() => (toggled ? handleToggleOff() : handleToggleOn())}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full p-0.5 transition-colors duration-200 ease-in-out disabled:cursor-wait disabled:opacity-60 ${toggled ? "bg-clay" : "bg-ink/20"}`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-cream shadow-sm ring-0 transition duration-200 ease-in-out ${
                toggled ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>
        <p className="mt-3 border-t border-ink/10 pt-2.5 text-[11px] leading-relaxed text-ink-muted">
          Let friends ping you to join them on LeetCode and receive friend
          requests and updates. Notification settings are specific to this
          device.
        </p>
      </section>

      {toggled && (
        <section className="flex flex-col gap-3 rounded-xl border border-ink/10 bg-cream-accent p-3 transition-opacity duration-300 ease-in">
          <div>
            <p className="text-xs font-semibold text-ink">Test notifications</p>
            <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
              Check that notifications are working properly on this device by
              sending yourself a test message:
            </p>
          </div>
          <div className="flex w-full flex-col items-center gap-2">
            <button
              type="button"
              className="w-full inline-flex items-center justify-center rounded-lg bg-clay px-3.5 py-2 text-xs font-semibold text-cream shadow-sm transition-colors hover:bg-clay-dark focus:outline-none focus:ring-2 focus:ring-clay focus:ring-offset-2"
              onClick={() => promptTestMessage()}
            >
              Send test message
            </button>

            <p className="text-center text-[11px] leading-relaxed text-ink-muted">
              Did not receive it?{" "}
              <button
                type="button"
                className="font-semibold text-clay-dark underline underline-offset-2 hover:text-clay"
                onClick={() =>
                  window.open(assetPrefix + "LeetmatesNotificationsGuide.pdf")
                }
              >
                Troubleshooting guide
              </button>
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
