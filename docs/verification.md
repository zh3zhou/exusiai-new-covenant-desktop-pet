# 公开版验证 / Public Verification

本文只记录公开仓库的可复现验收入口。历史私人安装包、机器路径、凭据、sidecar 哈希和私人素材证据不属于公开项目真相来源。

## 2026-07-24 本地 RC 自动验证记录

已完成并退出 `0`：

- `pnpm.cmd verify:public`
- `pnpm.cmd build:codex-pets`
- `pnpm.cmd build:web-pets`
- `pnpm.cmd verify`
- `pnpm.cmd audit --prod`
- `pnpm.cmd verify:release`
- Agent-Ready `lint`、`generate`、`verify --dry-run` 与 `check`

`pnpm.cmd build:windows:public` 的 Tauri/NSIS 构建成功；初次发布校验发现生成目录还保留六个历史 0.x 安装包并因此正确退出 `1`。加入构建前陈旧 NSIS 清理后，保留的当前安装包通过独立 `pnpm.cmd verify:release`（退出 `0`）。后续完整公开构建会在 Tauri 构建前自动执行同一清理。

本地暂存附件：

| 文件 | 字节 | SHA-256 |
| --- | ---: | --- |
| `Apulupie-Windows-x64-Setup.exe` | 10,488,024 | `72e1e8f09e08dc57de87ad39ad70b46af398fc9a5c7916c1be7c6a1975fc7951` |
| `Apulupie-Codex-Pets.zip` | 6,391,615 | `71e9c6ca416db853575bedb7a2faad8c810da66b25a3c4a938d56a7e1eccc166` |
| `Apulupie-Web-Pets.zip` | 5,067,376 | `dd2489dd377af2cf8f90d37c2687394d344e58b8b6460f2c132fd17b32626e1b` |
| `CREATE-YOUR-OWN-CODEX-PET.zh-CN.md` | 10,606 | `0dfa8ddb92038d4ddd8ecbeb41d74a7f024ce8bf8c53a3ee3509dcb0980f9e27` |

最终公开图集 SHA-256：新约能天使 `8434109e6b3edeaf44e772a9213cc013490363e0fa256d9c2627e6d0a265c7db`；幼年能天使 `49367d84b19a4ae76a1742aab3b76b301ec5d51355df45af90ec8378cc53ace3`；阿噗噜派 `ede50eb2fa0a4b404cb9537bd94aa05475a8df6abe05e5dd070b1f1a27c00002`。幼年悬浮反应已改为等高原地回应并通过大小一致性门；两套修订方向行均通过结构验证和独立视觉 QA。阿噗噜派连续性报告中的内部透明孔属于两脚之间与光环内部的合法负空间，方向接触表未见裁切。

已完成的 Windows RC 证据：

- `v1.0.0-rc.2` 安装包静默安装退出 `0`；`pnpm.cmd verify:installed-release` 确认安装、Tauri 与构建版本均为 `1.0.0-rc.2`，安装/构建主机规范化 SHA-256 均为 `c73d14a2cf5cbaa759a7e271bc3d81547e53d7f61e1462f33bf2d634fd74d96b`，Codex sidecar 数量为 `0`。
- Defender 安装包扫描前后威胁数均为 `0`。
- `pnpm.cmd verify:dialogue-stress` 连续开关气泡 `200` 次，进程响应且新增 Hang/Crash 事件为 `0`。
- 安装版切换到苹果乐、收起对话后执行 600 秒真实采样：平均 CPU `0.000%`、P95 `0.000%`、平均工作集 `78.6 MiB`、峰值 `78.7 MiB`，性能目标通过。
- 当前机器发现并修复同步 Tauri setup 阶段的 WebView2 启动竞态；透明无框窗口改为不依赖 renderer IPC 才可见，持久化布局延迟到 renderer ready 后一次性应用。
- GitHub `CI #1` 发现两个启动契约测试在 Windows CRLF 检出下无法提取 Rust 函数。测试改为先规范化换行；本机完整 `pnpm.cmd verify` 随后退出 `0`，覆盖 12 个脚本测试、89 个 TypeScript 测试、49 个 Rust 测试和生产构建。修订版使用不改写旧标签的 `v1.0.0-rc.2`。

