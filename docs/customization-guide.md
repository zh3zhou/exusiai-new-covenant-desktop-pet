# 阿噗噜派！桌宠定制指南

本指南面向用户和后续 Codex Agent。目标是在不破坏离线桌宠、隐私边界、动画协议和角色一致性的前提下，按个人偏好继续调整视觉、行为与模型连接。

## 开始定制前必须确认

Agent 不应把未回答的问题悄悄变成实现决定。涉及相应模块时，先向用户确认：

1. 三形态的身份锚点，以及哪些服装、翼、披风、叶片或饰品允许简化。
2. 目标头身比、像素精细度、轮廓大小和动作幅度。
3. 主动提醒频率、苹果乐的低打扰程度，以及减少动态效果时是否完全静止。
4. 使用本地 Codex、OpenAI API、兼容端点还是纯 Mock；可接受的模型费用和数据发送范围。
5. 是否允许发送窗口标题、UI Automation 文本或一次性截图。
6. 是否接受仅使用 Windows IME 的输入方式。公开版 v1 不包含麦克风、语音 Provider 或全局语音快捷键；新增语音必须先做独立 ADR、权限与数据流审查。
7. 哪些本地参考图和生成素材有权读取、生成、安装；所有角色素材仍只能位于被忽略的私人目录。
8. 验收时要查看哪些 1×/2× 接触表、逐行动图、方向图、CPU/GPU/内存数据和 Windows 手工烟测。

## 可安全调整的范围

- 角色语气：编辑 `packages/character-prompts/`，保持模型回复 Schema 和形态控制权不变。
- Mock 回复：编辑 `packages/mock-dialogue/`，确保没有 Provider 时仍能完整运行。
- 动画节奏：只在 `packages/animation-runtime/` 的共享播放契约中修改，并同步边界、暂停恢复和首尾循环测试；渲染器不得另写固定帧间隔。
- 模型路由：通过应用内“模型与连接”设置选择全局 Provider、默认模型和三形态覆盖。不要把密钥写进 JSON、环境示例、日志或渲染器状态。
- 公开素材：生成和 QA 中间产物位于 `work/pet-runs/`；只有原创重绘、用户批准且 provenance 完整的最终包才能进入 `assets/public/pets/`。私人参考继续位于忽略目录。

## Provider 使用规则

- `codex-app-server` 使用本机 Codex 登录和运行时 `model/list`，不硬编码“最新模型”。
- `openai-responses` 使用 OpenAI Responses API；API Key 由 Windows 原生凭据对话框写入 Credential Manager。
- `openai-compatible` 允许 Responses 或 Chat Completions。远程端点必须为 HTTPS，只有 `localhost`、`127.0.0.1` 和 `::1` 可使用 HTTP。
- `auto` 只在用户点击“兼容性测试”后探测，测试可能产生极少量费用；正常对话不会双发请求。
- Provider、认证、网络或 Schema 失败时只回退本地 Mock，不静默改用另一个远程服务。
- Provider 或模型改变后，受影响形态使用新会话；不要把旧线程映射强行复用到新模型。

## 动画资产验收

每套 Codex v2 包必须为 `1536×2288`、`8×11`、单格 `192×208`，包含九个标准动作行和十六个顺时针注视方向。硬性检查：

- 非跳跃站立帧脚底基线偏差不超过 2 px；总高度偏差不超过中立帧 3%。
- 站立动作头身比偏离中立母版不超过 5%，大幅动作不超过 8%。
- 光环、翼根、披风、果梗和叶片不能跨帧断开或跳位。
- 动作首尾不能出现尺度、位置、亮度或轮廓突变。
- 失败的格子必须重制完整动画行，不能把单独修补格拼进最终图集。
- 本地应用、`assets/public/pets/` 和待安装 Codex 包必须由同一规范资产构建并记录对应哈希。

### 避免“跑起来忽然变大” / Compare moving heads to idle

不要拿以光环为上界的整格高度，或红发连通区域的外框，当作头高。合成后打开**最终 WebP**，用 192 × 208 的原始帧对照 `idle/00`，先看正常速度，再逐帧量两侧跑动：

1. 记录发冠主体的顶部（排除光环、呆毛和侧马尾）、下巴末端、支撑靴底。使用相同的像素边缘定义，估读误差约 1 px。把每帧的 `[发冠至下巴的高度, 发冠至鞋底的投影高度]` 写入 `animationConsistency.headToSole`：`idle` 是一个数对，`runningRight` 和 `runningLeft` 各八对。
2. `pnpm verify:public` 对带 `gaze-v1` 标记的人形检查每一帧的头高占比，既比常驻，也比上一帧（含末帧接首帧）。偏差超过 8% 就阻止打包。静态姿态另按 5% 人工复核；屈膝、侧脸遮挡时还要对照脸宽与肩宽，不要逐格自动放大或压腿。
3. 另用 `python scripts/measure-directional-proportions.py --atlas <最终图集> --json-out work/hair-check.json` 复查不含光环的红发代理值。它只能筛查异常，不能替代下巴标记。执行 `python scripts/measure-directional-proportions.test.py` 可测试发色边界。工具需要 Pillow。
4. 留意去背景后的碎片光翼、叶片、手指等小块。对比**合成前后**同一部位，检查 157.5° → 180° 和 337.5° → 0° 的接缝。不要统一删除小连通块，也不允许以单帧贴补掩盖错误。

