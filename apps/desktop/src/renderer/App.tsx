import { FORM_STATE_BY_FORM, type PetForm, type FocusPhase, type Ritual } from "@apulupie/contracts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createHostAdapter } from "../adapters/host";
import { attentionItemForEvent, type AttentionItem } from "../application/attention";
import { DEFAULT_FOCUS_TIMER_SETTINGS, durationSecondsForPhase, formatFocusTime, normalizeFocusMinutes } from "../application/focusTimer";
import { loadPreferences, savePreferences } from "../application/persistence";
import { effectivePresenceMode, idleNudgeDelayMs } from "../application/presence";
import { usePresentation } from "../application/usePresentation";
import { useWander } from "../application/useWander";
import { useConversation } from "../application/useConversation";
import { useCompanionWindow } from "../application/useCompanionWindow";
import { useLocalGaze } from "../application/useLocalGaze";
import { hasGazeArt } from "./artEdition";
import { PetStage } from "./PetStage";
import { ProviderSettings } from "./ProviderSettings";
import { usePetMachine } from "./usePetMachine";
import { useFormChange } from "./useFormChange";
import { ACTIVITY_LABELS, CAST, createTeaBreak } from "./characters";
import { ConsentCard, ExitCompanion, FormRail } from "./CompanionControls";
import { Chat } from "./Chat";
import { Icon } from "./Icon";
import { PUBLIC_PET_ATLAS_URLS } from "./petAtlas";
import { Reaction } from "./Reaction";

type Page = "chat" | "focus" | "settings" | "models";

