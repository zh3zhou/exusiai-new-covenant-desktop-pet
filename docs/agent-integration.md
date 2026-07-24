# Dialogue provider and Agent integration guide

本文面向后续维护者和执行改造的 Codex Agent。它定义如何在不破坏离线桌宠、隐私边界和形态状态机的前提下，接入本机 Codex App Server、特定 Agent 或自定义 API。

## 当前事实

- 离线 Mock 已实现：渲染、拖拽、托盘、三形态、状态机和确定性本地回复不依赖账户、API Key、网络或 Codex 进程。
- 本机 Codex App Server 已实现：用户在界面显式重连后，Rust 宿主按需启动 stdio 子进程，执行初始化、账户检查和模型列表查询；首次向某个形态发送 Codex 回合时，才为该形态惰性创建或恢复一个由本应用拥有的线程。官方当前把 `codex app-server` 命令标为 experimental，因此本项目固定 CLI 版本、生成匹配 Schema，并只使用未开启 experimental capability 的协议子集。
- Codex 回合使用只读、无网络沙箱，并携带仓库的 `dialogue-response.schema.json`。最终回复在 Rust 信任边界校验，渲染器还会再次校验。
- 2026-07-16 的合成真实回合直接验证了账户、默认模型、`turn/start`、结构化最终消息和 TypeScript 合同校验；Rust 的同一 Schema 信任边界及 renderer 显示路径由独立自动化测试覆盖。它不是已安装 UI 的真实模型端到端测试，后者仍属于发布人工烟测。当前 UI 在 Codex 不可用、请求失败或回复无效时，只为该回合使用本地 Mock，并显示实际运行状态。
- 可配置 Provider 已实现：用户可选择本地 Codex、OpenAI Responses API、OpenAI-compatible Responses/Chat Completions 或纯 Mock，并设置全局模型与三形态覆盖。任意第三方 Agent 的专用能力协议仍需按本文件的扩展合同新增，不能仅凭“兼容 OpenAI”假定其拥有任务事件、审批或桌面控制能力。

对应源码入口：

- `apps/desktop/src/adapters/host.ts`：渲染器可见的窄宿主接口。
- `apps/desktop/src-tauri/src/app_server.rs`：当前 Codex 生命周期、线程所有权和协议边界。
- `apps/desktop/src-tauri/src/providers.rs`：Provider Profile、路由、HTTPS 客户端、协议探测和远程回复校验。
- `apps/desktop/src-tauri/src/credentials.rs`：Windows Credential Manager 的唯一密钥入口。
- `apps/desktop/src-tauri/src/commands.rs`：Tauri IPC 信任边界。
- `packages/contracts/schemas/dialogue-response.schema.json`：所有模型回复的共同输出合同。
- `packages/mock-dialogue/`：永远可用的本地回退。
- `packages/character-prompts/`：形态人格定义；不是 Provider 配置。

## 不可破坏的共同约束

1. 桌宠本体永远先于 Provider 可用。没有配置、认证、网络或模型时，传统桌宠和 Mock 对话仍须完整工作。
2. Provider 只能产生候选回复和标准化任务事件。它不能选择形态、解锁形态、直接发动画命令或绕过应用状态机。
3. 所有候选回复都必须通过同一个仓库 JSON Schema；未知字段、部分 JSON、流式半成品和无法解析的文本一律不显示、不执行。
4. `animationHint` 只是低优先级建议。最终动画由应用状态机决定。
5. 渲染器不得直接访问模型端点、读取密钥或启动进程。Provider 适配器及其配置解析属于 Rust 宿主信任边界。
6. 桌面上下文只可携带当次明确确认的快照。能力声明不等于授权。
7. Provider 失败时只允许回退到本地 Mock，不得静默把消息或桌面上下文转发给另一个远程 Provider。
8. API Key、刷新令牌和会话凭证不得出现在 Profile、普通配置、日志、IPC payload 或 renderer state 中。

## 三种运行模式