On the final WebP, record each pose as [crown-to-chin height, crown-to-sole height] in native pixels. Ignore the halo, wisps and ponytail. Verify all eight poses per direction against the standing master **and** the previous frame, including the loop seam. A hair mask alone cannot identify the chin. Check detached wing fragments before and after final compositing.

### Codex 客户端播放边界

Codex 自定义宠物包只有 `pet.json` 和 `spritesheet.webp`；它不能携带本项目的
`AnimationClock`、逐帧时长、循环次数或鼠标事件处理。`packages/animation-runtime/`
中的共享播放契约只控制独立桌面版。

在 Codex Windows 客户端 `26.715.7063.0` 中实测，鼠标进入宠物会触发
`jumping`，所有非 `idle` 动作行都会由客户端连续播放三遍，再回到待机。这是
版本相关的客户端行为，不属于 v2 包格式承诺，后续版本可能变化。因此每次更新
CodexPet 资产还必须：

- 记录测试所用 Codex 客户端版本，不把“三遍”写成永久格式假设；
- 预览 `jumping × 3 → idle`，检查每轮末帧到首帧以及最后回到待机的接缝；
- 对其他八个非待机动作生成三连播预览，排查基线、中心、尺度和附属物跳位；
- 若客户端循环无法配置，通过整行动作设计适配，不能向 `pet.json` 添加无效的
  timing 或 loop 字段；
- 在 192×208 单格中，接近 198 px 高的完整人形没有足够空间同时保留明显腾空
  位移和恒定尺度。此时应把 `jumping` 设计为同基线的轻快悬浮反应，禁止通过
  深蹲后逐帧放大、缩短腿部或改变头身比伪造跳跃；
- Codex 客户端行为变化时先重新探测，再决定是否保留这类视觉适配。

### 独立桌面版悬浮反应

独立桌面版不复用 Codex 客户端的固定三联播。鼠标从宠物边界外首次进入时，
状态机进入 `presence.hovering`，播放一次 `jumping` 后回到 `settled`：

- `jumping` 使用共享动画契约的逐帧时长，但以 `loop=false` 播放；
- 鼠标持续停留或在宠物内部子元素间移动不得重新触发；
- 动画完成后，必须先移出再移入才允许触发下一次；
- 位移达到拖拽阈值时立即取消悬浮反应，由拖拽方向接管动作；
- 点击可以把悬浮反应替换为原有点击反应；
- Pixi 与静态回退必须使用同一帧序列、循环标志和播放键；
- 悬浮、点击与一次性完成庆祝都必须在末帧停住，等待状态机结束，不能在边界处回绕闪出第 0 帧；
- 非预期的调度暂停超过 500ms 时丢弃这段时间差并保持当前帧；只有隐藏、锁屏、睡眠或 WebGL 上下文恢复才显式回到安全帧；
- 减少动态效果开启时保留状态语义，但固定在安全帧，不播放动作。

不要通过裁掉图集帧、改写 CodexPet 包或在 React 组件内设置独立的固定计时器
实现该行为。时长、末帧停留和一次性结束语义都属于
`packages/animation-runtime/` 的共享播放契约。

## 可复制的 Agent 任务 Prompt

```text
你正在维护“阿噗噜派！ / Exusiai the New Covenant Desktop Pet”，一个 Windows 11 开源、非官方同人桌宠。

先阅读根 AGENTS.md、agent.project.yaml、README.md、docs/customization-guide.md 和当前 PROGRESS.md。检查 Git 状态，不覆盖用户已有修改。

本次目标：<写明想改变的视觉、行为或 Provider 需求>。

执行前先输出：
1. 已确认事实、仍需确认的问题和你准备采用的显式假设；
2. 私人素材、隐私、费用和版权边界；
3. 将影响的模块与明确不改的模块；
4. 先失败后通过的测试或可执行验收命令。

长期约束：
- 传统桌宠和本地 Mock 必须在没有 Codex、网络、账户和 API Key 时完整运行。
- 形态只能由应用状态机控制；模型输出无权切换形态。
- 所有远程回复在 Rust 边界经过同一 JSON Schema 校验，失败只回退 Mock。
- API Key 只存 Windows Credential Manager，渲染器只能看到 present/missing。
- 桌面上下文默认不发送；UIA 和截图必须预览、按次同意并及时删除。
- 动画时间轴、暂停恢复和静态回退必须共用 animation-runtime 契约。
- 参考图和生成中间文件只允许出现在 gitignored 目录；公开资产必须是原创重绘并附 provenance，不搜索、提取或提交官方素材。
- 图像生成、外部 API 测试或任何可能计费的操作，执行前必须明确显示影响并取得用户授权。
- 完成声明必须列出实际运行的命令、退出状态、视觉 QA 产物和仍需用户手工验证的项目。

按最小范围实现，运行聚焦测试，再运行 pnpm.cmd verify。涉及安装包时再运行 pnpm.cmd bench:idle 和 pnpm.cmd build:windows:public。
```

## 默认验证

```powershell
pnpm.cmd typecheck
pnpm.cmd test
pnpm.cmd verify
pnpm.cmd bench:idle
pnpm.cmd build:windows:public
```

可能产生真实模型费用的探测不属于默认验证；必须由用户显式触发并单独记录。