export function App() {
  const host = useMemo(() => createHostAdapter(), []);
  const persisted = useMemo(() => loadPreferences(), []);
  const { actor, form, activity, presenceState, presenceMode, focusPhase, dragDirection,
    formLocked, machineNotice } = usePetMachine(persisted);
  const [page, setPage] = useState<Page>("chat");
  const [notice, setNotice] = useState<string | null>(null);
  const { open: bubbleOpen, change, move, cancelActivation, activate } = useCompanionWindow(host, setNotice);
  const [pointerInside, setPointerInside] = useState(false);
  const [clickThrough, setClickThrough] = useState(false);
  const [wanderEnabled, setWanderEnabled] = useState(persisted.wanderEnabled ?? false);
  const lastNudgeRef = useRef<"waving" | "jumping">("jumping");
  const [alwaysOnTop, setAlwaysOnTop] = useState(persisted.alwaysOnTop ?? true);
  const [calm, setCalm] = useState(persisted.reducedMotion ?? false);
  const [systemReduced, setSystemReduced] = useState(
    () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
  );
  const reducedMotion = calm || systemReduced;
  const [attentionItems, setAttentionItems] = useState<AttentionItem[]>([]);
  const [focusWorkMinutes, setFocusWorkMinutes] = useState(
    persisted.focusWorkMinutes ?? DEFAULT_FOCUS_TIMER_SETTINGS.workMinutes,
  );
  const [focusBreakMinutes, setFocusBreakMinutes] = useState(
    persisted.focusBreakMinutes ?? DEFAULT_FOCUS_TIMER_SETTINGS.breakMinutes,
  );
  const [focusRemainingSeconds, setFocusRemainingSeconds] = useState(focusWorkMinutes * 60);
  const focusPreviousPhaseRef = useRef<FocusPhase>("idle");
  const [showFocusBadge, setShowFocusBadge] = useState(persisted.focusBadge ?? false);
  const appliedPresenceMode = effectivePresenceMode(form, presenceMode);
  const [reaction, setReaction] = useState<{ text: string; ritual: Ritual } | null>(null);
  const counters = useRef<Record<Ritual,number>>({ petting:0, playing:0, sharing:0 });
  const [servePie] = useState(createTeaBreak);
  const [hidden, setHidden] = useState(document.hidden);
  const conversation = useConversation(host, form, setNotice,
    (text) => actor.send({ type:"user.dialogue.submit", text }),
    (status) => {
      // A native notification may already have reported the outcome or requested input.
      // Also preserve the result buffered under a manual drag / system sleep.
      const {resumeActivity} = actor.getSnapshot().context;
      if (["THINKING", "WORKING", "REVIEWING"].includes(resumeActivity)) {
        actor.send({type:"codex.turn.completed", status});
      }
    },
    (intent) => {
      // Determined solely by the person's offline message, never by a model reply.
      if (focusPhase !== "idle" || !["IDLE","LISTENING"].includes(activity)) return;
      setReaction(null);
      actor.send({type:"user.pet.hover.cancel"});
      switch (intent) {
        case "night": actor.send({type:"user.pet.goodnight"}); break;
        case "pat": case "again": case "hug":
          actor.send({type:"user.pet.ritual", ritual:"petting"}); break;
        case "five": case "cape": actor.send({type:"user.pet.ritual", ritual:"playing"}); break;
        case "star": case "rooftop": actor.send({type:"user.pet.hover.enter"}); break;
        case "pie": case "filling": case "crust":
          actor.send({type:"user.pet.ritual", ritual:"sharing"}); break;
        case "greeting": case "welcome": case "morning":
          actor.send({type:"user.pet.activate"}); break;
      }
    });
  const { consent, busy, connecting } = conversation;
  const { cancel: discard } = consent;
  const commitForm = useCallback((next:PetForm) => {
    actor.send({type:"user.form.select", form:next});
  }, [actor]);
  const { pending, select: prepareForm, cancel: cancelForm } = useFormChange(commitForm, setNotice);
  const chooseForm = useCallback((next:PetForm) => {
    const snapshot = actor.getSnapshot();
    if (snapshot.matches({form:FORM_STATE_BY_FORM[next]})) { cancelForm(); return; }
    if (snapshot.context.formLocked) { cancelForm(); commitForm(next); return; }
    discard();
    prepareForm(next);
  }, [actor, cancelForm, commitForm, discard, prepareForm]);
  const toggleLock = useCallback(() => {
    cancelForm();
    actor.send({ type:"user.form.lock", locked:!actor.getSnapshot().context.formLocked });
  }, [actor, cancelForm]);
  const wander = useWander(host, wanderEnabled && appliedPresenceMode === "lively"
    && activity === "IDLE" && presenceState === "settled" && focusPhase === "idle"
    && !bubbleOpen && !pointerInside && !clickThrough && !reducedMotion && !hidden);
  const gaze = useLocalGaze(form, hasGazeArt && pointerInside && !hidden && !reducedMotion &&
    !clickThrough && !busy && !consent.preview && !bubbleOpen && focusPhase === "idle" &&
    activity === "IDLE" && (presenceState === "hovering" || presenceState === "settled"));
  const presentation = usePresentation({
    form, activity, presence: presenceState, focus: focusPhase, dragDirection, reducedMotion,
    wanderDirection: wander.direction, lookAngle: gaze.angle,
  }, () => actor.send({ type: "renderer.presence.completed" }));
  useEffect(() => {
    // A duplicate terminal notification can reach the presence region after its
    // one-shot was acknowledged. Do not leave a latent celebration to replay
    // when the user later opens that already-read activity.
    if (["READY_UNREAD", "BLOCKED", "WAITING_INPUT"].includes(activity)
      && presentation.command.clip === "idle" && presenceState !== "settled") {
      actor.send({ type: "renderer.presence.completed" });
    }
  }, [activity, actor, presentation.command.clip, presenceState]);

  const activeNotice = notice ?? machineNotice;
  const interactive = !pending && !busy && !consent.preview && ["IDLE","LISTENING"].includes(activity);
  const setDialogueVisibility = useCallback((open:boolean) => {
    if (!open) {
      discard();
      setPage("chat");
    }
    change(open);
  }, [change, discard]);

  const applyClickThrough = useCallback((enabled: boolean) => {
    setClickThrough(enabled);
    if (!enabled) return;
    setPointerInside(false);
    setReaction(null);
    setDialogueVisibility(false);
    actor.send({type:"user.pet.hover.cancel"});
  }, [actor, setDialogueVisibility]);

  useEffect(() => {
    if (!bubbleOpen) { discard(); return; }
    if (page === "chat" && (activity === "READY_UNREAD" || activity === "BLOCKED") && !busy
        && (presentation.command.clip === "idle" || reducedMotion)) {
      actor.send({type:"user.activity.open"});
    }
  }, [actor, activity, bubbleOpen, busy, discard, page, presentation.command.clip, reducedMotion]);

  useEffect(() => {
    if (activity === "SLEEPING" || hidden) {
      setReaction(null);
      cancelActivation();
      discard();
    }
  }, [activity, hidden, cancelActivation, discard]);
  useEffect(() => {
    const visibility = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, []);

  function interact(ritual: Ritual) {
    if (!interactive || ritual === presenceState) return;
    cancelActivation();
    wander.cancel();
    const lines = CAST[form].rituals[ritual];
    const special = ritual === "sharing" ? servePie(form, Date.now()) : undefined;
    const text = special ?? lines[counters.current[ritual]++ % lines.length];
    setReaction({text, ritual});
    actor.send({type:"user.pet.ritual", ritual});
  }
  useEffect(() => {
    if (!reaction) return;
    if (!["IDLE","LISTENING"].includes(activity)) {setReaction(null);return;}
    // This controls only the readable caption. Animation completion belongs to the frame clock.
    const timer = window.setTimeout(() => setReaction(null), 2450);
    return () => window.clearTimeout(timer);
  }, [reaction,activity]);

  useEffect(() => {
    setReaction(null);
    counters.current = {petting:0,playing:0,sharing:0};
  }, [form]);

  function activatePet() {
    if (bubbleOpen) {setDialogueVisibility(false);return;}
    if (activity === "READY_UNREAD" || activity === "BLOCKED") actor.send({type:"user.activity.open"});
    if (activity === "IDLE" || activity === "LISTENING") actor.send({ type: "user.pet.activate" });
    activate(reducedMotion);
  }

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!media) return;
    const listener = (event: MediaQueryListEvent) => setSystemReduced(event.matches);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, []);
  useEffect(() => {
    if (!bubbleOpen) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || event.keyCode === 229 || event.defaultPrevented) return;
      if (consent.preview) discard();
      else if (page !== "chat") setPage("chat");
      else setDialogueVisibility(false);
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [bubbleOpen, consent.preview, discard, page, setDialogueVisibility]);
  useEffect(() => {
    let active = true;
    void host.systemLocked().then((locked) => {
      if (!active) return;
      actor.send({ type: locked ? "system.locked" : "system.unlocked" });
    }).catch(() => setNotice("无法确认当前锁屏状态；已保留低频渲染保护。"));
    return () => { active=false; };
  }, [actor, host]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let disposed = false;
    void host.subscribeEvents((event) => {
      if (disposed) return;
      const attentionItem = attentionItemForEvent(event);
      if (attentionItem) {
        setAttentionItems((current) => [attentionItem, ...current.filter(item=>item.id!==attentionItem.id)].slice(0, 8));
      }
      switch (event.type) {
        case "tray.form.select":
          chooseForm(event.form);
          break;
        case "tray.form.lock.toggle":
          toggleLock();
          break;
        case "tray.clickThrough.changed":
          applyClickThrough(event.enabled);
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
  }, [actor, applyClickThrough, chooseForm, host, setDialogueVisibility, toggleLock]);

  useEffect(() => {
    savePreferences({
      form,
      formLocked,
      alwaysOnTop,
      presenceMode,
      focusWorkMinutes,
      focusBreakMinutes,
      notificationsEnabled: persisted.notificationsEnabled ?? false,
      focusBadge: showFocusBadge,
      reducedMotion: calm,
      wanderEnabled,
    });
  }, [calm, alwaysOnTop, focusBreakMinutes, focusWorkMinutes, form, formLocked, showFocusBadge, presenceMode, wanderEnabled]);

  useEffect(() => {
    if (
      activity !== "IDLE"
      || presenceState !== "settled"
      || focusPhase !== "idle"
      || hidden || clickThrough || bubbleOpen
      || reducedMotion
      || pointerInside
      || wander.direction !== null
    ) return;
    const timer = window.setTimeout(() => {
      lastNudgeRef.current = lastNudgeRef.current === "jumping" ? "waving" : "jumping";
      actor.send({ type: "presence.idle.nudge", action: lastNudgeRef.current });
    }, idleNudgeDelayMs(appliedPresenceMode));
    return () => window.clearTimeout(timer);
  }, [activity, actor, appliedPresenceMode, hidden, clickThrough, bubbleOpen, focusPhase, presenceState, reducedMotion, pointerInside, wander.direction]);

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
    const interval = window.setInterval(update, 1000);
    update();
    return () => window.clearInterval(interval);
  }, [actor, focusBreakMinutes, focusPhase, focusWorkMinutes]);

  const who = CAST[form];
  const summary = page === "chat" ? who.name : page === "settings" ? "陪伴偏好" : page === "focus" ? "一起专注" : "模型与连接";
  const canConfigureFocus = focusPhase === "idle" || focusPhase === "completed";
  const phaseLabel = focusPhase === "break" ? "休息" : focusPhase === "completed" ? "完成" : focusPhase === "paused" ? "暂停中" : "专注";

  return (
    <main className={`companion-shell${bubbleOpen ? " is-dialogue-open" : ""}`}
      data-surface={host.nativeShell ? "native" : "browser"}
      data-form={form} data-motion={reducedMotion ? "still" : "live"} aria-label="蕾缪乐 Codex 桌宠">
      <section className="stage-panel" aria-label={`当前状态：${ACTIVITY_LABELS[activity]}`} inert={!!consent.preview}>
        <PetStage command={presentation.command} onAnimationComplete={presentation.complete}
          onLook={hasGazeArt ? gaze.observe : undefined}
          onPointerPresence={(inside) => { if (inside) wander.cancel(); setPointerInside(inside); }}
          onPointerPress={() => {wander.cancel();cancelActivation();}}
          onPetting={interactive ? () => interact("petting") : undefined}
          form={form} activity={activity} presenceState={presenceState} focusPhase={focusPhase}
          dragDirection={dragDirection} reducedMotion={reducedMotion}
          onHoverStart={() => {
            if ((activity === "IDLE" || activity === "LISTENING") && !reducedMotion) {
              actor.send({ type: "user.pet.hover.enter" });
            }
          }}
          onHoverCancel={() => actor.send({ type: "user.pet.hover.cancel" })}
          onReady={() => void host.showWhenReady().catch(() => undefined)}
          onDragStart={(direction) => {
            cancelActivation();
            wander.cancel();
            actor.send({ type: "user.pet.drag", phase: "start", direction });
          }}
          onDragMove={(dx, dy, direction) => {
            actor.send({ type: "user.pet.drag", phase: "move", direction });
            move(dx,dy);
          }}
          onDragEnd={() => actor.send({ type: "user.pet.drag", phase: "end" })}
          onActivate={activatePet} />
        {reaction && <Reaction key={reaction.text} {...reaction} active={presenceState === reaction.ritual} />}
        {!reaction && !bubbleOpen && activity !== "SLEEPING" && (
          <div className="stage-info">
            {["WAITING_INPUT","BLOCKED","READY_UNREAD"].includes(activity)
              ? <span className="task-hint">{ACTIVITY_LABELS[activity]}</span>
              : showFocusBadge && focusPhase !== "idle" &&
                <span className="task-hint">{phaseLabel} · {formatFocusTime(focusRemainingSeconds)}</span>}
          </div>
        )}
      </section>

      {bubbleOpen && <section className="dialogue-card" inert={!!consent.preview} aria-label="与蕾缪乐对话">
        <div className="dialogue-heading">
          {page !== "chat" && <button className="tool" type="button" aria-label="返回对话" onClick={()=>setPage("chat")}><Icon name="back"/></button>}
          <div className="identity">
            {page === "chat" && <span className="portrait" aria-hidden="true"
              style={{ backgroundImage: `url("${PUBLIC_PET_ATLAS_URLS[form]}")` }}/>}
            <h1>{summary}</h1>
          </div>
          {page === "chat" && <>
            <button type="button" className="tool" aria-label="专注计时" title="专注计时" onClick={()=>setPage("focus")}><Icon name="timer" /></button>
            <button type="button" className="tool" aria-label="陪伴偏好" title="陪伴偏好" onClick={()=>setPage("settings")}><Icon name="settings" /></button>
            <button type="button" className="tool" aria-label="模型与连接设置" title="模型与连接设置"
              onClick={()=>{discard();setPage("models");}}><Icon name="connection" /></button>
          </>}
          <button type="button" className="tool close" onClick={() => setDialogueVisibility(false)} aria-label="收起对话"><Icon name="close"/></button>
        </div>
        {page === "chat" && <>
          <FormRail form={form} locked={formLocked} pending={pending} select={chooseForm} toggle={toggleLock}/>
          <Chat conversation={conversation} form={form} interact={interact} interactive={interactive} switching={!!pending}
            notice={activeNotice} activity={activity} />
        </>}
        {page !== "chat" && activeNotice && !activeNotice.startsWith("本地 Mock ·") && <div className="inline-notice" role="alert">{activeNotice}</div>}
        {page === "models" && <div className="scroll-body" key="models">
          <ProviderSettings host={host} dialogueBusy={busy || connecting} onRuntimeInvalidated={conversation.invalidateRuntime} onNotice={setNotice} />
        </div>}
        {page === "settings" && <div className="scroll-body preferences" key="settings">
          <div className="section-heading">
            <h2>在你身边</h2>
            {host.nativeShell && host.quit &&
              <ExitCompanion quit={host.quit} report={setNotice} disabled={busy || connecting || !!pending ||
                !["IDLE", "LISTENING", "BLOCKED", "READY_UNREAD"].includes(activity)}/>}
          </div>
          <div className="choice" role="group" aria-label="桌宠活跃度">
            {(["quiet","balanced","lively"] as const).map((mode,i)=>
              <button key={mode} type="button" aria-pressed={presenceMode===mode}
                onClick={()=>actor.send({type:"user.presence.mode", mode})}>{["安静","均衡","活泼"][i]}</button>)}
          </div>
          <p>{form==="apple-remiel" ? "苹果乐总是轻声陪伴，不会自己散步。" :
            appliedPresenceMode==="lively" ? "小动作多一点。散步最远只到放置点两侧 120 像素。" :
            appliedPresenceMode==="balanced" ? "偶尔打招呼。想让她自己散步？切到活泼试试。" : "很偶尔动一动。需要她的时候摸摸头吧。"}</p>
          <label><input type="checkbox" checked={wanderEnabled && appliedPresenceMode==="lively"}
            disabled={appliedPresenceMode!=="lively" || reducedMotion} onChange={e=>setWanderEnabled(e.target.checked)}/>允许在附近散步</label>
          <label><input type="checkbox" checked={reducedMotion} disabled={systemReduced}
            onChange={e=>setCalm(e.target.checked)}/>减少动态效果{systemReduced ? " · 跟随系统":""}</label>
          <label><input type="checkbox" checked={alwaysOnTop} onChange={e=>{
            const value=e.target.checked;
            void host.setAlwaysOnTop(value).then(()=>setAlwaysOnTop(value)).catch(()=>setNotice("置顶失败，请从托盘重试。"));
          }}/>始终置顶</label>
          <label><input type="checkbox" checked={clickThrough} onChange={e=>{
            const value=e.target.checked;
            void host.setClickThrough(value).then(()=>{
              applyClickThrough(value);
            }).catch(()=>setNotice("穿透设置失败，请从托盘重试。"));
          }}/>鼠标穿透</label>
          <p>穿透开启后，从系统托盘再次关闭。按住桌宠可以摸摸，拖动可移动。</p>
          {attentionItems.length>0 && <section className="attention-center" aria-label="任务注意中心">
            <div className="section-heading"><h2>本应用的任务</h2><button type="button" onClick={()=>setAttentionItems([])}>清空</button></div>
            <ul>{attentionItems.map((item) => <li key={item.id} data-kind={item.kind}>{item.label}</li>)}</ul>
          </section>}
          <p>阿噗噜派！非官方同人作品，与原作品权利方无关联。</p>
        </div>}
        {page==="focus" && <div key="focus" className="scroll-body clock-view">
          <span>{phaseLabel}</span>
          <strong>{formatFocusTime(focusRemainingSeconds)}</strong>
          <div className="duration-controls">
            <label>专注分钟<input aria-label="专注分钟" type="number" value={focusWorkMinutes} min={1} max={180}
              disabled={!canConfigureFocus} onChange={e=>setFocusWorkMinutes(normalizeFocusMinutes(e.target.valueAsNumber,25))}/></label>
            <label>休息分钟<input aria-label="休息分钟" type="number" value={focusBreakMinutes} min={1} max={180}
              disabled={!canConfigureFocus} onChange={e=>setFocusBreakMinutes(normalizeFocusMinutes(e.target.valueAsNumber,5))}/></label>
          </div>
          <div className="focus-actions">
            {canConfigureFocus && <button type="button" className="primary-button"
              onClick={()=>actor.send({type:"user.focus.start"})}>开始 {focusWorkMinutes}/{focusBreakMinutes}</button>}
            {(focusPhase==="focusing" || focusPhase==="break") && <button className="primary-button" type="button"
              onClick={()=>actor.send({type:"user.focus.pause"})}>暂停</button>}
            {focusPhase==="paused" && <button className="primary-button" type="button"
              onClick={()=>actor.send({type:"user.focus.resume"})}>继续</button>}
            {focusPhase!=="idle" && <button type="button" className="secondary-button" onClick={()=>actor.send({type:"user.focus.reset"})}>重置</button>}
          </div>
          <label><input type="checkbox" checked={showFocusBadge} onChange={e=>setShowFocusBadge(e.target.checked)}/>收起时也显示倒计时</label>
        </div>}
      </section>}
      {bubbleOpen && consent.preview && <ConsentCard snapshot={consent.preview} cancel={discard} approve={consent.approve}/>}
      {!bubbleOpen && activeNotice && !activeNotice.includes("Mock") && <div className="notice" role="alert">{activeNotice}</div>}
    </main>
  );
}
