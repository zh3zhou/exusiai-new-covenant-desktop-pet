import { validateModelResponse, type PetForm, type ModelResponse } from "@apulupie/contracts";
import { classifyMockIntent, createMockResponse, SAFE_INVALID_OUTPUT_FALLBACK, type MockIntent } from "@apulupie/mock-dialogue";
import { useCallback, useEffect, useRef, useState } from "react";
import type { HostAdapter } from "../adapters/host";
import type { DialogueRouting, ProviderKind, RuntimeStatus } from "../renderer/types";
import { useConsent } from "./useConsent";

const local = (detail = "只在本地回应。点击后尝试连接已配置的模型。"): RuntimeStatus =>
  ({ mode: "mock", connected: false, detail });

type Connection = RuntimeStatus & { overrides?: DialogueRouting["formModelOverrides"] };
const services: Record<RuntimeStatus["mode"], string> = {
  codex: "Codex", openai: "OpenAI", compatible: "兼容服务", mock: "本地",
};
const modes: Record<ProviderKind, RuntimeStatus["mode"]> = {
  "codex-app-server": "codex", "openai-responses": "openai", "openai-compatible": "compatible",
};

// The status label alone does not account for per-form overrides. Read only
// the existing local routing snapshot, never a second provider/model probe.
async function connection(host: HostAdapter): Promise<Connection> {
  const status = await host.runtimeStatus();
  if (!status.connected) return status;
  const snapshot = await host.providerSnapshot().catch(() => null);
  const profile = snapshot?.profiles.find(p => p.enabled && p.id === snapshot.routing.activeProfileId);
  const service = services[status.mode];
  if (!snapshot || !profile || modes[profile.kind] !== status.mode) return { ...status, modelLabel: service };
  return {
    ...status,
    overrides: snapshot.routing.formModelOverrides,
    modelLabel: snapshot.routing.defaultModelId?.trim() || status.modelLabel?.trim() ||
      profile.displayName.trim() || service,
  };
}

type Report = (notice: string | null) => void;

export function useConversation(host: HostAdapter, form: PetForm, report: Report,
  begin: (message: string) => void, finish: (status: "completed" | "failed") => void,
  onLocal: (intent: MockIntent) => void) {
  const consent = useConsent(host, report);
  const [connected, setRuntime] = useState<Connection>(local);
  const { overrides, ...status } = connected;
  const runtime: RuntimeStatus = { ...status, modelLabel: overrides?.[form]?.trim() || status.modelLabel };
  const [connecting, setConnecting] = useState(false);
  const [sendingForm, setSendingForm] = useState<PetForm | null>(null);
  const busy = sendingForm !== null;
  // Store only each form's unsent draft and latest reply in memory; never a grant.
  const [drafts, setDrafts] = useState<Partial<Record<PetForm,string>>>({});
  const message = drafts[form] ?? "";
  const setMessage = (value: string) => setDrafts(prev => ({ ...prev, [form]:value }));
  const [answers, setAnswers] = useState<Partial<Record<PetForm, ModelResponse>>>({});
  const setAnswer = (reply: ModelResponse) => setAnswers(prev => ({ ...prev, [form]: reply }));
  const epoch = useRef(0);
  const inFlight = useRef(false);
  const lastForm = useRef(form);
  const invalidateRuntime = useCallback(() => {
    epoch.current++;
    setConnecting(false);
    setRuntime(local("连接配置已改变，点击后按新配置连接。"));
    consent.cancel();
  }, [consent.cancel]);
  useEffect(() => {
    if (lastForm.current !== form) {
      lastForm.current = form;
      report(null);
      consent.cancel();
    }
  }, [form, report, consent.cancel]);

  async function connect() {
    if (connecting || inFlight.current || consent.expired) return;
    const id = ++epoch.current;
    setConnecting(true);
    consent.cancel();
    report(null);
    try {
      const status = await connection(host);
      if (epoch.current !== id) return;
      setRuntime(status);
      if (!status.connected) report("当前使用本地 Mock。可在连接设置中选择回答来源。");
    } catch {
      if (epoch.current === id) {
        setRuntime(local());
        report("暂时连不上，仍可在本地和小乐聊天。");
      }
    } finally {
      if (epoch.current === id) setConnecting(false);
    }
  }

  async function submit(text: string) {
    const trimmed = text.trim();
    if (!trimmed || inFlight.current || connecting || consent.loading || consent.preview) return;
    const context = consent.take();
    if (context === null) return;
    if (!runtime.connected) {
      if (context) consent.release(context);
      setMessage("");
      setAnswer(createMockResponse({ form, message: trimmed }));
      report("本地 Mock · 仅在此设备上回应");
      onLocal(classifyMockIntent(trimmed));
      return;
    }
    inFlight.current = true;
    let status: "completed" | "failed" = "failed";
    setSendingForm(form);
    setMessage("");
    report(null);
    begin(trimmed);
    const show = (reply: ModelResponse, notice?: string) => {
      setAnswer(reply);
      if (notice && form === lastForm.current) report(notice);
    };
    try {
      const candidate = await host.sendDialogue({ form, text: trimmed, context });
      if (candidate === null) {
        if (context) consent.release(context);
        setRuntime(local());
        show(createMockResponse({ form, message: trimmed }), "连接未就绪，已切回本地 Mock。");
      } else {
        const result = validateModelResponse(candidate);
        if (result.ok && result.value) {
          status = "completed";
          show(result.value);
        }
        else {
          setRuntime(local());
          show(SAFE_INVALID_OUTPUT_FALLBACK, "回复未通过 Schema 校验，已切回本地。");
        }
      }
    } catch {
      if (context) consent.release(context);
      setRuntime(local());
      show(createMockResponse({ form, message: trimmed }), "连接中断，已切回本地 Mock。");
    } finally {
      inFlight.current = false;
      setSendingForm(null);
      finish(status);
    }
  }

  return { consent, runtime, busy, connecting, connect, invalidateRuntime, message, setMessage, submit,
    answering: sendingForm === form, reply: answers[form] ?? null };
}
