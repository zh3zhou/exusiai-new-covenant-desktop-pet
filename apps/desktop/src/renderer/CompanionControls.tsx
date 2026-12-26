import { useEffect, useRef, useState } from "react";
import { PET_FORMS, type PetForm, type Ritual } from "@apulupie/contracts";
import { Icon } from "./Icon";
import { CAST } from "./characters";
import type { ForegroundContextPreview as Snapshot } from "./types";

export function FormRail({ form, locked, pending, select, toggle }: {
  form: PetForm; locked: boolean; pending?: PetForm | null; select: (form: PetForm) => void; toggle: () => void;
}) {
  return <div className="form-rail" role="group" aria-label="快速切换形态">
    {PET_FORMS.map(key =>
      <button key={key} type="button" aria-pressed={form === key} disabled={locked && key !== form}
        aria-busy={pending === key} onClick={() => { if (form !== key || pending) select(key); }}>
        {CAST[key].short}
      </button>)}
    <button type="button" aria-label={locked ? "解锁形态" : "锁定形态"} title={locked ? "解锁形态" : "锁定形态"}
      aria-pressed={locked} onClick={toggle} className="lock"><Icon name={locked ? "lock" : "unlock"} size={14} /></button>
  </div>;
}

export function Rituals({ interact, disabled }: {interact: (r: Ritual) => void; disabled:boolean}) {
  return <div className="rituals" role="group" aria-label="本地互动">
    <button type="button" disabled={disabled} onClick={()=>interact("petting")}><Icon name="heart"/>摸摸头</button>
    <button type="button" disabled={disabled} onClick={()=>interact("playing")}><Icon name="play"/>击个掌</button>
    <button type="button" disabled={disabled} aria-label="分一块苹果派" onClick={()=>interact("sharing")}><Icon name="pie"/>分苹果派</button>
  </div>;
}

export function ConsentCard({ snapshot, cancel, approve }: {
  snapshot: Snapshot; cancel: () => void; approve: () => void;
}) {
  const close = useRef<HTMLButtonElement>(null);
  const agree = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement;
    close.current?.focus();
    return () => { if (before instanceof HTMLElement) before.focus(); };
  }, []);
  return <section className="consent-card" role="dialog" aria-modal="true" aria-labelledby="consent-title"
    onKeyDown={event=>{
      if (event.key !== "Tab") return;
      event.preventDefault();
      (event.target === close.current && !agree.current?.disabled ? agree : close).current?.focus();
    }}>
    <div className="section-heading"><h2 id="consent-title">发送前确认窗口信息</h2><span>仅本次</span></div>
    <div className="scroll-body">
      {snapshot.simulated && <p>这是浏览器模拟预览，不包含真实窗口内容。</p>}
      <dl className="context-preview">
        <dt>应用</dt><dd>{snapshot.foregroundProcess}</dd>
        <dt>标题</dt><dd>{snapshot.windowTitle}</dd>
        {snapshot.selectedUiText && <><dt>选中文本</dt><dd>{snapshot.selectedUiText}</dd></>}
        <dt>明确排除</dt><dd>{snapshot.excludedFields.join("、")}</dd>
      </dl>
      {snapshot.screenshotRef && !snapshot.screenshotPreviewUrl && <p>没有可用的截图预览，已阻止添加。</p>}
      {snapshot.screenshotPreviewUrl && <img className="context-screenshot-preview" src={snapshot.screenshotPreviewUrl} alt="本次将发送的桌面截图预览" />}
      <p>只附在你主动发送的下一条消息上。取消、关闭或切换形态时丢弃。</p>
    </div>
    <div className="consent-actions">
      <button ref={close} type="button" className="secondary-button" onClick={cancel}>取消</button>
      <button ref={agree} type="button" className="primary-button" onClick={approve}
        disabled={Boolean(snapshot.screenshotRef && !snapshot.screenshotPreviewUrl)}>同意加入下一条消息</button>
    </div>
  </section>;
}

export function ExitCompanion({ disabled, quit, report }: {
  disabled:boolean; quit:()=>Promise<void>; report:(message:string)=>void;
}) {
  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  if (!asking) return <button type="button" className="secondary-button quit-request"
    disabled={disabled} onClick={()=>setAsking(true)}>退出桌宠</button>;
  return <div className="quit-confirm" role="group" aria-label="确认退出桌宠">
    <p>未发送的草稿和本次计时不会保留。现在就告别吗？</p>
    <div className="section-heading">
      <button type="button" className="primary-button" disabled={leaving} onClick={()=>setAsking(false)}>继续陪我</button>
      <button type="button" className="secondary-button" disabled={leaving || disabled} onClick={()=>{
        setLeaving(true);
        void quit().catch(()=>{
          setLeaving(false);
          setAsking(false);
          report("没有退出，请从系统托盘的「退出」重试。");
        });
      }}>确认退出</button>
    </div>
  </div>;
}
