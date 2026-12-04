"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import type { AgentStatus } from "@/lib/voice-agent";

type OrbProps = {
  status: AgentStatus;
  active: boolean;
  getLevel: () => number;
  onClick: () => void;
};

/** The central control: glows with your voice, spins while thinking, pulses while speaking. */
export function Orb({ status, active, getLevel, onClick }: OrbProps) {
  const ref = useRef<HTMLButtonElement>(null);

  // Drive --level from the mic every frame without re-rendering React.
  useEffect(() => {
    let raf = 0;
    let smooth = 0;
    const loop = () => {
      const target = status === "listening" ? Math.min(getLevel() * 5, 1) : 0;
      smooth += (target - smooth) * 0.18;
      ref.current?.style.setProperty("--level", smooth.toFixed(3));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [status, getLevel]);

  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-label={active ? "Stop listening" : "Start talking"}
      aria-pressed={active}
      className="group relative grid size-56 place-items-center rounded-full outline-none [--level:0] focus-visible:ring-3 focus-visible:ring-ring/30 sm:size-64"
    >
      {/* Soft glow that grows with your voice. */}
      <span
        aria-hidden
        className={cn(
          "absolute inset-6 rounded-full bg-primary blur-3xl transition-opacity duration-700",
          active || status !== "idle" ? "opacity-35" : "opacity-10 group-hover:opacity-20",
        )}
        style={{ transform: "scale(calc(1 + var(--level) * 0.35))" }}
      />

      {/* Live ring: shows the mic is on. */}
      <span
        aria-hidden
        className={cn(
          "absolute inset-3 rounded-full border-2 border-primary/50 transition-all duration-500",
          active && status !== "thinking" ? "opacity-100" : "opacity-0",
        )}
        style={{ scale: "calc(1 + var(--level) * 0.08)" }}
      />

      {/* Thinking ring. */}
      <span
        aria-hidden
        className={cn(
          "absolute inset-2 rounded-full transition-opacity duration-500",
          "bg-[conic-gradient(from_0deg,transparent_0%,var(--primary)_25%,transparent_50%)] animate-orb-spin",
          "[mask:radial-gradient(farthest-side,transparent_calc(100%-2px),#000_calc(100%-1px))]",
          status === "thinking" ? "opacity-100" : "opacity-0",
        )}
      />

      {/* Core. */}
      <span
        aria-hidden
        className={cn(
          "relative size-40 rounded-full sm:size-44",
          "bg-[radial-gradient(circle_at_32%_28%,color-mix(in_oklch,var(--primary),white_45%)_0%,var(--primary)_38%,color-mix(in_oklch,var(--primary),black_55%)_100%)]",
          "shadow-[inset_0_-12px_30px_rgb(0_0_0/0.25),0_20px_60px_-20px_var(--primary)]",
          "transition-[filter,opacity] duration-700",
          status === "speaking" ? "animate-orb-speak" : "animate-orb-breathe",
          !active && status === "idle" && "opacity-80 saturate-50 group-hover:saturate-100",
        )}
        style={{ scale: "calc(1 + var(--level) * 0.12)" }}
      />
    </button>
  );
}
