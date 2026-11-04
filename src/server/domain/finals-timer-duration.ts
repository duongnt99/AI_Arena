import { formatTimerClock } from "@/server/domain/match-setup";

export const MIN_FINALS_TIMER_SECONDS = 1;
export const MAX_FINALS_TIMER_SECONDS = 4 * 60 * 60;

export type FinalsTimerKind = "SPRINT" | "PITCH" | "VERDICT";

export const FINALS_TIMER_FIELD_NAMES: Record<FinalsTimerKind, keyof {
  sprintDurationSeconds: number;
  pitchDurationSeconds: number;
  verdictDurationSeconds: number;
}> = {
  SPRINT: "sprintDurationSeconds",
  PITCH: "pitchDurationSeconds",
  VERDICT: "verdictDurationSeconds",
};

export function formatDurationPreview(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  if (safe >= 3600) {
    const hours = Math.floor(safe / 3600);
    const minutes = Math.floor((safe % 3600) / 60);
    const seconds = safe % 60;
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return formatTimerClock(safe);
}

export function secondsToDurationInput(totalSeconds: number): string {
  return formatTimerClock(Math.max(0, Math.floor(totalSeconds)));
}

export function parseFinalsDurationInput(raw: string, fieldLabel = "Thời lượng"): number {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error(`${fieldLabel}: vui lòng nhập thời lượng (mm:ss hoặc số phút).`);
  }

  let totalSeconds: number;
  if (/^\d+$/.test(trimmed)) {
    const minutes = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(minutes) || minutes <= 0) {
      throw new Error(`${fieldLabel}: số phút phải lớn hơn 0.`);
    }
    totalSeconds = minutes * 60;
  } else if (/^\d+:\d{1,2}$/.test(trimmed)) {
    const [minutesPart, secondsPart] = trimmed.split(":");
    const minutes = Number.parseInt(minutesPart, 10);
    const seconds = Number.parseInt(secondsPart, 10);
    if (seconds >= 60) {
      throw new Error(`${fieldLabel}: giây phải nhỏ hơn 60 (định dạng mm:ss).`);
    }
    totalSeconds = minutes * 60 + seconds;
  } else if (/^\d+:\d{2}:\d{2}$/.test(trimmed)) {
    const [hoursPart, minutesPart, secondsPart] = trimmed.split(":");
    const hours = Number.parseInt(hoursPart, 10);
    const minutes = Number.parseInt(minutesPart, 10);
    const seconds = Number.parseInt(secondsPart, 10);
    if (minutes >= 60 || seconds >= 60) {
      throw new Error(`${fieldLabel}: định dạng h:mm:ss không hợp lệ.`);
    }
    totalSeconds = hours * 3600 + minutes * 60 + seconds;
  } else {
    throw new Error(`${fieldLabel}: dùng mm:ss (ví dụ 45:00), h:mm:ss, hoặc chỉ số phút (ví dụ 45).`);
  }

  if (totalSeconds < MIN_FINALS_TIMER_SECONDS || totalSeconds > MAX_FINALS_TIMER_SECONDS) {
    throw new Error(
      `${fieldLabel}: thời lượng phải từ ${MIN_FINALS_TIMER_SECONDS} đến ${MAX_FINALS_TIMER_SECONDS} giây.`,
    );
  }
  return totalSeconds;
}

export function parseFinalsDurationFields(formData: FormData): {
  sprintDurationSeconds: number;
  pitchDurationSeconds: number;
  verdictDurationSeconds: number;
} {
  return {
    sprintDurationSeconds: parseFinalsDurationInput(
      String(formData.get("sprintDurationInput") ?? formData.get("sprintDurationSeconds") ?? ""),
      "Phần thi thực hành",
    ),
    pitchDurationSeconds: parseFinalsDurationInput(
      String(formData.get("pitchDurationInput") ?? formData.get("pitchDurationSeconds") ?? ""),
      "Phần thuyết trình",
    ),
    verdictDurationSeconds: parseFinalsDurationInput(
      String(formData.get("verdictDurationInput") ?? formData.get("verdictDurationSeconds") ?? ""),
      "Phần công bố kết quả",
    ),
  };
}
