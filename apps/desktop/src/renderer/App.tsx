import {
  validateModelResponse,
  type FocusPhase,
  type ModelResponse,
  type PetForm,
  type PresenceMode,
} from "@apulupie/contracts";
import { getAnimationClipDurationMs } from "@apulupie/animation-runtime";
import { createMockResponse, SAFE_INVALID_OUTPUT_FALLBACK } from "@apulupie/mock-dialogue";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createHostAdapter } from "../adapters/host";
import { attentionItemForEvent, type AttentionItem } from "../application/attention";
import {
  DEFAULT_FOCUS_TIMER_SETTINGS,
  durationSecondsForPhase,
  formatFocusTime,
  normalizeFocusMinutes,
} from "../application/focusTimer";
import { loadPreferences, savePreferences } from "../application/persistence";
import { effectivePresenceMode, idleNudgeDelayMs } from "../application/presence";
import { PetStage } from "./PetStage";
import { ProviderSettings } from "./ProviderSettings";
import type { ForegroundContextPreview, RuntimeStatus } from "./types";
import { usePetMachine } from "./usePetMachine";

const FORM_LABELS: Record<PetForm, { name: string; use: string }> = {
  "new-covenant-angel": { name: "新约能天使", use: "专注工作" },
  "child-remiel": { name: "幼年蕾缪乐", use: "探索想法" },
  "apple-remiel": { name: "苹果乐", use: "低打扰" },
};

const FORM_SHORT_LABELS: Record<PetForm, string> = {
  "new-covenant-angel": "能天使",
  "child-remiel": "幼年",
  "apple-remiel": "苹果",
};

const ACTIVITY_LABELS = {
  BOOTING: "正在启动",
  IDLE: "空闲",
  LISTENING: "正在聆听",
  THINKING: "正在思考",
  WORKING: "正在工作",
  REVIEWING: "正在检查",
  WAITING_INPUT: "需要你的输入",
  READY_UNREAD: "结果已就绪",
  BLOCKED: "任务受阻",
  DRAGGING: "移动中",
  SLEEPING: "休眠",
} as const;

