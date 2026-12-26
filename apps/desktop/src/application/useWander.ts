import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { WanderSession, type WanderHost } from "./wander";

export function useWander(host: WanderHost, eligible: boolean) {
  const session = useMemo(() => new WanderSession(host), [host]);
  const [direction, setDirection] = useState<"left" | "right" | null>(null);
  const [suspended, setSuspended] = useState(false);
  const [resumeRevision, setResumeRevision] = useState(0);
  const lastAttempt = useRef(performance.now());
  const timer = useRef<number | undefined>(undefined);
  const epoch = useRef(0);
  const cancel = useCallback(() => {
    ++epoch.current;
    window.clearTimeout(timer.current);
    setDirection(null);
    void session.cancel().catch(() => undefined);
  }, [session]);
  useEffect(() => {
    const visibility = () => { setSuspended(document.hidden); if (document.hidden) cancel(); };
    const blur = () => cancel();
    const focus = () => setResumeRevision((revision) => revision + 1);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("blur", blur);
    window.addEventListener("focus", focus);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("blur", blur);
      window.removeEventListener("focus", focus);
    };
  }, [cancel]);
  useEffect(() => {
    cancel();
    if (!eligible || suspended || document.hidden) return;
    const generation = epoch.current;
    const schedule = () => {
      if (generation !== epoch.current) return;
      timer.current = window.setTimeout(() => { void start(); }, Math.max(0, 90_000 - (performance.now() - lastAttempt.current)));
    };
    const start = async () => {
      lastAttempt.current = performance.now();
      const sign = Math.random() < 0.5 ? -1 : 1;
      try {
        if (!await session.begin(sign, 18 + Math.random() * 12)) return;
        if (generation !== epoch.current) { await session.cancel(); return; }
        setDirection(sign === -1 ? "left" : "right");
        const step = async () => {
          try {
            if (generation !== epoch.current) return;
            const active = await session.step();
            if (generation !== epoch.current) return;
            if (active) timer.current = window.setTimeout(() => { void step(); }, 40);
            else { setDirection(null); await session.cancel(); schedule(); }
          } catch {
            if (generation !== epoch.current) return;
            setDirection(null); await session.cancel().catch(() => undefined); schedule();
          }
        };
        await step();
      } catch { schedule(); }
    };
    schedule();
    return cancel;
  }, [cancel, eligible, session, suspended, resumeRevision]);
  return { direction, cancel };
}
