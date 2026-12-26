import { useCallback, useEffect, useRef, useState } from "react";
import type { HostAdapter } from "../adapters/host";
import type { ForegroundContextPreview as Snapshot } from "../renderer/types";

type Capture = { phase: "preview" | "approved"; value: Snapshot };
// Keep no window information after expiry. A marker blocks a silent text-only send.
type Preparation = Capture | { phase: "expired" } | null;

const isFresh = (value: Snapshot) => Date.parse(value.expiresAt) > Date.now();

/** Consent has a single owner even across a late capture, window close or unmount. */
export function useConsent(host: HostAdapter, report: (notice: string | null) => void) {
  const epoch = useRef(0);
  const current = useRef<Preparation>(null);
  const [prepared, setPrepared] = useState<Preparation>(null);
  const [loading, setLoading] = useState(false);

  const release = useCallback((value: Snapshot) => {
    void host.releaseContext(value.consentId).catch(() =>
      report("一次性上下文清理失败，请关闭应用并检查临时数据目录。"));
  }, [host, report]);

  const cancel = useCallback(() => {
    epoch.current++;
    const previous = current.current;
    current.current = null;
    setPrepared(null);
    setLoading(false);
    if (previous?.phase === "expired") report(null);
    else if (previous) release(previous.value);
  }, [release, report]);

  useEffect(() => () => {
    epoch.current++;
    if (current.current && current.current.phase !== "expired") release(current.current.value);
    current.current = null;
  }, [release]);

  const expire = useCallback((capture: Capture) => {
    if (current.current !== capture) return;
    current.current = { phase: "expired" };
    setPrepared(current.current);
    release(capture.value);
    report("窗口信息已过期。请重新预览，或移除后仅发文字。");
  }, [release, report]);

  useEffect(() => {
    if (!prepared || prepared.phase === "expired") return;
    const remaining = Date.parse(prepared.value.expiresAt) - Date.now();
    const timeout = window.setTimeout(() => expire(prepared), Math.max(0, remaining));
    return () => window.clearTimeout(timeout);
  }, [expire, prepared]);

  async function request() {
    cancel();
    const ticket = epoch.current;
    setLoading(true);
    report(null);
    try {
      const value = await host.getForegroundContext();
      if (ticket !== epoch.current) {
        release(value);
        return;
      }
      const capture: Capture = { phase: "preview", value };
      current.current = capture;
      if (!isFresh(value)) expire(capture);
      else setPrepared(capture);
    } catch {
      if (ticket === epoch.current) report("无法读取窗口预览，没有发送桌面内容。");
    } finally {
      if (ticket === epoch.current) setLoading(false);
    }
  }

  function approve() {
    const capture = current.current;
    if (capture?.phase !== "preview") return;
    const { value } = capture;
    if (!isFresh(value)) return expire(capture);
    if (value.screenshotRef && !value.screenshotPreviewUrl) return;
    current.current = { phase: "approved", value };
    setPrepared(current.current);
  }

  // undefined: deliberately text-only. null: still awaiting an explicit choice.
  function take(): Snapshot | undefined | null {
    const capture = current.current;
    if (!capture) return undefined;
    if (capture.phase !== "approved") return null;
    if (!isFresh(capture.value)) {
      expire(capture);
      return null;
    }
    epoch.current++;
    current.current = null;
    setPrepared(null);
    return capture.value;
  }

  return {
    preview: prepared?.phase === "preview" ? prepared.value : null,
    approved: prepared?.phase === "approved" ? prepared.value : null,
    expired: prepared?.phase === "expired",
    loading, request, approve, take, cancel, release,
  };
}
