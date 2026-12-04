"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import type { Message } from "@/lib/voice-agent";

type TranscriptProps = {
  messages: Message[];
  interim: string;
};

export function Transcript({ messages, interim }: TranscriptProps) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, interim]);

  return (
    <div
      className="h-full overflow-y-auto px-6 [mask-image:linear-gradient(to_bottom,transparent,#000_3rem,#000_calc(100%-1.5rem),transparent)] [scrollbar-width:none]"
      aria-live="polite"
    >
      <div className="mx-auto flex max-w-xl flex-col gap-5 py-12">
        {messages.map((m) => (
          <MessageRow key={m.id} message={m} />
        ))}
        {interim && (
          <p className="ml-auto max-w-[85%] text-right text-sm text-muted-foreground/70 italic">
            {interim}
          </p>
        )}
        <div ref={endRef} />
      </div>
    </div>
  );
}

function MessageRow({ message }: { message: Message }) {
  if (message.role === "user") {
    return (
      <p className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-muted px-4 py-2.5 text-sm text-foreground/90 animate-in fade-in slide-in-from-bottom-1 duration-300">
        {message.text}
      </p>
    );
  }

  const waiting = message.state === "streaming" && !message.text;

  return (
    <div className="max-w-[92%] animate-in fade-in slide-in-from-bottom-1 duration-300">
      <p
        className={cn(
          "text-[15px] leading-relaxed text-pretty",
          message.state === "error" ? "text-destructive" : "text-foreground",
          message.state === "interrupted" && "text-muted-foreground",
        )}
      >
        {waiting ? (
          <span className="inline-flex gap-1 align-middle" aria-label="Thinking">
            {[0, 150, 300].map((delay) => (
              <span
                key={delay}
                className="size-1.5 animate-pulse rounded-full bg-muted-foreground"
                style={{ animationDelay: `${delay}ms` }}
              />
            ))}
          </span>
        ) : (
          message.text
        )}
        {message.state === "streaming" && message.text && (
          <span className="ml-0.5 inline-block h-[1.1em] w-[2px] translate-y-[3px] animate-blink bg-primary" />
        )}
      </p>
      {message.state === "interrupted" && (
        <span className="mt-1.5 inline-block font-mono text-[10px] tracking-widest text-muted-foreground/70 uppercase">
          interrupted
        </span>
      )}
    </div>
  );
}
