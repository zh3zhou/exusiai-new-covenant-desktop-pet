# 公开版验证 / Public Verification

本文只记录公开仓库的可复现验收入口。历史私人安装包、机器路径、凭据、sidecar 哈希和私人素材证据不属于公开项目真相来源。

## 2026-08-04 RC6 GitHub 公开下载验证

- `main` 的 RC6 实现提交为 `73564bd7dbdc2c1fd626d0a0d6bed7b63e48ef5c`，公开下载 README 提交为 `44987358209ac0cb9a2d6f906aa40275b9bd440f`；标签 `v1.0.0-rc.6` 指向 RC6 实现提交。
- GitHub CI `30885120722`、Draft Release `30885239907` 和 README 收尾 CI `30896221032` 全部成功。
- 发布前从 GitHub 草稿下载九个附件，并逐项通过附件内 `SHA256SUMS.txt`。随后经用户明确授权将其发布为公开 prerelease。
- 不携带登录凭据的 `curl` 从固定公开 URL 下载 `Apulupie-Windows-x64-Setup.exe` 成功；文件为 `10,195,727` 字节，SHA-256 为 `ec2b9b6ed21af61cab8a1fc5b3bf3392c8c5672b83d334d6bf46f9f0b6f9ff73`，与 GitHub Actions 远端清单完全一致。
- 公开页面：`https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/releases/tag/v1.0.0-rc.6`。Gitee 镜像与双站哈希仍待登录后完成。

## 2026-08-04 RC6 左跑整行修复

- 新约能天使 `running-left` 已由通过视觉验收的 `running-right` 完整 8 帧逐格镜像，并只对该行执行一次 alpha 保持的边缘去色；其余 10 行未替换。
- 新规范图集 SHA-256 为 `70d1ed4f0a011b0a841867eebf7e68ca78ad6e7a4810a3655c132009f44f5d63`，公开源、桌面静态资源、Codex 构建包和本机安装目录必须一致。
- Hatch Pet `validate_atlas.py --require-v2` 通过且无警告；左右跑的 8 帧 body/head proxy 完全一致。比例门禁新增左右中位数差异上限，并在自测中注入旧 RC5 左跑值验证其必然失败。
- 已知限制：该应急修复会镜像侧马尾和碎片光翼的左右手性；待图像工具恢复后，只有重新生成并完整验收独立左跑整行才能移除此限制。
- `pnpm.cmd verify` 退出 `0`：12 个脚本测试、89 个 TypeScript 测试、49 个 Rust 测试及隐私、Codex 协议、公开素材和生产构建通过。
- `pnpm.cmd build:windows:public` 退出 `0`，安装包 SHA-256 为 `b8040c739abf9e65832d632ce89c68f1087f38b6167a04f710b72bd34db1987c`；Codex ZIP 为 `00d1a55b446318d6ecd9487f179ed054fe2c5bf488d4c0050f181ad14ca920eb`；Web ZIP 为 `b86462050512361c30cdd136485e9b8d88b1d77a4706ca7ffea37681db135bbc`。
- RC6 静默安装退出 `0`。`verify:installed-release`、`verify:window-shell`、`verify:native-readiness` 均通过；重新启动后的宿主进程响应正常。窗口脚本必须在没有既有实例时运行，否则单实例插件会让测试子进程按设计退出。
- 发布文档中的候选版本已从陈旧的 RC4 统一为 `v1.0.0-rc.6`。`pnpm.cmd verify:public` 与 `pnpm.cmd verify:release` 再次退出 `0`；Launch Preparer 发布面审计只提示根 npm 包有意设置了 `private: true`，没有发现新的发布阻塞。
- `pnpm.cmd audit --prod --audit-level high` 在允许访问 npm 安全公告后退出 `0`，结果为 `No known vulnerabilities found`。首次受限环境运行因网络 `EACCES` 失败，不计作产品失败。
- 正常文件权限下重新运行完整 `pnpm.cmd verify` 退出 `0`。此前一次受限环境运行仅因 esbuild 无权读取 `apps/desktop/vite.config.ts` 而停止；同一门禁在正常权限下通过 12 个脚本测试、89 个 TypeScript 测试、49 个 Rust 测试及生产构建。
- RC6 安装版自动切换到苹果乐并关闭对话后完成 600 秒真实空闲采样：平均 CPU `0.000%`、P95 `0.000%`、平均工作集 `78.0 MiB`、峰值 `78.2 MiB`，性能目标通过。
- Windows Defender 对最终安装包执行单文件自定义扫描，扫描前后系统威胁记录数均为 `166`，新增威胁 `0`。Authenticode 状态为预期的 `NotSigned`；安装包 SHA-256 仍为 `b8040c739abf9e65832d632ce89c68f1087f38b6167a04f710b72bd34db1987c`。

