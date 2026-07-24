import { useEffect, useMemo, useState } from "react";
import type { HostAdapter } from "../adapters/host";
import type {
  DialogueRouting,
  FormId,
  ProviderModelOption,
  ProviderProfile,
  ProviderSnapshot,
} from "./types";

const FORM_OPTIONS: Array<{ id: FormId; label: string }> = [
  { id: "new-covenant-angel", label: "新约能天使" },
  { id: "child-remiel", label: "幼年蕾缪乐" },
  { id: "apple-remiel", label: "苹果乐" },
];

interface Props {
  host: HostAdapter;
  dialogueBusy: boolean;
  onRuntimeInvalidated(): void;
  onNotice(message: string): void;
}

function compatibleProfile(): ProviderProfile {
  return {
    id: `compatible-${Date.now().toString(36)}`,
    displayName: "兼容 API",
    kind: "openai-compatible",
    endpoint: "http://127.0.0.1:11434/v1",
    protocol: "auto",
    enabled: true,
    credentialState: "missing",
  };
}

export function ProviderSettings({ host, dialogueBusy, onRuntimeInvalidated, onNotice }: Props) {
  const [snapshot, setSnapshot] = useState<ProviderSnapshot | null>(null);
  const [selectedProfileId, setSelectedProfileId] = useState<string>("codex-local");
  const [draft, setDraft] = useState<ProviderProfile | null>(null);
  const [models, setModels] = useState<ProviderModelOption[]>([]);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    let active = true;
    void host.providerSnapshot()
      .then((next) => {
        if (!active) return;
        setSnapshot(next);
        const selected = next.routing.activeProfileId === "mock"
          ? next.profiles[0]?.id
          : next.routing.activeProfileId;
        if (selected) setSelectedProfileId(selected);
      })
      .catch(() => onNotice("无法读取模型与连接配置；普通 Mock 对话仍可使用。"));
    return () => { active = false; };
  }, [host, onNotice]);

  const selectedProfile = useMemo(
    () => snapshot?.profiles.find((profile) => profile.id === selectedProfileId) ?? null,
    [selectedProfileId, snapshot],
  );

  useEffect(() => {
    setDraft((current) => selectedProfile
      ? { ...selectedProfile }
      : current?.id === selectedProfileId ? current : null);
    setModels([]);
  }, [selectedProfile, selectedProfileId]);

  const locked = dialogueBusy || working || Boolean(snapshot?.busy);
  const routingProfileMatches = snapshot?.routing.activeProfileId === selectedProfileId;

  async function updateRouting(routing: DialogueRouting) {
    if (locked) return;
    setWorking(true);
    try {
      const next = await host.setDialogueRouting(routing);
      setSnapshot(next);
      onRuntimeInvalidated();
      onNotice(next.routing.activeProfileId === "mock"
        ? "已切换为纯本地 Mock，不会联系远程服务。"
        : "连接或模型路由已保存；受影响形态会在下一条消息创建新会话。");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "模型路由保存失败。" );
    } finally {
      setWorking(false);
    }
  }

  async function loadModels() {
    if (!selectedProfile || locked) return;
    setWorking(true);
    try {
      const nextModels = await host.listProviderModels(selectedProfile.id);
      setModels(nextModels);
      onNotice(`已读取 ${nextModels.length} 个可用模型；列表来自当前 Provider。`);
    } catch (error) {
      setModels([]);
      onNotice(error instanceof Error ? error.message : "模型列表读取失败。" );
    } finally {
      setWorking(false);
    }
  }

  async function saveDraft() {
    if (!draft || locked) return;
    setWorking(true);
    try {
      const next = await host.saveProviderProfile(draft);
      setSnapshot(next);
      setSelectedProfileId(draft.id);
      onRuntimeInvalidated();
      onNotice("Provider 配置已保存；普通配置文件中不包含 API Key。" );
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Provider 配置保存失败。" );
    } finally {
      setWorking(false);
    }
  }

  async function manageCredential(remove: boolean) {
    if (!selectedProfile || locked) return;
    setWorking(true);
    try {
      const next = remove
        ? await host.deleteProviderCredential(selectedProfile.id)
        : await host.promptProviderCredential(selectedProfile.id);
      setSnapshot(next);
      onRuntimeInvalidated();
      onNotice(remove
        ? "已从 Windows 凭据管理器删除该 Provider 的密钥。"
        : "凭据状态已刷新；密钥值没有进入桌宠界面。" );
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Windows 凭据操作失败。" );
    } finally {
      setWorking(false);
    }
  }

  async function probe() {
    if (!selectedProfile || locked) return;
    if (selectedProfile.kind !== "codex-app-server"
      && !window.confirm("兼容性测试会发送一条最短结构化请求，可能产生极少量 API 费用。继续吗？")) {
      return;
    }
    setWorking(true);
    try {
      const next = await host.probeProvider(selectedProfile.id);
      setSnapshot(next);
      const result = next.profiles.find((profile) => profile.id === selectedProfile.id)?.lastProbeResult;
      onNotice(result?.detail ?? "兼容性测试已完成。" );
      onRuntimeInvalidated();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "兼容性测试失败。" );
    } finally {
      setWorking(false);
    }
  }

  if (!snapshot) {
    return <div className="provider-settings"><p>正在读取模型配置…</p></div>;
  }

  return (
    <section className="provider-settings" aria-label="模型与连接设置">
      <div className="provider-section-heading">
        <strong>模型与连接</strong>
        <span>密钥只存 Windows 凭据管理器</span>
      </div>

      <label>
        当前回答来源
        <select
          value={snapshot.routing.activeProfileId}
          disabled={locked}
          onChange={(event) => {
            if (event.target.value !== "mock") setSelectedProfileId(event.target.value);
            void updateRouting({
              activeProfileId: event.target.value,
              defaultModelId: undefined,
              formModelOverrides: {},
            });
          }}
        >
          <option value="mock">本地 Mock（离线）</option>
          {snapshot.profiles.filter((profile) => profile.enabled).map((profile) => (
            <option key={profile.id} value={profile.id}>{profile.displayName}</option>
          ))}
        </select>
      </label>

      <div className="provider-profile-picker">
        <label>
          编辑 Provider
          <select
            value={selectedProfileId}
            disabled={locked}
            onChange={(event) => setSelectedProfileId(event.target.value)}
          >
            {snapshot.profiles.map((profile) => (
              <option key={profile.id} value={profile.id}>{profile.displayName}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="secondary-button"
          disabled={locked}
          onClick={() => {
            const profile = compatibleProfile();
            setDraft(profile);
            setSelectedProfileId(profile.id);
            setModels([]);
          }}
        >
          新增兼容端点
        </button>
      </div>

      {draft && (
        <div className="provider-editor">
          <label>
            名称
            <input
              value={draft.displayName}
              disabled={locked || draft.kind !== "openai-compatible"}
              onChange={(event) => setDraft({ ...draft, displayName: event.target.value })}
            />
          </label>
          {draft.kind === "openai-compatible" && (
            <>
              <label>
                端点（远程必须 HTTPS）
                <input
                  value={draft.endpoint ?? ""}
                  disabled={locked}
                  spellCheck={false}
                  onChange={(event) => setDraft({ ...draft, endpoint: event.target.value })}
                />
              </label>
              <label>
                协议
                <select
                  value={draft.protocol}
                  disabled={locked}
                  onChange={(event) => setDraft({
                    ...draft,
                    protocol: event.target.value as ProviderProfile["protocol"],
                  })}
                >
                  <option value="auto">自动（需显式测试）</option>
                  <option value="responses">Responses API</option>
                  <option value="chat-completions">Chat Completions</option>
                </select>
              </label>
            </>
          )}
          <div className="provider-actions">
            {draft.kind !== "codex-app-server" && selectedProfile && (
              <button type="button" className="secondary-button" disabled={locked} onClick={() => void manageCredential(false)}>
                {draft.credentialState === "present" ? "更换 API Key" : "设置 API Key"}
              </button>
            )}
            {draft.kind !== "codex-app-server" && selectedProfile && draft.credentialState === "present" && (
              <button type="button" className="secondary-button" disabled={locked} onClick={() => void manageCredential(true)}>
                删除密钥
              </button>
            )}
            <button type="button" className="secondary-button" disabled={locked} onClick={() => void saveDraft()}>
              保存配置
            </button>
            <button type="button" className="secondary-button" disabled={locked} onClick={() => void probe()}>
              兼容性测试
            </button>
          </div>
          {draft.lastProbeResult && (
            <p className={draft.lastProbeResult.ok ? "probe-ok" : "probe-failed"}>
              {draft.lastProbeResult.detail}
            </p>
          )}
        </div>
      )}

      <div className="model-routing">
        <div className="provider-actions">
          <button type="button" className="secondary-button" disabled={locked || !selectedProfile || !routingProfileMatches} onClick={() => void loadModels()}>
            刷新模型列表
          </button>
          <span>{models.length ? `${models.length} 个模型` : "尚未读取"}</span>
        </div>
        <label>
          全局默认模型
          <select
            value={snapshot.routing.defaultModelId ?? ""}
            disabled={locked || models.length === 0 || !routingProfileMatches}
            onChange={(event) => void updateRouting({
              ...snapshot.routing,
              defaultModelId: event.target.value || undefined,
            })}
          >
            <option value="">Provider 默认 / 列表首项</option>
            {models.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}
          </select>
        </label>
        {FORM_OPTIONS.map((form) => (
          <label key={form.id}>
            {form.label}覆盖
            <select
              value={snapshot.routing.formModelOverrides[form.id] ?? ""}
              disabled={locked || models.length === 0 || !routingProfileMatches}
              onChange={(event) => {
                const overrides = { ...snapshot.routing.formModelOverrides };
                if (event.target.value) overrides[form.id] = event.target.value;
                else delete overrides[form.id];
                void updateRouting({ ...snapshot.routing, formModelOverrides: overrides });
              }}
            >
              <option value="">跟随全局</option>
              {models.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}
            </select>
          </label>
        ))}
      </div>

      <p className="provider-privacy-copy">
        Provider 不可用、401、超时或输出不合规时，本条只回退本地 Mock；不会静默改用其他远程服务。
      </p>
    </section>
  );
}
