"use client";

import { useState } from "react";
import { ArrowUp, Mic, MicOff, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ComposerProps = {
  active: boolean;
  busy: boolean;
  onToggleMic: () => void;
  onSend: (text: string) => void;
  onInterrupt: () => void;
};

export function Composer({ active, busy, onToggleMic, onSend, onInterrupt }: ComposerProps) {
  const [text, setText] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text);
    setText("");
  }

  return (
    <form
      onSubmit={submit}
      className="mx-auto flex w-full max-w-xl items-center gap-1.5 rounded-full border bg-card/60 p-1.5 shadow-sm backdrop-blur-xl transition-colors focus-within:border-ring/40"
    >
      <Button
        type="button"
        variant="ghost"
        size="icon-lg"
        onClick={onToggleMic}
        aria-label={active ? "Turn microphone off" : "Turn microphone on"}
        className={cn(
          "rounded-full",
          active ? "bg-primary/15 text-primary hover:bg-primary/25 hover:text-primary" : "text-muted-foreground",
        )}
      >
        {active ? <Mic /> : <MicOff />}
      </Button>

      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={active ? "Speak, or type a message…" : "Type a message…"}
        className="min-w-0 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground/70"
        aria-label="Message"
      />

      {busy && !text ? (
        <Button
          type="button"
          variant="secondary"
          size="icon-lg"
          onClick={onInterrupt}
          aria-label="Stop reply"
          className="rounded-full"
        >
          <Square className="size-3 fill-current" />
        </Button>
      ) : (
        <Button type="submit" size="icon-lg" disabled={!text.trim()} aria-label="Send" className="rounded-full">
          <ArrowUp />
        </Button>
      )}
    </form>
  );
}