## 2026-07-29 RC5 自动与本机验证

- 新约能天使公开源、桌面静态资产、Codex 构建包和本机 `remiel-new-covenant-angel` 安装图集 SHA-256 均为 `48e8d92437521509ba127a0bf4ab3807ade6ea7732222ebf009683df39b218b8`。
- `pnpm.cmd verify` 退出 `0`：12 个脚本测试、89 个 TypeScript/渲染器测试、49 个 Rust 测试、隐私/资产/Codex 协议/公开 provenance 门禁与生产 Vite 构建通过。
- 设置 `APULUPIE_PYTHON` 为带 Pillow 的 Codex Python 后，`pnpm.cmd build:web-pets` 退出 `0`。`pnpm.cmd build:windows:public` 退出 `0` 并通过 release gate。
- RC5 安装包静默安装退出 `0`；`pnpm.cmd verify:installed-release` 确认安装、Tauri 与构建版本均为 `1.0.0-rc.5`，规范化主机 SHA-256 为 `e3c4c641cf2da3da2fd33e98f860d05813a90ee6ebd5e0c9947d8a45b07336b0`，Codex sidecar 数量为 `0`。
- `pnpm.cmd verify:native-readiness` 与 `pnpm.cmd verify:window-shell` 通过：`260×300` 逻辑窗口、200% DPI 下 `520×600` 物理窗口、未最小化/未 cloaking、透明无框配置、关闭到托盘、单实例且启动不拉起 Codex。
- 可捕获的 20 次对话展开/收起压力测试退出 `0`，进程保持响应且新增 Hang/Crash 事件为 `0`。另一个 200 次长批次自然完成，期间进程持续响应且 Windows 事件为 `0`；外层工具在 10 分钟时超时，因此不把该长批次记作已捕获退出码的门禁。
- RC5 暂存哈希：安装包 `5352b3dd33d4d0749155e1643d0addfc23c72364f3c7b20ab5a08b3184db8d0b`；Codex ZIP `a0ac52dfae926c9e9f4324d751953c93e20411d63320e651d6f7079af2d6f613`；Web ZIP `e96aed10f5d815cd3b89423c36c654e7db8ab6382f7b5ebee7e7c7b695788d47`。
- 仍需人工确认：当前 Codex 进程重新选择/重启后的新纹理、透明像素观感、Codex 四状态/16 方向、Web 上传，以及 GitHub/Gitee 双端下载哈希。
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
| `Apulupie-Windows-x64-Setup.exe` | 10,361,773 | `806825650178594bbf1dde2738499105a8b228268d54a869da31a9e3e3e10445` |
| `Apulupie-Codex-Pets.zip` | 6,267,692 | `998e9d3e6b82d3d2cc8e914b768fab7248ca14b56b05146d034774d38fd966a2` |
| `Apulupie-Web-Pets.zip` | 4,941,145 | `fd043e497ee3377b15222e24a236b33c83c8fb66768d34ac6dbca08a5f69d32e` |
| `CREATE-YOUR-OWN-CODEX-PET.zh-CN.md` | 10,606 | `0dfa8ddb92038d4ddd8ecbeb41d74a7f024ce8bf8c53a3ee3509dcb0980f9e27` |

当前 RC.4 图集 SHA-256：新约能天使 `ea2dfe74e69a9836f04fc4fa22643c1a8ee282588c739781421a75789e8588de`；幼年能天使 `67f791df431e210e7d6bd54f822c6b1778424a2f0a611d1d54ba7cc059770c48`；阿噗噜派 `ede50eb2fa0a4b404cb9537bd94aa05475a8df6abe05e5dd070b1f1a27c00002`。成年与幼年左右移动行已从获批待机比例母版整行重画，不再复用 RC.3 的侧面内部解剖结构；比例门禁同时检查占格高度、可见面积、头部尺寸代理及身体/头部比。用户已确认 RC.4 比例与重画结果。公开源、Codex 构建目录及本机三个稳定 `remiel-*` 安装目录的图集哈希一致；当前 Codex 进程仍可能缓存旧纹理，最终客户端烟测须在重新选择宠物或重启 Codex 后执行。

