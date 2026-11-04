/** Shown when pitch focus is reconciling (e.g. emergency hide or stale overlay context). */
export function LiveScreenPitchSyncPlaceholder({ variant = "overlay" }: { variant?: "overlay" | "venue" }) {
  const overlay = variant === "overlay";
  return (
    <div
      className={
        overlay
          ? "inline-flex max-w-3xl flex-col gap-2 rounded-2xl border border-amber-400/40 bg-black/90 px-6 py-5 text-amber-100 shadow-2xl"
          : "flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-amber-500/50 bg-[#fffaf8] p-8 text-center text-[#0b1f3a]"
      }
      data-testid="live-screen-pitch-sync-placeholder"
    >
      <p className={overlay ? "text-lg font-semibold" : "text-2xl font-semibold"}>Đang cập nhật luồng pitch</p>
      <p className={overlay ? "text-sm text-amber-100/85" : "text-sm text-slate-600"}>
        Có thể do ẩn khẩn cấp hoặc chuyển đội — không hiển thị video cho đến khi đồng bộ xong.
      </p>
    </div>
  );
}
