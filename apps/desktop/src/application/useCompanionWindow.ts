import { useCallback, useEffect, useRef, useState } from "react";
import type { HostAdapter } from "../adapters/host";

/** The WebView is a single native window. Resize in intent order, not IPC completion order. */
export function useCompanionWindow(host: HostAdapter, report: (notice: string | null) => void) {
  const [open, setOpen] = useState(false);
  const desired = useRef(false);
  const confirmed = useRef(false);
  const version = useRef(0);
  const queue = useRef(Promise.resolve());
  const activation = useRef<number | undefined>(undefined);
  const cancelActivation = useCallback(() => {
    window.clearTimeout(activation.current);
    activation.current = undefined;
  }, []);
  const change = useCallback((next: boolean) => {
    cancelActivation();
    if (desired.current === next) return;
    desired.current = next;
    setOpen(next);
    const id = ++version.current;
    queue.current = queue.current.then(async () => {
      try {
        await host.setDialogueOpen(next);
        confirmed.current = next;
      } catch {
        if (id !== version.current) return;
        desired.current = confirmed.current;
        setOpen(confirmed.current);
        report("窗口尺寸切换失败，可从托盘恢复后重试。");
      }
    });
  }, [cancelActivation, host, report]);
  const activate = useCallback((reduced: boolean) => {
    cancelActivation();
    activation.current = window.setTimeout(() => change(true), reduced ? 0 : 160);
  }, [change, cancelActivation]);

  const delta = useRef({ x: 0, y: 0, pending: false });
  const move = useCallback((dx: number, dy: number) => {
    const d = delta.current;
    d.x += dx;
    d.y += dy;
    if (d.pending) return;
    const flush = () => {
      if (!d.x && !d.y) return;
      const { x, y } = d;
      d.x = d.y = 0;
      d.pending = true;
      void host.moveWindowBy(x, y)
        .catch(() => { d.x = d.y = 0; report("窗口移动失败，请释放鼠标后重试。"); })
        .finally(() => { d.pending = false; flush(); });
    };
    flush();
  }, [host, report]);
  useEffect(() => {
    const hidden = () => { if (document.hidden) cancelActivation(); };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      cancelActivation();
      delta.current.x = delta.current.y = 0;
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [cancelActivation]);
  return { open, change, move, cancelActivation, activate };
}
