"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/guards";
import { validateViewerAccess } from "@/server/services/live-screen-service";
import {
  setPresentationParticipant,
  setScreenShareEmergencyHide,
  stepPresentationParticipant,
} from "@/server/services/live-presentation-service";
import { notifyPresentationFocusRefresh, type FocusNotifySource } from "@/server/live-screen/focus-notify";

async function pushPresentationFocusAfterDb(matchId: string, source: FocusNotifySource) {
  const traceId = randomUUID();
  console.info("[live-screen-trace]", JSON.stringify({ traceId, contestSessionId: matchId, phase: "db-committed", source }));
  const notify = await notifyPresentationFocusRefresh(matchId, { traceId, source });
  return { traceId, notifyOk: notify.ok, notifyVia: notify.ok ? notify.via : null };
}

async function revalidateGroupRankingPitchSurfaces(matchId: string) {
  revalidatePath(`/admin/bracket/${matchId}`);
  revalidatePath(`/admin/bracket/${matchId}/man-hinh`);
  revalidatePath("/stage/venue");
  revalidatePath("/overlay/current-match");
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { competitionId: true },
  });
  if (!match) return;
  const run = await prisma.finalsRehearsalRun.findFirst({
    where: { competitionId: match.competitionId, status: "ACTIVE" },
    select: { id: true },
  });
  if (!run) return;
  revalidatePath(`/admin/finals-rehearsal/${run.id}`);
  revalidatePath(`/admin/finals-rehearsal/${run.id}/man-hinh`);
  revalidatePath(`/admin/finals-rehearsal/${run.id}/venue`);
  revalidatePath(`/admin/finals-rehearsal/${run.id}/overlay`);
}

const commentSchema = z.object({
  contestSessionId: z.string().min(1),
  registrationId: z.string().min(1),
  content: z.string().trim().min(1, "Vui lòng nhập nội dung.").max(2_000, "Bình luận tối đa 2.000 ký tự."),
});

export type LiveCommentResult = {
  ok: boolean;
  message: string;
  comment?: { id: string; content: string; authorName: string; createdAt: string };
};

export async function addLiveCommentAction(input: {
  contestSessionId: string;
  registrationId: string;
  content: string;
}): Promise<LiveCommentResult> {
  try {
    const user = await requirePermission("operations:control");
    const parsed = commentSchema.parse(input);
    const { registration } = await validateViewerAccess({
      roles: user.roles,
      userId: user.id,
      contestSessionId: parsed.contestSessionId,
      registrationId: parsed.registrationId,
    });
    const note = await prisma.internalNote.create({
      data: {
        registrationId: registration.id,
        contestSessionId: parsed.contestSessionId,
        authorId: user.id,
        body: parsed.content,
      },
      include: { author: true },
    });
    revalidatePath(`/admin/bracket/${parsed.contestSessionId}/theo-doi/${parsed.registrationId}`);
    return {
      ok: true,
      message: "Đã lưu bình luận.",
      comment: {
        id: note.id,
        content: note.body,
        authorName: note.author.name || note.author.email,
        createdAt: note.createdAt.toISOString(),
      },
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Không lưu được bình luận." };
  }
}

export async function setEmergencyHideAction(input: {
  matchParticipantId: string;
  hidden: boolean;
  matchId: string;
}): Promise<{ ok: boolean; message: string; focusPushOk?: boolean; traceId?: string }> {
  try {
    await setScreenShareEmergencyHide(input.matchParticipantId, input.hidden);
    await revalidateGroupRankingPitchSurfaces(input.matchId);
    const push = await pushPresentationFocusAfterDb(input.matchId, "emergency-hide");
    return {
      ok: true,
      message: input.hidden ? "Đã ẩn khẩn luồng màn hình." : "Đã bật lại luồng màn hình.",
      focusPushOk: push.notifyOk,
      traceId: push.traceId,
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Không cập nhật được trạng thái ẩn." };
  }
}

export async function setPresentationParticipantAction(input: {
  matchId: string;
  matchParticipantId: string | null;
}): Promise<{ ok: boolean; message: string; focusPushOk?: boolean; traceId?: string }> {
  try {
    await setPresentationParticipant(input.matchId, input.matchParticipantId);
    await revalidateGroupRankingPitchSurfaces(input.matchId);
    const push = await pushPresentationFocusAfterDb(input.matchId, "pitch");
    return { ok: true, message: "Đã cập nhật đội đang pitch.", focusPushOk: push.notifyOk, traceId: push.traceId };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Không cập nhật được đội pitch." };
  }
}

export async function stepPresentationParticipantAction(input: {
  matchId: string;
  direction: -1 | 1;
}): Promise<{ ok: boolean; message: string; focusPushOk?: boolean; traceId?: string }> {
  try {
    await stepPresentationParticipant(input.matchId, input.direction);
    await revalidateGroupRankingPitchSurfaces(input.matchId);
    const push = await pushPresentationFocusAfterDb(input.matchId, "step-pitch");
    return { ok: true, message: "Đã chuyển đội pitch.", focusPushOk: push.notifyOk, traceId: push.traceId };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Không chuyển được đội pitch." };
  }
}
