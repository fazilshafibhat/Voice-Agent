"use client";

import { useEffect, useState } from "react";
import { VoiceAgent, type AgentStatus, type Message } from "@/lib/voice-agent";

export function useVoiceAgent() {
  const [status, setStatus] = useState<AgentStatus>("idle");
  const [active, setActive] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [agent] = useState(
    () =>
      new VoiceAgent({
        onStatus: setStatus,
        onActive: setActive,
        onMessages: setMessages,
        onInterim: setInterim,
        onError: setError,
      }),
  );

  useEffect(() => () => agent.stop(), [agent]);

  return { agent, status, active, messages, interim, error };
}
