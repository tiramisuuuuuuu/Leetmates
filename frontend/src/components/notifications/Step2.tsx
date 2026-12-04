import { apiFetch } from "../../api/apiHelper";
import { useAssetPrefix } from "../../store/assetPrefixStore";

export default function TestMessage({
  closeModal,
}: {
  closeModal: () => void;
}) {
  const assetPrefix = useAssetPrefix((state) => state.assetPrefix);

  async function promptTestMessage() {
    try {
      const response = await apiFetch("/push/test", {
        method: "POST",
      });
      const body = await response.json();
      console.log("Prompt body ", body);
    } catch (error) {
      console.log("Error requesting test message: ", error);
    }
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 py-2 px-1">
      <p className="w-full max-w-[260px] text-center text-[12px] text-ink-muted leading-relaxed">
        Check that notifications are working by sending yourself a test message.
      </p>

      <div className="flex w-full max-w-[280px] flex-col gap-3">
        <button
          className="w-full rounded-lg bg-clay px-3 py-2.5 text-xs font-medium text-cream transition-colors hover:bg-clay-dark"
          onClick={() => promptTestMessage()}
        >
          Send test message
        </button>

        <p className="text-center text-[12px] leading-relaxed text-ink-muted">
          Didn't receive it?{" "}
          <button
            type="button"
            className="text-[12px] text-ink-muted underline underline-offset-2 hover:text-ink"
            onClick={() =>
              window.open(assetPrefix + "LeetmatesNotificationsGuide.pdf")
            }
          >
            Troubleshooting guide
          </button>
        </p>
      </div>

      <button
        type="button"
        onClick={() => closeModal()}
        className="text-xs font-semibold text-clay underline underline-offset-2 hover:text-clay-dark"
      >
        I've received the message
      </button>
    </div>
  );
}
