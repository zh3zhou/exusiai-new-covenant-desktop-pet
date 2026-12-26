import type { PetForm, Ritual, ActivityState } from "@apulupie/contracts";
import { useEffect, useRef } from "react";
import type { useConversation } from "../application/useConversation";
import { CAST, greeting } from "./characters";
import { Rituals } from "./CompanionControls";
import { Icon } from "./Icon";

interface ChatProps {
  form: PetForm;
  conversation: ReturnType<typeof useConversation>;
  interact: (ritual:Ritual)=>void;
  interactive: boolean;
  switching?: boolean;
  notice: string | null;
  activity: ActivityState;
}

export function Chat({ form, conversation: c, notice, interact, interactive, activity, switching }:ChatProps) {
  const {reply, busy, answering, consent, runtime, connecting, message, setMessage} = c;
  const input = useRef<HTMLTextAreaElement>(null);
  const speech = useRef<HTMLDivElement>(null);
  const blocked = switching || busy || connecting || !!consent.preview || consent.loading || activity === "SLEEPING";
  const sendBlocked = blocked || consent.expired;
  const suggestions = reply?.followUps ?? CAST[form].greetingActions;
  useEffect(() => {
    const id = window.requestAnimationFrame(() => input.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, []);
  useEffect(() => { if (speech.current) speech.current.scrollTop = 0; }, [reply,form]);
  return <>
    <div className="speech" ref={speech}>
      <div className="reply" aria-live="polite">
        <p>{answering ? "等一下，我在想……" : reply?.bubbleText ?? greeting(form, new Date().getHours())}</p>
        {!answering && reply?.detailText && <details key={form}><summary>查看详情</summary><p>{reply.detailText}</p></details>}
      </div>
      {!busy && suggestions.length > 0 &&
        <div className="suggestions" role="group" aria-label="建议追问">
          {suggestions.map((text,i) => <button key={i} type="button" disabled={sendBlocked} onClick={()=>{
            if (runtime.connected || consent.approved || message.trim()) {
              if (!message.trim()) setMessage(text);
              input.current?.focus();
            } else void c.submit(text);
          }}>{text}</button>)}
        </div>}
    </div>
    <Rituals disabled={!interactive} interact={interact} />
    {notice && <div role="alert" className={notice.startsWith("本地 Mock ·") ? "sr-only" : "inline-notice"}>{notice}</div>}
    <form className="composer" onSubmit={event => {
      event.preventDefault();
      if (!sendBlocked) void c.submit(message);
    }}>
      {consent.expired && <button type="button" className="context-chip" onClick={consent.cancel}>
        <span>移除过期授权，保留草稿</span><Icon name="close" size={14} />
      </button>}
      {consent.approved && <button type="button" className="context-chip" aria-label="移除已授权的窗口上下文" onClick={consent.cancel}>
        <span>已授权一次：{consent.approved.windowTitle}</span><Icon name="close" size={14} />
      </button>}
      <textarea ref={input} rows={2} maxLength={2000} aria-label="发送给蕾缪乐的消息"
        value={message} disabled={busy} placeholder={runtime.connected ? "发给已连接的模型…" : "和小乐说句话…"}
        onChange={event=>setMessage(event.target.value)}
        onKeyDown={event=>{
          if(event.key==="Enter" && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode!==229) {
            event.preventDefault();
            if (!sendBlocked) void c.submit(message);
          }
        }}/>
      <div className="composer-actions">
        <button type="button" className="tool" title="读取窗口预览" aria-label="读取窗口预览" disabled={blocked} onClick={()=>void consent.request()}>
          <Icon name="context" size={16}/>
        </button>
        <button type="button" className="runtime-badge" data-connected={runtime.connected} aria-label="重新连接 Codex" title={runtime.connected ? [runtime.modelLabel, runtime.detail].filter(Boolean).join(" · ") : runtime.detail} disabled={sendBlocked}
          onClick={()=>void c.connect()}>
          {connecting?"连接中…":runtime.connected ? runtime.modelLabel ?? "已连接" : "本地回应 · 连接模型"}
        </button>
        <button type="submit" aria-label="发送" title="Enter 发送，Shift + Enter 换行" className="send" disabled={!message.trim()||sendBlocked}><Icon name="send" size={18}/></button>
      </div>
    </form>
  </>;
}
