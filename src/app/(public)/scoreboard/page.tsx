import { getProductionCompetition } from "@/server/services/competition-service";
import { getPublicFinalsArenaPayload } from "@/server/services/public-finals-arena-service";
import { Card } from "@/components/ui/form";
import { PublicFinalsArenaView } from "@/components/live/public/public-finals-arena-view";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Bảng đấu trực tiếp" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const competition = await getProductionCompetition();
  if (!competition?.settings.publicScoreboardEnabled) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <h1 className="display text-4xl">Bảng đấu trực tiếp</h1>
        <Card className="mt-6">Bảng điểm chưa được mở công khai.</Card>
      </div>
    );
  }

  const initialData = await getPublicFinalsArenaPayload();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:py-12">
      <h1 className="display text-3xl sm:text-4xl">Live Arena</h1>
      <p className="mt-2 max-w-3xl text-slate-600">
        Vòng chung kết 8 → 4 → 2 → Vô địch. Kết quả đi tiếp chỉ hiển thị sau khi Ban Tổ chức công bố (Publish).
      </p>
      <div className="mt-8">
        <PublicFinalsArenaView initialData={initialData} />
      </div>
    </div>
  );
}
