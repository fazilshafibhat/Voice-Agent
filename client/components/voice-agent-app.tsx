"use client";

import { useCallback, useEffect } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ModeToggle } from "@/components/ui/mode-toggle";
import { Orb } from "@/components/orb";
import { Transcript } from "@/components/transcript";
import { Composer } from "@/components/composer";
import { useVoiceAgent } from "@/hooks/use-voice-agent";
import { cn } from "@/lib/utils";
import type { AgentStatus } from "@/lib/voice-agent";

const STATUS_LABEL: Record<AgentStatus, string> = {
  idle: "Tap to talk",
  starting: "Allow the microphone",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
};

export function VoiceAgentApp({ onAccessDenied }: { onAccessDenied: () => void }) {
  const { agent, status, active, messages, interim, error, accessDenied } = useVoiceAgent();

  // The server refused the stored access code: ask for it again.
  useEffect(() => {
    if (accessDenied > 0) onAccessDenied();
  }, [accessDenied, onAccessDenied]);
  const getLevel = useCallback(() => agent.level, [agent]);
  const toggle = () => (active ? agent.stop() : void agent.start());
  const empty = messages.length === 0 && !interim;

  return (
    <main className="relative flex h-dvh flex-col overflow-hidden">
      <header className="flex items-center justify-between px-5 py-4 sm:px-8">
        <div className="flex items-center gap-2.5">
          <span className="size-2 rounded-full bg-primary shadow-[0_0_12px_var(--primary)]" />
          <span className="text-sm font-medium tracking-tight">Voice Agent</span>
        </div>
        <div className="flex items-center gap-1">
          {!empty && (
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full text-muted-foreground hover:text-foreground"
              onClick={() => agent.clear()}
              aria-label="New conversation"
            >
              <RotateCcw />
            </Button>
          )}
          <ModeToggle />
        </div>
      </header>

      <section
        className={cn(
          "flex flex-col items-center gap-5 transition-all duration-700 ease-out",
          empty ? "flex-1 justify-center pb-24" : "flex-none pt-2",
        )}
      >
        <div className={cn("transition-transform duration-700 ease-out", !empty && "scale-75 -my-6")}>
          <Orb status={status} active={active} getLevel={getLevel} onClick={toggle} />
        </div>
        <div className="flex h-5 items-center gap-2 font-mono text-[11px] tracking-[0.2em] text-muted-foreground uppercase">
          <span
            className={cn(
              "size-1.5 rounded-full transition-colors",
              status === "idle" ? "bg-muted-foreground/40" : "bg-primary",
              (status === "listening" || status === "starting") && "animate-pulse",
            )}
          />
          {STATUS_LABEL[status]}
        </div>
        {empty && (
          <p className="max-w-xs text-center text-sm text-balance text-muted-foreground/80">
            Ask anything out loud. Talk over the agent anytime to cut in.
          </p>
        )}
      </section>

      {!empty && (
        <div className="min-h-0 flex-1">
          <Transcript messages={messages} interim={interim} />
        </div>
      )}

      <footer className="px-4 pt-2 pb-5 sm:pb-8">
        {error && (
          <p
            role="alert"
            className="mx-auto mb-3 max-w-xl text-center text-xs text-destructive animate-in fade-in"
          >
            {error}
          </p>
        )}
        <Composer
          active={active}
          busy={status === "thinking" || status === "speaking"}
          onToggleMic={toggle}
          onSend={(text) => void agent.send(text)}
          onInterrupt={() => agent.interrupt()}
        />
      </footer>
    </main>
  );
}
