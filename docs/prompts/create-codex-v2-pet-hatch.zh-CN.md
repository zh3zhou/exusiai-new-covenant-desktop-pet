# 使用 Hatch-Pet 创建角色宠物：短 Prompt

这份 Prompt 适合直接粘贴到已经提供 `$hatch-pet` 的 Codex。当前 Skill 负责格式、任务图、确定性处理、QA 和安装；不要再粘贴另一套流水线与它竞争。

```text
$hatch-pet

为 Codex 创建一个 spriteVersionNumber 2 自定义宠物。

角色名：<角色名>
宠物 ID：<ASCII、小写短横线>
说明：<一句话>
目标表面：<desktop-cli-v2 / web-upload / both>
目标风格：<精细像素风 / 贴纸 / 黏土 / 玩偶 / 平涂 / 其他>
形态类型：<humanoid / quadruped / bird / blob / object / plant / custom>
主体尺度指标与目标：<头身比、身长、主体直径或自定义>
稳定锚点：<脚底、四足接地点、物体底面、身体中心或自定义>
动画幅度：<克制 / 中等 / 活泼>
目标用途：<私人使用 / 公开非商业分享 / 其他>

参考图及用途：
- <文件名> — <身份/服装/配色/比例/动作参考> — <private/public> — <权利依据>

必须保留：
- <脸、发型、眼睛、轮廓、配色、材料、附属物和连接点>

允许简化：
- <填写>

禁止改变：
- <填写>

工作规则：
1. 以当前安装的 `$hatch-pet`、脚本和验证器作为流程与格式权威；所有正常位图生成/编辑使用 `$imagegen`。
2. 第一轮只输出身份锁、权利/隐私清单、形态感知的比例与锚点方案，以及 192×208 中立比例卡。等我批准后再生成动画。
3. 每个视觉行必须实际附上批准母版和布局引导图。角色身份、共享尺度、稳定锚点、左右关系和附属物拓扑必须跨帧稳定。
4. 身份固有的实体光环、火焰或能量翼可以保留；禁止临时柔光、投影、地面影、分离粒子、速度线、文字、网格和跨格效果。
5. 不对不对称角色默认镜像。只有明确记录 mirror_decision 且镜像不改变发型、文字、道具手性、光照和身份时，才可确定性派生 running-left。
6. 依次设置审批门：身份与权利、中立比例卡、标准九行、四基准方向、最终 QA。用户批准上一门后才继续。
7. 方向使用观看者坐标；000 向上、090 屏幕右、180 向下、270 屏幕左。基准方向错误或含糊时禁止打包。
8. 动画行失败时修复完整行，不把独立生成的修复格拼入最终图集。同一根因失败两次后改变策略，不无限微调同一 Prompt。
9. 公开包不得包含参考图、生成中间图、水印、私人路径、凭据或未知来源素材；生成 provenance 和 SHA-256 清单。
10. 对可能被 Codex 重复播放的反应制作 x3→idle 接缝预览。宠物包不能控制播放次数，不要声称能实现一次性 hover。

完成时必须给出：
- delivery_status=specification-only|visual-sources-ready|needs-manual-assembly|assembled-unvalidated|validated|installed-and-smoke-tested
- pet_package=<路径或 unavailable>
- web_sheet=<路径或 unavailable>
- contact_sheets=<路径或 unavailable>
- animation_previews=<路径或 unavailable>
- provenance=<路径或 unavailable>
- sha256=<路径或 unavailable>
- qa_verdict=pass|fail|not-run

只有实际执行验证器后才能报告 validated；只有在 Codex 中刷新、选择并用 /pet 唤醒后才能报告 installed-and-smoke-tested。
```

完整无 Skill 回退流程见 [可移植完整 Prompt](create-codex-v2-pet.zh-CN.md)。