export function App() {
  const host = useMemo(() => createHostAdapter(), []);
  const persisted = useMemo(() => loadPreferences(), []);
  const {
    actor,
    form,
    activity,
    presenceState,
    presenceMode,
    focusPhase,
    dragDirection,
    formLocked,
    machineNotice,
  } = usePetMachine(persisted);
  const [bubbleOpen, setBubbleOpen] = useState(false);
  const [alwaysOnTop, setAlwaysOnTop] = useState(persisted.alwaysOnTop ?? true);
  const [runtime, setRuntime] = useState<RuntimeStatus>({
    mode: "mock",
    connected: false,
    detail: "尚未连接 Codex；打开对话后按需连接。",
  });
  const [runtimeBusy, setRuntimeBusy] = useState(false);
  const [providerSettingsOpen, setProviderSettingsOpen] = useState(false);
  const runtimeCheckedRef = useRef(false);
  const [message, setMessage] = useState("");
  const messageInputRef = useRef<HTMLTextAreaElement>(null);
  const [reply, setReply] = useState<ModelResponse | null>(null);
  const [contextPreview, setContextPreview] = useState<ForegroundContextPreview | null>(null);
  const [approvedContext, setApprovedContext] = useState<ForegroundContextPreview | null>(null);
  const contextPreviewRef = useRef<ForegroundContextPreview | null>(null);
  const approvedContextRef = useRef<ForegroundContextPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [attentionItems, setAttentionItems] = useState<AttentionItem[]>([]);
  const [focusWorkMinutes, setFocusWorkMinutes] = useState(
    persisted.focusWorkMinutes ?? DEFAULT_FOCUS_TIMER_SETTINGS.workMinutes,
  );
  const [focusBreakMinutes, setFocusBreakMinutes] = useState(
    persisted.focusBreakMinutes ?? DEFAULT_FOCUS_TIMER_SETTINGS.breakMinutes,
  );
  const [focusRemainingSeconds, setFocusRemainingSeconds] = useState(
    (persisted.focusWorkMinutes ?? DEFAULT_FOCUS_TIMER_SETTINGS.workMinutes) * 60,
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    persisted.notificationsEnabled ?? false,
  );
  const focusPreviousPhaseRef = useRef<FocusPhase>("idle");
  const petActivationTimerRef = useRef<number | null>(null);
  const pendingWindowMoveRef = useRef({ x: 0, y: 0 });
  const windowMoveInFlightRef = useRef(false);
  const dialogueTransitionRef = useRef<Promise<void>>(Promise.resolve());
  const desiredDialogueOpenRef = useRef(false);
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
  );
  const appliedPresenceMode = effectivePresenceMode(form, presenceMode);

  const refreshRuntimeStatus = useCallback(async (force = false) => {
    if (runtimeCheckedRef.current && !force) return;
    runtimeCheckedRef.current = true;
    setRuntimeBusy(true);
    try {
      setRuntime(await host.runtimeStatus());
    } catch {
      setRuntime({ mode: "mock", connected: false, detail: "无法连接宿主；本地 Mock 仍可使用。" });
    } finally {
      setRuntimeBusy(false);
    }
  }, [host]);

  const handleProviderNotice = useCallback((message: string) => setNotice(message), []);
  const invalidateRuntime = useCallback(() => {
    runtimeCheckedRef.current = false;
    setRuntime({
      mode: "mock",
      connected: false,
      detail: "连接配置已改变；点击状态徽标按新配置连接。",
    });
  }, []);

  const scheduleWindowMove = useCallback((deltaX: number, deltaY: number) => {
    pendingWindowMoveRef.current.x += deltaX;
    pendingWindowMoveRef.current.y += deltaY;
    if (windowMoveInFlightRef.current) return;

    const flush = () => {
      const pending = pendingWindowMoveRef.current;
      if (pending.x === 0 && pending.y === 0) return;
      const next = { x: pending.x, y: pending.y };
      pendingWindowMoveRef.current = { x: 0, y: 0 };
      windowMoveInFlightRef.current = true;
      void host.moveWindowBy(next.x, next.y)
        .catch(() => setNotice("窗口移动失败；请释放鼠标后重试。"))
        .finally(() => {
          windowMoveInFlightRef.current = false;
          flush();
        });
    };

    flush();
  }, [host]);

  const setDialogueVisibility = useCallback((open: boolean) => {
    if (desiredDialogueOpenRef.current === open) return;
    desiredDialogueOpenRef.current = open;
    if (open) {
      actor.send({ type: "user.activity.open" });
    }
    setBubbleOpen(open);
    const transition = dialogueTransitionRef.current
      .catch(() => undefined)
      .then(() => host.setDialogueOpen(open));
    dialogueTransitionRef.current = transition;
    void transition.catch(() => {
      setNotice("窗口尺寸切换失败；可从托盘恢复后重试。");
    });
  }, [actor, host]);

  const activatePet = useCallback(() => {
    if (bubbleOpen) {
      setDialogueVisibility(false);
      return;
    }
    actor.send({ type: "user.pet.activate" });
    if (petActivationTimerRef.current !== null) {
      window.clearTimeout(petActivationTimerRef.current);
    }
    petActivationTimerRef.current = window.setTimeout(() => {
      petActivationTimerRef.current = null;
      setDialogueVisibility(true);
    }, reducedMotion ? 0 : 260);
  }, [actor, bubbleOpen, reducedMotion, setDialogueVisibility]);

  useEffect(() => {
    void host.systemLocked().then((locked) => {
      actor.send({ type: locked ? "system.locked" : "system.unlocked" });
    }).catch(() => setNotice("无法确认当前锁屏状态；已保留低频渲染保护。"));
  }, [actor, host]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let disposed = false;
    void host.subscribeEvents((event) => {
      const attentionItem = attentionItemForEvent(event);
      if (attentionItem) {
        setAttentionItems((current) => [attentionItem, ...current].slice(0, 8));
      }
      switch (event.type) {
        case "tray.form.select":
          actor.send({ type: "user.form.select", form: event.form });
          break;
        case "tray.form.lock.toggle":
          actor.send({
            type: "user.form.lock",
            locked: !actor.getSnapshot().context.formLocked,
          });
          break;
        case "tray.clickThrough.changed":
          break;
        case "tray.alwaysOnTop.changed":
          setAlwaysOnTop(event.enabled);
          break;
        case "tray.dialogue.open":
          setDialogueVisibility(true);
          break;
        default:
          actor.send(event);
      }
    }).then((dispose) => {
      if (disposed) dispose();
      else unlisten = dispose;
    }).catch(() => setNotice("宿主事件通道不可用；锁屏与 Codex 状态可能不会实时更新。"));
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [actor, host, setDialogueVisibility]);

  useEffect(() => {
    contextPreviewRef.current = contextPreview;
  }, [contextPreview]);

  useEffect(() => {
    approvedContextRef.current = approvedContext;
  }, [approvedContext]);

  useEffect(() => () => {
    const consentIds = new Set(
      [contextPreviewRef.current?.consentId, approvedContextRef.current?.consentId].filter(
        (value): value is string => Boolean(value),
      ),
    );
    for (const consentId of consentIds) void host.releaseContext(consentId).catch(() => undefined);
  }, [host]);

  useEffect(() => {
    savePreferences({
      form,
      formLocked,
      alwaysOnTop,
      presenceMode,
      focusWorkMinutes,
      focusBreakMinutes,
      notificationsEnabled,
    });
  }, [alwaysOnTop, focusBreakMinutes, focusWorkMinutes, form, formLocked, notificationsEnabled, presenceMode]);

  useEffect(() => {
    if (presenceState === "settled") return;
    const durationMs = getAnimationClipDurationMs(
      presenceState === "reacting" ? "waving" : "jumping",
    );
    const timer = window.setTimeout(() => {
      actor.send({ type: "renderer.presence.completed" });
    }, reducedMotion ? 0 : durationMs);
    return () => window.clearTimeout(timer);
  }, [actor, presenceState, reducedMotion]);

  useEffect(() => {
    if (
      activity !== "IDLE"
      || presenceState !== "settled"
      || focusPhase !== "idle"
      || bubbleOpen
      || reducedMotion
    ) return;
    const timer = window.setTimeout(() => {
      actor.send({ type: "presence.idle.nudge" });
    }, idleNudgeDelayMs(appliedPresenceMode));
    return () => window.clearTimeout(timer);
  }, [activity, actor, appliedPresenceMode, bubbleOpen, focusPhase, presenceState, reducedMotion]);

  useEffect(() => {
    const previous = focusPreviousPhaseRef.current;
    focusPreviousPhaseRef.current = focusPhase;

    if (focusPhase === "idle") {
      setFocusRemainingSeconds(focusWorkMinutes * 60);
      return;
    }
    if (focusPhase === "completed" || focusPhase === "paused") return;

    const startingSeconds = previous === "paused"
      ? focusRemainingSeconds
      : durationSecondsForPhase(focusPhase, {
          workMinutes: focusWorkMinutes,
          breakMinutes: focusBreakMinutes,
        });
    setFocusRemainingSeconds(startingSeconds);
    const deadline = Date.now() + startingSeconds * 1_000;
    let elapsedSent = false;
    const update = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1_000));
      setFocusRemainingSeconds(remaining);
      if (remaining === 0 && !elapsedSent) {
        elapsedSent = true;
        actor.send({ type: "focus.timer.elapsed", phase: focusPhase });
      }
    };
    const interval = window.setInterval(update, 250);
    update();
    return () => window.clearInterval(interval);
  }, [actor, focusBreakMinutes, focusPhase, focusWorkMinutes]);

  useEffect(() => () => {
    if (petActivationTimerRef.current !== null) {
      window.clearTimeout(petActivationTimerRef.current);
    }
  }, []);

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!media) return;
    const listener = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, []);

  useEffect(() => {
    if (!bubbleOpen) return;
    const frame = window.requestAnimationFrame(() => messageInputRef.current?.focus());
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDialogueVisibility(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [bubbleOpen, setDialogueVisibility]);

  async function submit(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setReply(null);
    setNotice(null);
    actor.send({ type: "user.dialogue.submit", text: trimmed });
    const context = approvedContext;
    setApprovedContext(null);
    if (context && Date.parse(context.expiresAt) <= Date.now()) {
      void host.releaseContext(context.consentId).catch(() => undefined);
      setBusy(false);
      setNotice("窗口上下文授权已过期，请重新预览。消息尚未发送。");
      actor.send({ type: "user.activity.open" });
      return;
    }
    const request = { form, text: trimmed, context: context ?? undefined };

    try {
      const candidate = runtime.connected ? await host.sendDialogue(request) : null;
      if (!runtime.connected && context) {
        void host.releaseContext(context.consentId).catch(() => undefined);
      }
      const validation = validateModelResponse(candidate);
      let nextReply: ModelResponse;
      if (candidate === null) {
        nextReply = createMockResponse({ form, message: trimmed });
        setRuntime({ mode: "mock", connected: false, detail: "当前使用本地 Mock；未连接任何 Agent 或 API。" });
        setNotice("本条由本地 Mock 回复；需要 Codex 时请点击“Mock · 重试”显式连接。");
      } else if (validation.ok && validation.value) {
        nextReply = validation.value;
        void refreshRuntimeStatus(true);
      } else {
        nextReply = SAFE_INVALID_OUTPUT_FALLBACK;
        setNotice("Provider 回复未通过安全 Schema 校验，本条已使用安全回退内容。");
      }
      setReply(nextReply);
      setMessage("");
      actor.send({ type: "codex.turn.completed", status: "completed" });
    } catch {
      if (context) void host.releaseContext(context.consentId).catch(() => undefined);
      setReply(createMockResponse({ form, message: trimmed }));
      setRuntime({ mode: "mock", connected: false, detail: "Provider 请求失败；可手动重连。" });
      runtimeCheckedRef.current = false;
      setNotice("Provider 请求失败，本条已使用本地 Mock；一次性上下文已请求清理。");
      actor.send({ type: "codex.turn.completed", status: "completed" });
    } finally {
      setBusy(false);
    }
  }

  async function requestContext() {
    setNotice(null);
    try {
      setContextPreview(await host.getForegroundContext());
    } catch {
      setNotice("无法读取窗口预览；没有收集或发送任何桌面内容。");
    }
  }

  function releaseContext(context: ForegroundContextPreview | null) {
    if (!context) return;
    void host.releaseContext(context.consentId).catch(() => {
      setNotice("一次性上下文清理失败；请关闭应用并检查临时数据目录。");
    });
  }

  const activeNotice = notice ?? machineNotice;

  return (
    <main className={`companion-shell${bubbleOpen ? " is-dialogue-open" : ""}`} aria-label="蕾缪乐 Codex 桌宠">
      <section className="stage-panel" aria-label={`当前状态：${ACTIVITY_LABELS[activity]}`}>
        <PetStage
          form={form}
          activity={activity}
          presenceState={presenceState}
          focusPhase={focusPhase}
          dragDirection={dragDirection}
          reducedMotion={reducedMotion}
          onHoverStart={() => {
            if (activity === "IDLE" || activity === "LISTENING") {
              actor.send({ type: "user.pet.hover.enter" });
            }
          }}
          onHoverCancel={() => actor.send({ type: "user.pet.hover.cancel" })}
          onReady={() => void host.showWhenReady().catch(() => undefined)}
          onDragStart={(direction) => {
            pendingWindowMoveRef.current = { x: 0, y: 0 };
            actor.send({ type: "user.pet.drag", phase: "start", direction });
          }}
          onDragMove={(deltaX, deltaY, direction) => {
            actor.send({ type: "user.pet.drag", phase: "move", direction });
            scheduleWindowMove(deltaX, deltaY);
          }}
          onDragEnd={() => actor.send({ type: "user.pet.drag", phase: "end" })}
          onActivate={activatePet}
        />
      </section>

      {bubbleOpen && (
        <section className="dialogue-card" aria-label="与蕾缪乐对话">
          <div className="dialogue-heading">
            <span role="status" aria-live="polite">
              {FORM_LABELS[form].name} · {ACTIVITY_LABELS[activity]}
            </span>
            <button
              type="button"
              className={`runtime-badge ${runtime.connected ? "is-connected" : ""}`}
              title={runtime.detail}
              aria-label="重新连接 Codex"
              disabled={runtimeBusy}
              onClick={() => void refreshRuntimeStatus(true)}
            >
              {runtimeBusy ? "连接中…" : runtime.connected ? runtime.modelLabel ?? "已连接" : "Mock · 重试"}
            </button>
            <button
              type="button"
              className="settings-button"
              aria-label="模型与连接设置"
              aria-pressed={providerSettingsOpen}
              onClick={() => setProviderSettingsOpen((open) => !open)}
            >
              模型
            </button>
            <button type="button" className="close-button" onClick={() => setDialogueVisibility(false)} aria-label="收起对话">×</button>
          </div>
          <div className="quick-form-switcher" aria-label="快速切换形态">
            {(Object.keys(FORM_LABELS) as PetForm[]).map((candidateForm) => (
              <button
                key={candidateForm}
                type="button"
                className={candidateForm === form ? "is-selected" : ""}
                aria-pressed={candidateForm === form}
                disabled={formLocked && candidateForm !== form}
                onClick={() => actor.send({ type: "user.form.select", form: candidateForm })}
              >
                {FORM_SHORT_LABELS[candidateForm]}
              </button>
            ))}
            <button
              type="button"
              className="form-lock-button"
              aria-pressed={formLocked}
              onClick={() => actor.send({ type: "user.form.lock", locked: !formLocked })}
            >
              {formLocked ? "解锁" : "锁定"}
            </button>
          </div>
          <section className="companion-settings" aria-label="陪伴与专注设置">
            <label>
              活跃度
              <select
                aria-label="桌宠活跃度"
                value={presenceMode}
                onChange={(event) => actor.send({
                  type: "user.presence.mode",
                  mode: event.target.value as PresenceMode,
                })}
              >
                <option value="quiet">安静</option>
                <option value="balanced">均衡</option>
                <option value="lively">活泼</option>
              </select>
            </label>
            {form === "apple-remiel" && presenceMode !== "quiet" && (
              <span className="presence-cap-note">苹果乐当前按“安静”上限运行</span>
            )}
            <div className="focus-timer" aria-label="本地专注计时器">
              <strong>{focusPhase === "break" ? "休息" : focusPhase === "completed" ? "完成" : "专注"} · {formatFocusTime(focusRemainingSeconds)}</strong>
              <label>
                专注分钟
                <input
                  aria-label="专注分钟"
                  type="number"
                  min={1}
                  max={180}
                  value={focusWorkMinutes}
                  disabled={focusPhase !== "idle" && focusPhase !== "completed"}
                  onChange={(event) => {
                    const next = normalizeFocusMinutes(event.target.valueAsNumber, 25);
                    setFocusWorkMinutes(next);
                    if (focusPhase === "idle") setFocusRemainingSeconds(next * 60);
                  }}
                />
              </label>
              <label>
                休息分钟
                <input
                  aria-label="休息分钟"
                  type="number"
                  min={1}
                  max={180}
                  value={focusBreakMinutes}
                  disabled={focusPhase !== "idle" && focusPhase !== "completed"}
                  onChange={(event) => setFocusBreakMinutes(
                    normalizeFocusMinutes(event.target.valueAsNumber, 5),
                  )}
                />
              </label>
              <div className="focus-actions">
                {(focusPhase === "idle" || focusPhase === "completed") && (
                  <button type="button" className="secondary-button" onClick={() => actor.send({ type: "user.focus.start" })}>开始 25/5</button>
                )}
                {(focusPhase === "focusing" || focusPhase === "break") && (
                  <button type="button" className="secondary-button" onClick={() => actor.send({ type: "user.focus.pause" })}>暂停</button>
                )}
                {focusPhase === "paused" && (
                  <button type="button" className="secondary-button" onClick={() => actor.send({ type: "user.focus.resume" })}>继续</button>
                )}
                {focusPhase !== "idle" && (
                  <button type="button" className="secondary-button" onClick={() => actor.send({ type: "user.focus.reset" })}>重置</button>
                )}
              </div>
            </div>
            <label className="notification-setting">
              <input
                type="checkbox"
                checked={notificationsEnabled}
                onChange={(event) => setNotificationsEnabled(event.target.checked)}
              />
              Windows 通知（默认关闭）
            </label>
          </section>
          {attentionItems.length > 0 && (
            <section className="attention-center" aria-label="任务注意中心">
              <div>
                <strong>任务注意</strong>
                <span>仅本应用管理的任务</span>
                <button type="button" className="text-button" onClick={() => setAttentionItems([])}>清空</button>
              </div>
              <ul>
                {attentionItems.map((item) => (
                  <li key={item.id} data-kind={item.kind}>{item.label}</li>
                ))}
              </ul>
            </section>
          )}
          {providerSettingsOpen && (
            <ProviderSettings
              host={host}
              dialogueBusy={busy}
              onRuntimeInvalidated={invalidateRuntime}
              onNotice={handleProviderNotice}
            />
          )}
          {activeNotice && <div className="inline-notice" role="alert">{activeNotice}</div>}
          {reply ? (
            <div className="reply" aria-live="polite">
              <p>{reply.bubbleText}</p>
              {reply.detailText && <details><summary>查看详情</summary><p>{reply.detailText}</p></details>}
              <div className="follow-ups" aria-label="建议追问">
                {reply.followUps.map((followUp) => (
                  <button key={followUp} type="button" onClick={() => void submit(followUp)}>{followUp}</button>
                ))}
              </div>
            </div>
          ) : (
            <p className="bubble-intro">
              {busy ? "正在整理这条请求…" : FORM_LABELS[form].use + "模式已就绪。"}
            </p>
          )}

          {approvedContext && (
            <div className="context-chip" role="status">
              已授权一次：{approvedContext.windowTitle}
              <button type="button" onClick={() => {
                releaseContext(approvedContext);
                setApprovedContext(null);
              }} aria-label="移除已授权的窗口上下文">×</button>
            </div>
          )}

          <form
            className="message-form"
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              void submit(message);
            }}
          >
            <label htmlFor="message-input" className="sr-only">发送给蕾缪乐的消息</label>
            <textarea
              ref={messageInputRef}
              id="message-input"
              rows={2}
              maxLength={2000}
              value={message}
              disabled={busy}
              placeholder="输入任务或想法…"
              onChange={(event) => setMessage(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void submit(message);
                }
              }}
            />
            <div className="message-actions">
              <button type="button" className="secondary-button" onClick={() => void requestContext()}>
                读取窗口预览
              </button>
              <button type="submit" className="primary-button" disabled={!message.trim() || busy}>
                {busy ? "处理中" : "发送"}
              </button>
            </div>
          </form>
        </section>
      )}

      {contextPreview && (
        <section className="consent-card" role="dialog" aria-modal="true" aria-labelledby="consent-title">
          <div className="section-heading">
            <h2 id="consent-title">发送前确认窗口信息</h2>
            <span className="privacy-label">仅本次</span>
          </div>
          {contextPreview.simulated && <p className="warning-copy">这是浏览器模拟预览，不包含真实窗口内容。</p>}
          <dl className="context-preview">
            <div><dt>应用</dt><dd>{contextPreview.foregroundProcess}</dd></div>
            <div><dt>标题</dt><dd>{contextPreview.windowTitle}</dd></div>
            {contextPreview.selectedUiText && <div><dt>选中文本</dt><dd>{contextPreview.selectedUiText}</dd></div>}
            {contextPreview.screenshotRef && <div><dt>一次性截图</dt><dd>预览如下；任务结束后删除</dd></div>}
            <div><dt>明确排除</dt><dd>{contextPreview.excludedFields.join("、")}</dd></div>
          </dl>
          {contextPreview.screenshotPreviewUrl && (
            <img
              className="context-screenshot-preview"
              src={contextPreview.screenshotPreviewUrl}
              alt="本次将发送的桌面截图预览"
            />
          )}
          <p className="consent-explainer">确认后只会附加到下一条由你主动发送的消息；取消则立即丢弃。</p>
          <div className="consent-actions">
            <button type="button" className="secondary-button" onClick={() => {
              releaseContext(contextPreview);
              setContextPreview(null);
            }}>取消</button>
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                setApprovedContext(contextPreview);
                setContextPreview(null);
              }}
              disabled={Boolean(contextPreview.screenshotRef && !contextPreview.screenshotPreviewUrl)}
            >
              同意加入下一条消息
            </button>
          </div>
        </section>
      )}

      {!bubbleOpen && activeNotice && <div className="notice" role="alert">{activeNotice}</div>}
    </main>
  );
}
