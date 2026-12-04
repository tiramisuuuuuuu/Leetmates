export default function DeleteAccount({
  setConfirmDelete,
  deleting,
}: {
  setConfirmDelete: (confirmDelete: boolean) => void;
  deleting: boolean;
}) {
  return (
    <>
      <div className="flex flex-col gap-3 p-4 text-ink">
        <div className="rounded-xl border border-ink/10 bg-cream-accent p-3">
          <p className="text-xs font-semibold text-ink">Delete your account</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            This permanently removes your profile, profile images, and related
            account data. You will no longer be able to use this account.
          </p>
        </div>
        <button
          type="button"
          disabled={deleting}
          onClick={() => setConfirmDelete(true)}
          className="rounded-lg border border-red-700 bg-cream px-3 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-700 hover:text-white disabled:opacity-50"
        >
          Delete my account
        </button>
      </div>
    </>
  );
}