| 模式 | 启动依赖 | 网络 | 回复来源 | 失败行为 |
|---|---|---:|---|---|
| `mock` | 无 | 否 | 确定性本地表 | 保持传统桌宠可用 |
| `codex-app-server` | 受支持的本机 Codex 与已认证账户 | 由 Codex 账户/服务决定 | 本应用拥有的 Codex 线程 | 当前回合回退 Mock，保留手动重连入口 |
| `openai-responses` | Windows Credential Manager 中的 API Key | 是 | OpenAI Responses API | 当前回合只回退 Mock |
| `openai-compatible` | 显式 Profile；Bearer Key 可选 | 远程 HTTPS；环回 HTTP 可选 | Responses 或 Chat Completions | 当前回合只回退 Mock，不尝试其他远程端点 |

`mock` 不是“报错模式”，而是产品的基线模式。Provider 状态必须与宠物窗口生命周期解耦：连接失败不得关闭窗口、停止动画或阻止形态切换。

## 目标 Provider 边界

扩展实现应保持最小生命周期：

```text
未配置 -> 探测中 -> 可用 -> 处理回合 -> 可用
                  \-> 不可用/降级 -> 用户重试或回退 Mock
退出/切换 Profile -----------------> 释放资源
```

一个 Provider 只需要承担四类责任：

1. `probe`：验证配置、认证、兼容版本和可用模型/Agent，返回可展示且已脱敏的状态。
2. `startTurn`：接受形态、用户文本、可选的一次性上下文以及输出 Schema，返回候选最终回复。
3. `events`：把工作、等待输入、完成、失败等进度映射为现有领域事件；流式文本不能直接进入气泡。
4. `cancel/dispose`：取消本应用拥有的回合并释放进程、连接和临时数据。

能力应由适配器显式声明，例如 `structured-output`、`progress-events`、`thread-resume`、`desktop-context`、`cancel`。未声明能力默认不存在；声明能力也不能提升权限。审批、文件修改、命令执行和窗口控制需要独立威胁建模，不能作为普通对话能力顺带加入。

## Provider Profile 合同

渲染器可见且允许持久化的是不含密钥的 Profile 与路由：

```json
{
  "id": "private-agent",
  "displayName": "我的本地 Agent",
  "kind": "openai-compatible",
  "enabled": true,
  "endpoint": "http://127.0.0.1:9000/v1",
  "protocol": "auto",
  "credentialState": "missing",
  "lastProbeResult": null
}
```

- `credentialState` 只有 `present`/`missing`；渲染器永远拿不到密钥、凭据目标名或读取句柄。
- 远程端点强制 HTTPS；只有 `localhost`、`127.0.0.1` 和 `::1` 可使用 HTTP。客户端拒绝重定向和 URL 内嵌凭据、查询参数或片段。
- `auto` 不在真实对话中双发。用户点击兼容性测试并确认潜在极少量费用后，才先试 Responses、失败再试 Chat Completions，并保存解析出的协议。
- Profile 只保存连接元数据。角色 Prompt 继续由 `packages/character-prompts/` 独立管理。
- 全局 Provider 改变会清理三个形态的本地 Codex 线程映射；模型改变通过模型绑定检测只为受影响形态创建新线程。

## 回合与失败回退

推荐的应用级顺序：

1. 用户主动发送文本；应用固定本回合的形态和已确认的一次性上下文。
2. 若未启用 Provider，直接产生本地 Mock 回复，不探测网络。
3. 若已启用 Provider，先确认其当前状态，再向该 Provider 发送一次请求。
4. Provider 的进度只映射活动状态；最终候选回复经宿主 Schema 校验后才可进入 renderer。
5. 连接错误、超时、取消、无效 Schema 或不支持的能力均终止该 Provider 回合。
6. 应用清理/消费一次性上下文，并仅在本地生成 Mock 回复；不得将同一请求转发给其他远程服务。
7. UI 明确标记本条实际来自 Codex、指定 Provider 还是 Mock，避免把本地模板误认为模型回答。

自动重试只适合不会重复计费、重复副作用或重复上传上下文的探测。真实回合默认不自动重发。

## 新增 Provider 的重建清单

