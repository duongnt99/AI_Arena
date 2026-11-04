"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function TheaterVideoShell({
  children,
  className,
  aspectClass = "aspect-video",
}: {
  children: React.ReactNode;
  className?: string;
  aspectClass?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [theater, setTheater] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      try {
        await el.requestFullscreen();
        setFullscreen(true);
      } catch {
        setTheater(true);
      }
    } else {
      await document.exitFullscreen();
      setFullscreen(false);
    }
  }, []);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setTheater(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (theater && !fullscreen) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-black">
        <div className="flex justify-end gap-2 p-2">
          <Button type="button" size="sm" variant="outline" onClick={() => setTheater(false)}>
            Thoát phóng to
          </Button>
          <Button type="button" size="sm" onClick={() => void toggleFullscreen()}>
            <Maximize2 className="mr-1 h-4 w-4" /> Toàn màn hình
          </Button>
        </div>
        <div className={cn("mx-auto flex w-full max-w-[min(100vw,177.78vh)] flex-1 items-center justify-center", aspectClass)}>
          {children}
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className={cn("relative", aspectClass, className, fullscreen && "bg-black")}>
      <div className="absolute right-2 top-2 z-20 flex gap-1">
        <Button type="button" size="sm" variant="outline" className="h-8 bg-black/50 text-white" onClick={() => setTheater(true)}>
          Phóng to
        </Button>
        <Button type="button" size="sm" variant="outline" className="h-8 bg-black/50 text-white" onClick={() => void toggleFullscreen()}>
          {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </Button>
      </div>
      <div className="h-full w-full">{children}</div>
    </div>
  );
}
