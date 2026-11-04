import { getEnv } from "@/config/env";

/** Production hostnames served in parallel (no cross-domain redirect). */
export const DEFAULT_PRODUCTION_HOSTS = [
  "ai-arena-vietnam.cloud",
  "www.ai-arena-vietnam.cloud",
  "ai-arena-vietnam.uet.edu.vn",
  "ai-arena-vietnam.vnu.edu.vn",
] as const;

function parseHostnameList(raw: string | undefined): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

function hostnamesFromLiveScreenOrigins(origins: string | undefined): string[] {
  if (!origins?.trim()) return [];
  const hosts: string[] = [];
  for (const part of origins.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    try {
      hosts.push(new URL(trimmed).hostname.toLowerCase());
    } catch {
      /* ignore malformed origin */
    }
  }
  return hosts;
}

/** Hostnames allowed for HTTP Host / signaling Origin (whitelist). */
export function allowedAppHostnames(): string[] {
  const env = getEnv();
  const fromEnv = parseHostnameList(env.APP_ALLOWED_HOSTS ?? process.env.APP_ALLOWED_HOSTS);
  if (fromEnv.length) return [...new Set(fromEnv)];

  const fromLive = hostnamesFromLiveScreenOrigins(env.LIVE_SCREEN_ALLOWED_ORIGINS);
  if (fromLive.length) return [...new Set(fromLive)];

  try {
    return [new URL(env.APP_URL).hostname.toLowerCase()];
  } catch {
    return [...DEFAULT_PRODUCTION_HOSTS];
  }
}

export function allowedAppOrigins(): string[] {
  return allowedAppHostnames().map((host) => `https://${host}`);
}

export function isAllowedAppHostname(hostHeader: string | null | undefined): boolean {
  if (!hostHeader) return false;
  const host = hostHeader.split(",")[0]?.trim().split(":")[0]?.toLowerCase() ?? "";
  if (!host) return false;
  return allowedAppHostnames().includes(host);
}