已完成的 Windows RC 证据：

- `v1.0.0-rc.2` 安装包静默安装退出 `0`；`pnpm.cmd verify:installed-release` 确认安装、Tauri 与构建版本均为 `1.0.0-rc.2`，安装/构建主机规范化 SHA-256 均为 `c73d14a2cf5cbaa759a7e271bc3d81547e53d7f61e1462f33bf2d634fd74d96b`，Codex sidecar 数量为 `0`。
- `v1.0.0-rc.3` 安装包静默安装退出 `0`；`pnpm.cmd verify:installed-release` 确认安装、Tauri 与构建版本均为 `1.0.0-rc.3`，安装/构建主机规范化 SHA-256 均为 `5f2e1e91b1a814ca0320ec5521996e345cc6b3fa429974d015245cf06b6a4386`，Codex sidecar 数量为 `0`。
- `v1.0.0-rc.4` 安装包静默安装退出 `0`；`pnpm.cmd verify:installed-release` 确认安装、Tauri 与构建版本均为 `1.0.0-rc.4`，安装/构建主机规范化 SHA-256 均为 `d15ad7b36efdc24d1ee1f3e7af63839f9a2879dae4d8c9769abf5cc505e5a3db`，Codex sidecar 数量为 `0`。
- `pnpm.cmd verify:window-shell` 确认逻辑窗口 `260×300`、无启动抢焦点、单实例、关闭到托盘且不在启动时拉起 Codex；`pnpm.cmd verify:native-readiness` 确认 200% DPI 下物理窗口 `520×600`、未最小化、未被 DWM cloaking、只存在一个可显示顶层窗口且 WebView2 已就绪。透明像素仍需真人目视确认。
- Defender 安装包扫描前后威胁数均为 `0`。
- `rc.3` 的 `pnpm.cmd verify:dialogue-stress` 连续开关气泡 `200` 次，进程响应且新增 Hang/Crash 事件为 `0`。
- `rc.3` 安装版切换到苹果乐、收起对话后执行 600 秒真实采样：平均 CPU `0.000%`、P95 `0.000%`、平均工作集 `36.5 MiB`、峰值 `36.7 MiB`，性能目标通过。
- 当前机器发现并修复同步 Tauri setup 阶段的 WebView2 启动竞态；透明无框窗口改为不依赖 renderer IPC 才可见，持久化布局延迟到 renderer ready 后一次性应用。
- GitHub `CI #1` 发现两个启动契约测试在 Windows CRLF 检出下无法提取 Rust 函数。测试改为先规范化换行；本机完整 `pnpm.cmd verify` 随后退出 `0`，覆盖 12 个脚本测试、89 个 TypeScript 测试、49 个 Rust 测试和生产构建。修订版使用不改写旧标签的 `v1.0.0-rc.2`。
- `v1.0.0-rc.3` 修复两套人形侧跑比例、成年光翼跨帧拓扑及本地版默认显示面积；`pnpm.cmd verify` 与 `pnpm.cmd build:windows:public` 均退出 `0`，发布暂存版本为 `1.0.0-rc.3`。
- `v1.0.0-rc.4` 从获批待机比例母版重新绘制成年与幼年左右移动完整动画行，补充头部尺寸和身体/头部比自动门禁；`pnpm.cmd verify` 与 `pnpm.cmd build:windows:public` 均退出 `0`。`pnpm.cmd verify:native-readiness` 确认 200% DPI 下逻辑窗口 `260×300`、物理窗口 `520×600`、未最小化或 cloaking、单一可显示顶层窗口且 WebView2 就绪。
- `rc.4` 安装版切换到苹果乐、收起对话后执行 600 秒真实采样：平均 CPU `0.000%`、P95 `0.000%`、平均工作集 `78.1 MiB`、峰值 `78.2 MiB`，性能目标通过。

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

只有以下条件全部满足，才可以把草稿 Release 从 `v1.0.0-rc.6` 推进到正式版本：

- 三形态视觉由用户明确批准；
- provenance 和作者/许可声明完整；
- `pnpm.cmd verify:public` 零问题；
- 自动门禁全部退出 0；
- 未签名安装包的 SmartScreen 提示、SHA256、SBOM 和第三方声明齐全；
- Windows RC 人工烟测通过。
- GitHub 与 Gitee 下载的同名 EXE 字节一致，SHA-256 完全相同。

任何一项未完成都只能标记为“待验证”，不得声称已发布或完成。
