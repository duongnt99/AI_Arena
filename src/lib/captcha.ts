import { createHmac, timingSafeEqual } from "node:crypto";
import { getEnv } from "@/config/env";

const MATH_TTL_MS = 15 * 60 * 1000;

export type CaptchaPublicConfig =
  | { enabled: false }
  | { enabled: true; mode: "turnstile"; siteKey: string }
  | { enabled: true; mode: "math"; question: string; token: string };

function captchaFlagEnabled() {
  return String(getEnv().CAPTCHA_ENABLED ?? "").toLowerCase() === "true";
}

export function isCaptchaEnabled() {
  return captchaFlagEnabled();
}

export function getTurnstileSiteKey() {
  return getEnv().TURNSTILE_SITE_KEY?.trim() || "";
}

function getTurnstileSecretKey() {
  return getEnv().TURNSTILE_SECRET_KEY?.trim() || "";
}

function signingSecret() {
  return getEnv().AUTH_SECRET;
}

function signPayload(payload: string) {
  return createHmac("sha256", signingSecret()).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/** Prefer Cloudflare Turnstile when keys exist; otherwise signed math challenge. */
export function createCaptchaChallenge(): CaptchaPublicConfig {
  if (!captchaFlagEnabled()) return { enabled: false };

  const siteKey = getTurnstileSiteKey();
  const secret = getTurnstileSecretKey();
  if (siteKey && secret) {
    return { enabled: true, mode: "turnstile", siteKey };
  }

  const a = 2 + Math.floor(Math.random() * 8);
  const b = 1 + Math.floor(Math.random() * 9);
  const exp = Date.now() + MATH_TTL_MS;
  const payload = `${a}.${b}.${exp}`;
  const token = `${payload}.${signPayload(payload)}`;
  return { enabled: true, mode: "math", question: `${a} + ${b} = ?`, token };
}

export async function verifyCaptchaSubmission(formData: FormData): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!captchaFlagEnabled()) return { ok: true };

  const siteKey = getTurnstileSiteKey();
  const secret = getTurnstileSecretKey();
  if (siteKey && secret) {
    const token = String(formData.get("cf-turnstile-response") ?? "").trim();
    if (!token) {
      return { ok: false, message: "Vui lòng hoàn thành xác minh CAPTCHA." };
    }
    try {
      const body = new URLSearchParams({ secret, response: token });
      const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body,
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        return { ok: false, message: "Không xác minh được CAPTCHA. Vui lòng thử lại." };
      }
      const json = (await response.json()) as { success?: boolean };
      if (!json.success) {
        return { ok: false, message: "CAPTCHA không hợp lệ. Vui lòng thử lại." };
      }
      return { ok: true };
    } catch {
      return { ok: false, message: "Không xác minh được CAPTCHA. Vui lòng thử lại." };
    }
  }

  const token = String(formData.get("captchaToken") ?? "").trim();
  const answerRaw = String(formData.get("captchaAnswer") ?? "").trim();
  const answer = Number.parseInt(answerRaw, 10);
  if (!token || !Number.isFinite(answer)) {
    return { ok: false, message: "Vui lòng trả lời câu hỏi xác minh." };
  }
  const parts = token.split(".");
  if (parts.length !== 4) {
    return { ok: false, message: "Mã xác minh hết hạn. Tải lại trang và thử lại." };
  }
  const [aRaw, bRaw, expRaw, sig] = parts;
  const payload = `${aRaw}.${bRaw}.${expRaw}`;
  if (!safeEqual(signPayload(payload), sig ?? "")) {
    return { ok: false, message: "Mã xác minh không hợp lệ. Tải lại trang và thử lại." };
  }
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || Date.now() > exp) {
    return { ok: false, message: "Mã xác minh hết hạn. Tải lại trang và thử lại." };
  }
  const expected = Number(aRaw) + Number(bRaw);
  if (answer !== expected) {
    return { ok: false, message: "Câu trả lời xác minh không đúng." };
  }
  return { ok: true };
}
