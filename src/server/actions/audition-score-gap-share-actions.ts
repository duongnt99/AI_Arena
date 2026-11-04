"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/guards";
import { getProductionCompetition } from "@/server/services/competition-service";
import { syncAuditionScoreGapToGoogleSheets } from "@/server/services/audition-score-gap-export-service";
import { writeAuditLog } from "@/lib/audit";
import { getGoogleSheetsRuntimeInfo } from "@/server/integrations/google-sheets/config";

export type AuditionGapSheetsSyncState = {
  ok: boolean;
  message: string;
  rowCount?: number;
  spreadsheetUrl?: string;
};

export async function syncAuditionGapGoogleSheetsAction(
  _previous?: AuditionGapSheetsSyncState,
): Promise<AuditionGapSheetsSyncState> {
  const user = await requirePermission("review:assign");
  const runtime = getGoogleSheetsRuntimeInfo();
  if (!runtime.configured) {
    return { ok: false, message: runtime.message };
  }

  const competition = await getProductionCompetition();
  if (!competition) {
    return { ok: false, message: "Chưa có cuộc thi production." };
  }

  try {
    const result = await syncAuditionScoreGapToGoogleSheets({ competitionId: competition.id });
    if (!result.ok) {
      return {
        ok: false,
        message: `Thiếu cấu hình Google Sheets: ${result.missing.join(", ")}`,
      };
    }
    await writeAuditLog({
      actorUserId: user.id,
      competitionId: competition.id,
      action: "audition.gap_sheet_sync",
      entityType: "Competition",
      entityId: competition.id,
      after: {
        rowCount: result.rowCount,
        spreadsheetId: result.spreadsheetId,
        sheetName: result.sheetName,
        updatedAtLabel: result.updatedAtLabel,
      },
    });
    revalidatePath("/admin/audition-reviewer-monitoring");
    return {
      ok: true,
      rowCount: result.rowCount,
      spreadsheetUrl: result.spreadsheetUrl,
      message: `Đã đồng bộ ${result.rowCount} bài vào Google Sheets (${result.sheetName}) lúc ${result.updatedAtLabel}.`,
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Không thể đồng bộ Google Sheets.",
    };
  }
}
