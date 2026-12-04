"use client";

import { AccessGate } from "@/components/access-gate";
import { VoiceAgentApp } from "@/components/voice-agent-app";

export function Home() {
  return <AccessGate>{(lock) => <VoiceAgentApp onAccessDenied={lock} />}</AccessGate>;
}
