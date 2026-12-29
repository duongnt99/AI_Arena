"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { CaptchaPublicConfig } from "@/lib/captcha";
import { Input, Label } from "@/components/ui/form";

declare global {
  interface Window {
    turnstile?: {
      render: (
        element: HTMLElement,
        options: {
          sitekey: string;
          callback?: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
        },
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

const TURNSTILE_SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

function MathCaptchaFields({ question, token }: { question: string; token: string }) {
  return (
    <div>
      <Label htmlFor="captchaAnswer">Xác minh: {question}</Label>
      <input type="hidden" name="captchaToken" value={token} />
      <Input
        id="captchaAnswer"
        name="captchaAnswer"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        required
        className="mt-1"
        placeholder="Nhập kết quả"
      />
    </div>
  );
}

function TurnstileCaptchaFields({ siteKey }: { siteKey: string }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [token, setToken] = useState("");
  const reactId = useId();

  useEffect(() => {
    let cancelled = false;

    function renderWidget() {
      if (cancelled || !hostRef.current || !window.turnstile) return;
      if (widgetIdRef.current) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
      widgetIdRef.current = window.turnstile.render(hostRef.current, {
        sitekey: siteKey,
        callback: (value) => setToken(value),
        "expired-callback": () => setToken(""),
        "error-callback": () => setToken(""),
      });
    }

    const existing = document.querySelector<HTMLScriptElement>(`script[src="${TURNSTILE_SCRIPT}"]`);
    if (window.turnstile) {
      renderWidget();
    } else if (existing) {
      existing.addEventListener("load", renderWidget);
    } else {
      const script = document.createElement("script");
      script.src = TURNSTILE_SCRIPT;
      script.async = true;
      script.onload = () => renderWidget();
      document.head.appendChild(script);
    }

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, reactId]);

  return (
    <div>
      <input type="hidden" name="cf-turnstile-response" value={token} />
      <div ref={hostRef} className="cf-turnstile" />
      {!token ? <p className="mt-2 text-xs text-slate-500">Hoàn thành xác minh trước khi gửi.</p> : null}
    </div>
  );
}

export function CaptchaFields({ captcha }: { captcha: CaptchaPublicConfig }) {
  if (!captcha.enabled) return null;
  if (captcha.mode === "turnstile") {
    return <TurnstileCaptchaFields siteKey={captcha.siteKey} />;
  }
  return <MathCaptchaFields question={captcha.question} token={captcha.token} />;
}
