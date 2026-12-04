"use client";

import { useEffect, useState } from "react";
import { VoiceAgent, type AgentStatus, type Message } from "@/lib/voice-agent";

export function useVoiceAgent() {
  const [status, setStatus] = useState<AgentStatus>("idle");
  const [active, setActive] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(0);

  const [agent] = useState(
    () =>
      new VoiceAgent({
        onStatus: setStatus,
        onActive: setActive,
        onMessages: setMessages,
        onInterim: setInterim,
        onError: setError,
        onAccessDenied: () => setAccessDenied((n) => n + 1),
      }),
  );

  useEffect(() => () => agent.stop(), [agent]);

  return { agent, status, active, messages, interim, error, accessDenied };
}
