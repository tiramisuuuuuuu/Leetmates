import { enableNotifications } from "../../api/enableNotifications";
import { useToast } from "../../store/toastStore";

export default function SubscribePush({
  next,
  closeModal,
}: {
  next: () => void;
  closeModal: () => void;
}) {
  const showToast = useToast((state) => state.showToast);

  async function handleEnable() {
    try {
      await enableNotifications();
      next();
      showToast("success", "Successfully enabled notifications");
    } catch (error) {
      showToast("error", "Error enabling notifications");
    }
  }

  return (
    <div className="flex-1 flex flex-col items-center justify-between py-3 pt-3 px-1">
      <p className="w-full max-w-[240px] text-center text-[12px] text-ink-muted leading-relaxed px-3 ">
        Let friends ping you to join them on LeetCode
      </p>

      <button
        className="w-full max-w-[280px] bg-clay hover:bg-clay-dark rounded-lg text-xs text-cream py-2.5 transition-colors"
        onClick={() => handleEnable()}
      >
        Enable push notifications
      </button>

      <button
          onClick={() => closeModal()}
          className="text-xs text-clay font-semibold underline underline-offset-2"
        >
          No thanks
        </button>
    </div>
  );
}