1. 先读根目录 `AGENTS.md`、本文件、`docs/privacy.md` 和现有 App Server 实现，记录当前接口与用户修改。
2. 为 Profile、状态、能力和错误建立版本化合同；决定哪些字段可持久化，哪些只能存在于安全凭据存储。
3. 在 Rust 宿主中实现适配器。保持 Tauri IPC 为 Provider 无关的窄接口，不把端点或密钥暴露给 renderer。
4. 实现显式探测与释放；启动桌宠时不得自动连接或弹出登录。
5. 把 Provider 事件转换为既有领域事件，不直接驱动形态或动画。
6. 在发送前重新验证消息长度、上下文同意记录、有效期和 Provider 能力。
7. 无论服务是否原生支持结构化输出，都要在 Rust 侧使用仓库 Schema 做最终校验。
8. 覆盖无配置、认证失败、端点不可达、超时、半段 JSON、未知字段、取消、Provider 崩溃和恢复；每种情况都验证传统桌宠仍可用。
9. 添加隐私扫描，证明普通配置和日志中不存在测试密钥或完整桌面上下文。
10. 更新用户可见的 Provider 身份、数据流、重连和删除凭据说明，再运行完整门禁。

## 给实现 Agent 的任务模板

```text
目标：为阿噗噜派！桌宠增加 <provider-name> 对话 Provider；离线 Mock 仍为无条件基线。

开始前：
- 阅读 AGENTS.md、docs/agent-integration.md、docs/privacy.md。
- 检查现有 HostAdapter、Rust commands、app_server、contracts 和测试；不要覆盖无关修改。
- 先列出 Provider 的认证来源、数据出口、能力、持久化字段和明确非目标。

边界：
- 所有模型/Agent 通信都在 Rust 宿主中完成；renderer 不接触端点或凭据。
- 配置只保存 secretRef，不保存 secret。
- 形态只由应用状态机控制；Provider 不得输出形态字段或最终 AnimationCommand。
- 最终回复必须通过 dialogue-response.schema.json；失败只回退本地 Mock。
- 不自动把失败请求转发到第二个远程 Provider，不自动重发真实回合。
- 桌面上下文必须是一次性、未过期且已确认的快照。

交付：
- 版本化 Profile/能力合同与迁移策略。
- 宿主适配器、最小 IPC、状态展示和安全释放。
- 单元、合同、错误回退、隐私和 renderer 测试。
- 更新 agent-integration/privacy/verification 文档。
- 报告改动文件、实际运行命令、退出码、未验证的人工项和残余风险。

完成门禁：pnpm verify。任何失败时不得声称完成。
```

## 验证模板

实现 Provider 后至少执行：

```powershell
pnpm typecheck
pnpm test:contract
pnpm test:renderer
pnpm verify:privacy
pnpm verify
```

Codex App Server 变更还应执行当前仓库提供的诊断（它不等价于真实模型回合）：

```powershell
pnpm verify:codex-probe
pnpm verify:app-server
```

人工验收需记录：

| 场景 | 操作 | 必须观察到 |
|---|---|---|
| 无 Provider/API | 断网并启动、切形态、发送消息 | 桌宠正常；无认证弹窗；明确显示 Mock |
| Provider 可用 | 手动连接后发送无敏感测试消息 | 显示 Provider 身份；最终气泡通过 Schema |
| Provider 失败 | 回合中停止服务或使用无效认证 | 本条本地 Mock；宠物不退出；不转发到其他远程服务 |
| 无效输出 | 返回附加字段、非 JSON 或部分 JSON | 内容不显示；状态机/形态不变；安全回退 |
| 一次性上下文 | 确认后发送一次，再重试或切 Provider | 只发送一次；失败后不复用、不跨 Provider |
| 凭据检查 | 搜索配置、日志与 IPC 调试输出 | 只有 `secretRef`，没有密钥或令牌 |

证据记录必须包含日期、Windows/Codex/Provider 版本、Profile ID（不得含密钥）、命令、退出码、实际结果和仍需人工确认的事项。

## 尚未决定

- Provider 是用户每次显式选择，还是允许一个本地的确定性路由规则；默认应为显式选择。
- 特定 Agent 使用已有 Provider 的 `agentRef`，还是由本应用管理独立会话；不得假定可订阅其他进程拥有的任务。
- 第三方特定 Agent 若需要任务事件、取消或审批，应使用独立能力合同还是只作为 OpenAI-compatible 纯对话端点。
- 是否允许远程 Provider 接收桌面上下文；即使允许，也必须逐次确认且默认关闭。
- 是否为远程 Provider 增加仅内存的多轮历史；当前直接 API 请求保持无本地持久对话副本。
