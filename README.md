阿噗噜派！

# Exusiai the New Covenant Desktop Pet

> 中文优先 · [English](#english)

一个面向 Windows 11 的非官方同人桌宠项目：既可作为 Codex 自定义宠物，也可作为独立桌面伴侣运行。独立版在没有 Codex、网络或 API 密钥时仍能以本地 Mock 模式工作。

**当前状态：`v1.0.0-rc.6` 已作为公开预览版发布。** 本地与 GitHub Windows CI、安装、性能、公开素材及发布附件门禁已通过；Codex 四状态/16 方向、Web 上传、SmartScreen 目视确认及 Gitee 双站哈希仍标记为待验证。它是未签名的候选版本，不是稳定版。

本项目与 Hypergryph、Yostar、鹰角网络、明日方舟或 OpenAI 无官方合作、认可或隶属关系。“Exusiai the New Covenant”等角色名称、角色设定及相关商标属于各自权利方。详见[版权与素材](#版权与素材)和 [NOTICE](NOTICE)。

## 两种版本

> **三形态互动升级 · 源码预览**：本分支的独立版支持长按摸头、分苹果派、按形态保留草稿，以及可选的附近散步。下方 RC6 下载仍是上一次发行版。源码默认使用已审核的公开图集；评审中的绘图不会随分支分发。
> 体验这个版本时，请让 Agent 拉取 `upgrade/xiaole-three-forms` 分支，在独立目录运行 `pnpm install --frozen-lockfile`、`pnpm verify`、`pnpm dev`。不用登录也可以玩。

| 版本 | 适合谁 | 能做什么 | 不包含什么 |
|---|---|---|---|
| CodexPet 版 | 已使用 Codex Pets 的用户 | 在 Codex 中显示 Running、Needs input、Ready、Blocked 与注视方向动画 | 对话框、Provider 配置、专注计时器 |
| 桌面本地版 | 想要独立 Windows 桌宠的用户 | 透明无框、拖拽/置顶/穿透、三形态、Mock/Codex/API 对话、专注计时和任务注意中心 | 内置 Codex CLI、遥测、自动更新、聊天养成数据 |

两个版本使用同一套已验证的标准图集。Codex Desktop/CLI 包为 `1536×2288` 的 v2 图集；Codex Web 上传版由同一图集确定性裁出前九行，尺寸为 `1536×1872` 且不超过 20 MiB。

## 截图

![三形态公开动画预览](docs/public-release/images/three-forms-preview.png)

上图来自三套已通过公开来源、比例和方向硬门的规范动画图集。桌面版与 CodexPet 实机截图仍属于 RC 人工烟测证据；在它们完成前 Release 只能保持草稿状态。

## 最推荐：让 Agent 帮你安装或诊断

这套项目同时涉及 Windows、WebView2、Rust、pnpm、Codex CLI 和可选 Provider。最稳妥的方式是把仓库交给 Codex/其他编程 Agent，让它先读取 `AGENTS.md`，检查环境，再选择下载、构建或诊断；不要让 Agent 抓取角色官方素材、打印凭据或复制未知 Codex 二进制。

可复制给 Agent：

```text
请阅读仓库根目录 AGENTS.md 和 README.md。我的目标是在 Windows 11 上使用阿噗噜派桌宠。
先只读检查系统、WebView2、Node/pnpm、Rust 和可执行的 Codex CLI；不得读取或打印 API 密钥，
不得下载或提交官方/水印角色素材。优先选择最新 Release 的未签名 EXE；如果我要求源码构建，
运行仓库声明的安装和验证命令。Codex 不可用时确认 Mock 模式仍能启动。最后列出实际执行的命令、
退出码、安装位置、SmartScreen/SHA256 检查结果，以及仍需我手工完成的视觉烟测。
```

## 下载桌面 EXE

- [RC6 Release 页面](https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/releases/tag/v1.0.0-rc.6)
- [直接下载 Windows x64 安装包](https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/releases/download/v1.0.0-rc.6/Apulupie-Windows-x64-Setup.exe)
- [下载全部历史版本](https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/releases)
- [未来稳定版 latest 页面](https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/releases/latest)（GitHub 的 `latest` 不包含 prerelease）
- [未来稳定版固定 EXE 地址](https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/releases/latest/download/Apulupie-Windows-x64-Setup.exe)（RC6 请使用上方直链）

GitHub Actions 生成的 RC6 安装包 SHA-256：

```text
EC2B9B6ED21AF61CAB8A1FC5B3BF3392C8C5672B83D334D6BF46F9F0B6F9FF73
```

首发 EXE 未进行代码签名，Windows SmartScreen 可能提示未知发布者。下载后先将文件 SHA-256 与同一 Release 中的 `SHA256SUMS.txt` 对照，再运行安装程序。Release 还应包含 `Apulupie-Codex-Pets.zip`、`Apulupie-Web-Pets.zip`、完整创建 Prompt、Hatch-Pet 快速入口、独立验收清单、`sbom.cdx.json` 和 `THIRD_PARTY_NOTICES.md`。

Gitee 只镜像 GitHub 草稿 Release 已生成并校验过的附件，不在两个平台分别构建。只有 Gitee 给出稳定附件地址后，本 README 才会增加 EXE 直链；不使用第三方 GitHub 代理。

公开 EXE **不捆绑 Codex CLI**。它按以下顺序探测：

1. `APULUPIE_CODEX_PATH`；
2. 兼容一个版本的旧变量 `REMIEL_CODEX_PATH`；
3. 系统 `PATH` 中的 `codex`。

找不到 Codex 不会阻止桌宠启动：请选择 Mock，或在设置中配置受支持的 API Provider。

## 安装 CodexPet 并用 `/pet` 唤醒

从 Release 下载 `Apulupie-Codex-Pets.zip`，解压后把三个完整目录复制到：

```text
%USERPROFILE%\.codex\pets\exusiai-new-covenant\
%USERPROFILE%\.codex\pets\young-exusiai\
%USERPROFILE%\.codex\pets\apulupie\
```

每个目录必须只把 `pet.json` 和 `spritesheet.webp` 作为安装包内容。重启 Codex，进入 **Settings → Pets**，刷新并选择自定义宠物；输入 `/pet`（或在命令菜单选择 Wake Pet）即可唤醒，再次输入 `/pet` 可收起。Web 版可在 Pets 的自定义上传入口选择 `dist/web-pets/<slug>.webp`。界面变化时以 [Codex Pets 官方指南](https://learn.chatgpt.com/docs/pets)为准。

注意：CodexPet 版是动画宠物，不是独立对话模型，也不会自动连接本仓库桌面版的线程。

## 从源码构建桌面版

### 前置条件

- Windows 11 x64；
- Node.js 24+ 与 pnpm 11；
- Rust stable 与 Visual Studio C++ Build Tools；
- Microsoft Edge WebView2 Runtime；
- Web 图集派生另需 Python 3 + Pillow。

```powershell
git clone https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet.git
cd exusiai-new-covenant-desktop-pet
pnpm install --frozen-lockfile
pnpm verify:public
pnpm verify
pnpm build:windows:public
```

开发时使用 `pnpm dev` 启动原生 Tauri 窗口；`pnpm dev:renderer` 只用于浏览器渲染器调试。公开构建不得运行旧的 sidecar 暂存脚本，也不得把 `codex.exe` 放进安装包。

## Codex、API 与 Mock

- **Mock**：完全本地、确定性回复；无账户、无网络、无 API Key 仍可使用传统桌宠功能。
- **Codex App Server**：使用外部可执行的 Codex CLI 和它管理的登录；只跟踪本应用创建或恢复的线程。
- **OpenAI Responses API**：API Key 由 Windows 原生凭据流程写入 Credential Manager，WebView 只能看到“已配置/未配置”。
- **OpenAI-compatible**：远程端点必须是 HTTPS；只有 `localhost`/`127.0.0.1` 可使用 HTTP。兼容性探测只能由用户主动触发，并可能产生极少量费用。

Provider 或模型失败时只回退到 Mock，不会静默切换到另一个付费服务。模型回复必须通过 JSON Schema；模型不能切换形态、批准命令、控制窗口或绕过上下文授权。

## 日常使用

先试试：长按约半秒摸头，轻点打开对话，移动 6 像素开始拖拽。连续悬停只问候一次。收起气泡不会退出；启用鼠标穿透后可从托盘关掉它。

- 在离线模式下，问幼年小乐「一起想点子」，再选「缝在披风上」。想听不一样的结局，可以换成「带风去屋顶」。
- 在三分钟内，分别给每种形态按一次「分苹果派」。试试让不同的小乐拿最后一块。重启会重置，不储存互动记录。
- 想让她自己走两步，在陪伴偏好里选「活泼」并勾选「允许在附近散步」。她只在放置点附近活动；苹果乐不散步。开启减少动态效果时暂停。
- 以上是独立版的交互。CodexPet 的拖拽、悬停次数及播放节奏由 Codex 控制。

- 三种形态：新约能天使（工作/深度对话）、幼年能天使（探索/学习）、阿噗噜派（低打扰休息）。
- 形态由用户手动切换和锁定；模型无权修改。
- 支持拖拽、置顶、鼠标穿透、托盘菜单和对话气泡。
- 陪伴活跃度分安静、均衡、活泼；阿噗噜派不会超过安静上限，自发动作不会主动弹文字。
- 25/5 专注计时器完全本地且只在用户主动启动后运行。
- 系统通知默认关闭；任务注意中心只汇总本应用管理的线程。
- 应用不申请麦克风权限。文本框支持 Windows IME；需要语音转文字时可使用输入法本身提供的功能。

## 隐私

- 默认不上传聊天记录、截图、UI 文本或桌面信息，也不加入遥测。
- 用户主动向远程 Provider 发送消息时，消息和确认预览过的上下文会发送给对应服务。
- 各形态只在内存中分别保留草稿和最近一次答复，退出后清空。普通 Codex 线程可恢复，本应用只持久化线程与模型标识，不复制聊天记录。
- 不采集键盘、剪贴板历史、密码字段、麦克风或后台音频。
- 当前版本仅提供用户主动请求的进程名和窗口标题预览，不采集 UI 文本或截图。无法确认进程时不读标题。一次性授权到期会清除预览并阻止误发；附带窗口信息的 Codex 消息使用不复用的临时线程。服务端的数据处理由所选服务决定。

详见[隐私说明](docs/privacy.md)和[安全政策](SECURITY.md)。

## 版权与素材

代码以 [Apache-2.0](LICENSE) 发布。贡献者有权许可的原创重绘贡献按 [CC BY-NC 4.0](ART_ASSETS_LICENSE.md) 提供；该许可**只覆盖贡献者自己的绘制表达**，不授予原角色、名称、商标、世界观或官方素材的任何权利，也不得用来暗示官方合作。

仓库不接受从游戏包、官网、官方客户端、商品图或社交平台提取/去水印的素材。私人参考、生成中间文件和旧图集必须留在忽略目录。若你是权利方并希望下架内容，请按 [SECURITY.md 的版权下架流程](SECURITY.md#版权下架--copyright-takedown)联系维护者。

## 验证与发布

```powershell
pnpm verify:public
pnpm build:codex-pets
pnpm build:web-pets
pnpm verify
pnpm build:windows:public
pnpm verify:release
```

空闲性能门需要先启动独立桌面版、切换到阿噗噜派并保持静置，然后在另一终端运行完整十分钟采样：

```powershell
$env:APULUPIE_PID = (Get-Process apulupie* | Select-Object -First 1 -ExpandProperty Id)
$env:APULUPIE_BENCH_SECONDS = 600
$env:APULUPIE_BENCH_ENFORCE = 1
pnpm bench:idle
```

报告必须同时满足平均 CPU `<1%` 与 P95 `<2%`，否则 RC 保持草稿。

标签工作流只创建**草稿 Release**。三形态视觉确认、完整 provenance、公开预检零问题、Windows RC 安装烟测以及 Codex/Web 动画烟测全部通过后，才由维护者手动发布。参见[发布简报](docs/public-release/launch-brief.md)、[RC 发布包](docs/public-release/release-pack.md)、[发布清单](docs/public-release/release-checklist.md)与[变更记录](CHANGELOG.md)。

## 为其他角色创建类似项目

- [Hatch-Pet 快速创建 Prompt](docs/prompts/create-codex-v2-pet-hatch.zh-CN.md)——推荐路径；让当前 Skill 负责流程、验证和安装，避免重复规则漂移。
- [创建任意角色的 Codex v2 宠物：可移植完整 Prompt](docs/prompts/create-codex-v2-pet.zh-CN.md)——单文件分享版，也覆盖 GPT Image、其他 Agent 与人工流程。
- [Codex v2 Pet 独立验收清单](docs/prompts/codex-v2-pet-acceptance-checklist.zh-CN.md)——区分素材完成、已验证和已安装烟测，要求逐项证据。
- [完整桌面伴侣项目详细 Prompt](docs/prompts/create-desktop-companion.zh-CN.md)

请替换角色和授权信息，不要把本项目的角色图集当作通用模板复制。

## 贡献

提交前阅读 [CONTRIBUTING.md](CONTRIBUTING.md)、[行为准则](CODE_OF_CONDUCT.md)、[公开素材来源规范](docs/asset-provenance.md)与 [AGENTS.md](AGENTS.md)。任何角色素材贡献都必须证明自己有权按声明许可提供，并通过整行动画与比例 QA；不能只拼补单格。

## 故障排查

- **只有白框/看不见宠物**：确认使用原生 EXE 而不是浏览器调试页；更新 WebView2；检查图集验证结果；不要用私有旧图集替代。
- **拖动动画静止或闪回**：运行逐帧时钟、拖动方向和原子纹理交换测试；不要恢复固定 `125ms` 或异步覆盖旧纹理的实现。
- **关闭气泡崩溃**：保留崩溃日志，运行 renderer 与 Windows 对话压力烟测；不要删除 Mock 回退来“修复”。
- **Codex 未连接**：运行 `codex --version`，检查 `APULUPIE_CODEX_PATH`/`PATH`，再运行 `pnpm verify:codex-probe`；无 Codex 时先验证 Mock。
- **API 模型为空/401**：重新保存 Credential Manager 凭据并手动刷新模型；应用不会把密钥写入普通配置或日志。
- **Windows 拦截安装**：对照 Release SHA-256；未签名构建仍可能触发 SmartScreen。

---

<a id="english"></a>

# English

## What this is

**Apulupie / Exusiai the New Covenant Desktop Pet** is an unofficial Windows 11 fan companion with two distributions: Codex custom pets and a standalone Tauri desktop application. The standalone app remains useful in deterministic local Mock mode without Codex, a network connection, or an API key.

**Status: `v1.0.0-rc.6` is publicly available as a preview release.** Local and GitHub Windows CI, installation, performance, public-asset, and release-artifact gates pass. Codex four-state/16-direction smoke, Web upload, SmartScreen visual confirmation, and Gitee cross-host hashing remain marked as pending. This is an unsigned release candidate, not a stable release.

This project is not affiliated with, endorsed by, or sponsored by Hypergryph, Yostar, Arknights, or OpenAI. Character names, character concepts, and related marks belong to their respective owners.

## Two editions

> **Source preview**: the standalone app on this branch adds press-and-hold gestures, pie sharing, per-form drafts and optional short walks. The RC6 downloads are unchanged. The source uses the reviewed public atlases; private art previews are not included.
> Ask your Agent to check out `upgrade/xiaole-three-forms` in a separate directory and run `pnpm install --frozen-lockfile`, `pnpm verify`, then `pnpm dev`. No sign-in is needed.

| Edition | Purpose | Includes | Does not include |
|---|---|---|---|
| CodexPet | Codex Pets users | Running, Needs input, Ready, Blocked, and look-direction animation | Dialogue UI, providers, focus timer |
| Standalone desktop | Independent Windows companion | Transparent frameless window, drag/topmost/passthrough, three forms, Mock/Codex/API dialogue, focus timer, attention center | Bundled Codex CLI, telemetry, auto-update, chat/affection history |

Both editions derive from the same validated canonical sheets. Desktop/CLI packages use Codex v2 `1536×2288`; Web uploads are deterministic top-nine-row `1536×1872` derivatives below 20 MiB.

## Screenshots

![Public three-form animation preview](docs/public-release/images/three-forms-preview.png)

This preview is derived from the canonical animation sheets that passed public provenance, proportion, and hard direction gates. Real standalone and CodexPet screenshots remain part of the RC manual-smoke evidence; the Release stays a draft until those checks are complete.

## Recommended installation: ask an Agent

The safest route is to give the repository to Codex or another coding Agent. Ask it to read `AGENTS.md`, inspect Windows/WebView2/Node/pnpm/Rust/Codex without mutating first, then choose the Release installer or a source build. It must not fetch official art, print credentials, or copy an unknown Codex binary.

```text
Read AGENTS.md and README.md. Help me use Apulupie on Windows 11. First inspect Windows,
WebView2, Node/pnpm, Rust, and an externally executable Codex CLI without printing secrets.
Prefer the latest unsigned Release EXE; build from source only if I request it. Do not fetch,
extract, or commit official or watermarked character assets. Verify SHA256, confirm Mock mode
works without Codex, and report every command, exit code, install path, and remaining manual smoke test.
```

## Download the Windows app

- [RC6 Release page](https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/releases/tag/v1.0.0-rc.6)
- [Direct Windows x64 installer download](https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/releases/download/v1.0.0-rc.6/Apulupie-Windows-x64-Setup.exe)
- [All releases](https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/releases)
- [Future stable latest page](https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/releases/latest) (`latest` excludes prereleases)
- [Future stable fixed EXE URL](https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/releases/latest/download/Apulupie-Windows-x64-Setup.exe) (use the RC6 direct link above for this candidate)

GitHub Actions RC6 installer SHA-256:

```text
EC2B9B6ED21AF61CAB8A1FC5B3BF3392C8C5672B83D334D6BF46F9F0B6F9FF73
```

The first release is unsigned and may trigger SmartScreen. Compare the installer SHA-256 with `SHA256SUMS.txt` before running it. A Release also includes `Apulupie-Codex-Pets.zip`, `Apulupie-Web-Pets.zip`, the self-contained creator prompt, the Hatch-Pet quick prompt, the evidence checklist, the CycloneDX SBOM, and third-party notices.

Gitee receives the exact bytes downloaded from the verified GitHub draft Release; it is never rebuilt independently. A direct Gitee EXE URL will be documented only after the platform exposes a stable attachment URL. No third-party GitHub proxy is used.

The public installer never bundles Codex CLI. Resolution order is `APULUPIE_CODEX_PATH`, the one-version deprecated `REMIEL_CODEX_PATH`, then `codex` on `PATH`. Missing Codex does not prevent Mock/API use.

## Install and wake a CodexPet

Extract `Apulupie-Codex-Pets.zip` into these directories:

```text
%USERPROFILE%\.codex\pets\exusiai-new-covenant\
%USERPROFILE%\.codex\pets\young-exusiai\
%USERPROFILE%\.codex\pets\apulupie\
```

Each installed folder contains `pet.json` and `spritesheet.webp`. Restart Codex, open **Settings → Pets**, refresh and select the custom pet, then enter `/pet` (or use Wake Pet). Enter `/pet` again to tuck it away. Upload `dist/web-pets/<slug>.webp` through the Web custom-pet UI. Follow the current [official Codex Pets guide](https://learn.chatgpt.com/docs/pets) if the UI changes.

CodexPet is an animation package, not a separate dialogue model, and it does not connect to the standalone app's threads.

## Build from source

Requirements: Windows 11 x64, Node.js 24+, pnpm 11, stable Rust, Visual Studio C++ Build Tools, WebView2, and Python 3 + Pillow for Web-sheet derivation.

```powershell
git clone https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet.git
cd exusiai-new-covenant-desktop-pet
pnpm install --frozen-lockfile
pnpm verify:public
pnpm verify
pnpm build:windows:public
```

Use `pnpm dev` for the native Tauri window and `pnpm dev:renderer` only for browser renderer debugging. A public build must not run the legacy sidecar staging script or include `codex.exe`.

## Codex, API, and Mock

- **Mock:** deterministic and local; all traditional pet functions work without an account or network.
- **Codex App Server:** uses an external Codex CLI and its managed login; only app-owned threads are tracked.
- **OpenAI Responses:** credentials go through a native Windows flow into Credential Manager; the WebView receives presence state only.
- **OpenAI-compatible:** remote endpoints require HTTPS; HTTP is accepted only for loopback. Compatibility probing is explicit and may incur a tiny charge.

Remote failure falls back only to Mock and never silently selects another paid service. Every model response is schema-validated. A model cannot switch forms, approve commands, control windows, or bypass context consent.

## Companion features

Hold for half a second to pet her, tap to chat, or move six pixels to drag. Hover greets you once per visit. Fold the bubble to keep the pet around; use the tray to turn off click-through. Explore Young Exusiai’s pocket-of-wind story with “一起想点子” in Mock mode. Give all three forms a slice using “分苹果派” within three minutes and let a different form take the last piece. The game resets when you quit. Walks require lively mode and an explicit opt-in and never apply to Apple or reduced motion. Codex controls its own hover, drag and playback behavior.

The three forms are Exusiai the New Covenant (work/deep dialogue), Young Exusiai (exploration/learning), and Apulupie (quiet rest). Forms are manually selected and lockable. The frameless window supports drag, topmost, cursor passthrough, tray controls, dialogue, quiet/balanced/lively presence, a fully local user-started 25/5 focus timer, and an app-owned task attention center. Notifications default off. The app requests no microphone permission; Windows IME, including IME-provided dictation, remains usable in the text field.

## Privacy

No telemetry or automatic chat or desktop uploads. Only explicitly sent text and approved context go to the selected provider. Each form keeps a draft and its latest reply in memory. The app stores regular Codex thread/model IDs for resume, not dialogue logs. On request, preview the foreground process and title; unidentified or excluded processes are blocked. Expired previews are cleared. Codex messages carrying window metadata use a separate ephemeral thread. Provider retention policies still apply. UIA text, screenshots, system keystrokes, clipboard history and audio are not collected.

## Copyright and assets

Code is [Apache-2.0](LICENSE). Original redraw contributions that a contributor has the right to license are offered under [CC BY-NC 4.0](ART_ASSETS_LICENSE.md). That grant covers only the contributor's own expressive contribution; it grants no rights in the underlying character, name, marks, setting, or official material and cannot imply endorsement.

Do not submit extracted game/website/client assets, product images, social-media screenshots, or de-watermarked art. Private references, generation intermediates, and legacy atlases remain ignored. Rights holders may use the [copyright takedown process](SECURITY.md#版权下架--copyright-takedown).

## Verification and release

```powershell
pnpm verify:public
pnpm build:codex-pets
pnpm build:web-pets
pnpm verify
pnpm build:windows:public
pnpm verify:release
```

For the idle gate, start the standalone app, switch to Apulupie, leave it idle, then run a ten-minute sample with `APULUPIE_PID`, `APULUPIE_BENCH_SECONDS=600`, and `APULUPIE_BENCH_ENFORCE=1`. The RC remains a draft unless average CPU is below 1% and P95 is below 2%.

Tag automation creates a **draft Release only**. A maintainer publishes manually after visual approval, complete provenance, a zero-finding public preflight, RC install smoke, and Codex/Web pet smoke tests. See the [launch brief](docs/public-release/launch-brief.md), [RC release pack](docs/public-release/release-pack.md), [release checklist](docs/public-release/release-checklist.md), and [changelog](CHANGELOG.md).

## Create another character companion

- [Short Hatch-Pet creator prompt (Chinese)](docs/prompts/create-codex-v2-pet-hatch.zh-CN.md), the recommended skill-first path
- [Portable complete Codex v2 character-pet prompt (Chinese)](docs/prompts/create-codex-v2-pet.zh-CN.md), with GPT Image, generic-Agent, and manual-workflow fallbacks
- [Evidence-based Codex v2 pet acceptance checklist (Chinese)](docs/prompts/codex-v2-pet-acceptance-checklist.zh-CN.md)
- [Detailed full desktop companion prompt (Chinese)](docs/prompts/create-desktop-companion.zh-CN.md)

Replace all character and permission facts. Do not copy this project's character sheets as a generic template.

## Contributing and troubleshooting

Read [CONTRIBUTING.md](CONTRIBUTING.md), the [Code of Conduct](CODE_OF_CONDUCT.md), [asset provenance rules](docs/asset-provenance.md), and [AGENTS.md](AGENTS.md). See the Chinese troubleshooting section above for white-frame, animation reset, bubble crash, Codex, API, and SmartScreen checks; commands and contracts are language-independent.