尚未完成：未签名安装包 SmartScreen 提示的真人观察、透明像素/无双显的最终视觉确认、Codex 四状态与 16 方向实机烟测、Web 上传烟测，以及 GitHub/Gitee 下载后字节一致性检查。它们仍是发布硬门，不由自动测试替代。

## 自动门禁

在仓库根目录运行：

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd verify
pnpm.cmd bench:idle
pnpm.cmd build:windows:public
```

发布前另外检查：

```powershell
pnpm.cmd verify:public
pnpm.cmd build:codex-pets
pnpm.cmd build:web-pets
pnpm.cmd verify:release
```

`pnpm.cmd bench:idle` is intentionally separate because it needs a running standalone process. Use a ten-minute Apulupie idle sample with `APULUPIE_PID`, `APULUPIE_BENCH_SECONDS=600`, and `APULUPIE_BENCH_ENFORCE=1`; record average CPU, P95 CPU, memory, and exit code.

`verify:public` 必须拒绝真实用户绝对路径、凭据、社交媒体水印/截图、私人素材、未声明二进制以及 provenance 不完整的宠物包。`verify:proportions` 必须拒绝未经用户批准的比例审计；成年形态腿长超过 53% 是硬失败。

默认门禁不会发送真实模型请求，也不会产生 API 费用。任何 Provider 兼容性探测或真实 Codex turn 必须由用户主动触发并单独记录。

## Windows 人工烟测

每个 RC 在 Windows 11 上记录日期、系统版本、显示缩放、安装包 SHA256、步骤、预期和实际结果：

1. 冷启动只出现透明无框宠物，无白框、标题栏或旧占位图闪帧。
2. 快速切换三个形态；旧图集不得晚到覆盖，新图集首帧就绪后才原子替换。
3. 左右拖动超过 6 px；方向动画持续播放，释放后恢复正确状态；短点击先反应再打开气泡。
4. 连续开关气泡 200 次，进程保持响应且无新增 Windows Hang/Crash 事件。
5. 测试置顶、鼠标穿透、托盘恢复、多屏负坐标和不同 DPI。
6. 锁屏、睡眠、显示器断开及恢复后不补播积压帧，不出现白框或旧形态。
7. 无 Codex CLI、无网络、无 API Key 时，传统桌宠、专注计时和本地 Mock 对话完整可用。
8. 外部 Codex CLI 仅从 `APULUPIE_CODEX_PATH`、兼容变量 `REMIEL_CODEX_PATH` 或 `PATH` 探测；安装包内不得出现 Codex sidecar。
9. API Key 只由 Windows Credential Manager 保存；渲染器、日志和普通配置只显示 `present` / `missing`。
10. 应用不申请麦克风权限；中文 IME 组合期间按 Enter 不得误发送。

## 动画与 CodexPet 验收

三套资产必须分别验证：

- Desktop/CLI v2：`1536×2288`、8×11、透明 WebP、`spriteVersionNumber: 2`。
- Web 上传版：从同一图集确定性裁出前九行，`1536×1872`，不超过 20 MiB。
- 本地桌面版、CodexPet 构建目录和公开源图集的 SHA256 对应一致。
- 成年与幼年在 192×208 中立比例卡、1×/2×接触表和实际时长 GIF 中通过用户确认。
- 在 Codex 中分别烟测 Running、Needs input、Ready、Blocked 和 16 个 look 方向。

## 发布硬门

只有以下条件全部满足，才可以把草稿 Release 从 `v1.0.0-rc.2` 推进到正式版本：

- 三形态视觉由用户明确批准；
- provenance 和作者/许可声明完整；
- `pnpm.cmd verify:public` 零问题；
- 自动门禁全部退出 0；
- 未签名安装包的 SmartScreen 提示、SHA256、SBOM 和第三方声明齐全；
- Windows RC 人工烟测通过。
- GitHub 与 Gitee 下载的同名 EXE 字节一致，SHA-256 完全相同。

任何一项未完成都只能标记为“待验证”，不得声称已发布或完成。
