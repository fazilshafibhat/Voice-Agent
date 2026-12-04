"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { checkAccess, setAccessCode } from "@/lib/api";

type AccessGateProps = {
  children: (lock: () => void) => React.ReactNode;
};

/** Covers the app with a code prompt when the server has ACCESS_CODE set. */
export function AccessGate({ children }: AccessGateProps) {
  const [locked, setLocked] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    checkAccess()
      .then((result) => {
        if (result.required && !result.ok) {
          setAccessCode("");
          setLocked(true);
        }
      })
      .catch(() => {
        // The API is unreachable; the app will show its own error on first use.
      });
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = code.trim();
    if (!value) return;
    setChecking(true);
    setError("");
    try {
      const result = await checkAccess(value);
      if (result.ok) {
        setAccessCode(value);
        setLocked(false);
        setCode("");
      } else {
        setError("That code isn't right.");
      }
    } catch {
      setError("Couldn't reach the server. Try again.");
    } finally {
      setChecking(false);
    }
  }

  const lock = useCallback(() => {
    setAccessCode("");
    setLocked(true);
  }, []);

  return (
    <>
      <div aria-hidden={locked} inert={locked} className={locked ? "pointer-events-none blur-md" : undefined}>
        {children(lock)}
      </div>

      {locked && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-background/60 px-6 animate-in fade-in duration-300">
          <form
            onSubmit={submit}
            className="flex w-full max-w-sm flex-col items-center gap-5 text-center animate-in fade-in zoom-in-95 duration-300"
          >
            <span className="grid size-12 place-items-center rounded-full bg-primary/15 text-primary">
              <LockKeyhole className="size-5" />
            </span>
            <div className="space-y-1.5">
              <h1 className="text-lg font-medium tracking-tight">Enter access code</h1>
              <p className="text-sm text-muted-foreground">This voice agent is private. Ask the owner for the code.</p>
            </div>

            <div className="flex w-full items-center gap-1.5 rounded-full border bg-card/60 p-1.5 shadow-sm backdrop-blur-xl focus-within:border-ring/40">
              <input
                type="password"
                autoFocus
                autoComplete="current-password"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Access code"
                aria-label="Access code"
                className="min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground/70"
              />
              <Button
                type="submit"
                size="icon-lg"
                disabled={!code.trim() || checking}
                aria-label="Unlock"
                className="rounded-full"
              >
                <ArrowRight />
              </Button>
            </div>

            <p role="alert" className="h-4 text-xs text-destructive">
              {error}
            </p>
          </form>
        </div>
      )}
    </>
  );
}
