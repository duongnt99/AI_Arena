"use server";

import { requirePermission } from "@/lib/auth/guards";
import type { Role } from "@/server/domain/permissions";
import {
  saveDuelPreview,
  setDuelEnabled,
  setDuelProgramStandby,
  takeDuelPreviewToProgram,
  type DuelContext,
} from "@/server/services/live-duel-service";

export type LiveDuelActionResult = { ok: true; context: DuelContext } | { ok: false; message: string };

async function run(action: (user: { id: string; roles: Role[] }) => Promise<DuelContext>): Promise<LiveDuelActionResult> {
  try {
    // Server-side authority check: operators only (SUPER_ADMIN / ADMIN / TECH_OPERATOR).
    const user = await requirePermission("operations:control");
    return { ok: true, context: await action({ id: user.id, roles: user.roles as Role[] }) };
  } catch (error) {
    if (error instanceof Error && (error as { digest?: string }).digest?.startsWith("NEXT_REDIRECT")) throw error;
    return { ok: false, message: error instanceof Error ? error.message : "Không thực hiện được thao tác." };
  }
}

export async function setLiveDuelEnabledAction(input: { matchId: string; enabled: boolean }) {
  return run((user) => setDuelEnabled({ matchId: input.matchId, enabled: input.enabled, userId: user.id, roles: user.roles }));
}

export async function saveLiveDuelPreviewAction(input: { matchId: string; scene: unknown }) {
  return run((user) => saveDuelPreview({ matchId: input.matchId, scene: input.scene, roles: user.roles }));
}

export async function takeLiveDuelToProgramAction(input: { matchId: string; expectedProgramVersion?: number }) {
  return run((user) =>
    takeDuelPreviewToProgram({
      matchId: input.matchId,
      expectedProgramVersion: input.expectedProgramVersion,
      userId: user.id,
      roles: user.roles,
    }),
  );
}

export async function setLiveDuelStandbyAction(input: { matchId: string }) {
  return run((user) => setDuelProgramStandby({ matchId: input.matchId, userId: user.id, roles: user.roles }));
}
