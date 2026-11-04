import { DuelCanvas } from "@/components/live/duel/duel-canvas";
import { DEFAULT_DUEL_SCENE, DUEL_LAYOUTS, STANDBY_DUEL_SCENE, type DuelLayout } from "@/server/domain/live-duel";

const MOCK_TEAMS = {
  A: { displayName: "Đội Alpha", institution: "VNU-UET" },
  B: { displayName: "Đội Beta", institution: "VNU-HCM" },
};

function resolveLayout(raw: string | undefined): DuelLayout {
  if (raw && (DUEL_LAYOUTS as readonly string[]).includes(raw)) return raw as DuelLayout;
  return "DUEL";
}

/** Public static Live Duel layout preview for visual QA (mock teams, no WebRTC). */
export default async function LiveDuelUiPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ layout?: string; rehearsal?: string }>;
}) {
  const params = await searchParams;
  const layout = resolveLayout(params.layout);
  const isRehearsal = params.rehearsal === "1";
  const scene = layout === "STANDBY" ? STANDBY_DUEL_SCENE : { ...DEFAULT_DUEL_SCENE, layout };

  return (
    <main className="min-h-screen bg-[#fffdfb] p-0">
      <DuelCanvas
        scene={scene}
        teams={MOCK_TEAMS}
        viewers={null}
        isRehearsal={isRehearsal}
        variant="stage"
        testId="duel-canvas"
      />
    </main>
  );
}
