# Codex v2 Pet 验收清单

每项填写 `PASS`、`FAIL` 或 `N/A`，并附证据路径。没有证据的项目不能标记 `PASS`。

## 1. 输入、权利与身份

- [ ] 角色名、ID、目标表面、风格、形态类型、尺度指标和稳定锚点已记录。
- [ ] 每份参考都有 SHA-256、用途、private/public 和权利依据。
- [ ] 身份锚点、允许简化、禁止改变和不确定假设已获批准。
- [ ] 私人参考、失败图和生成中间图位于不公开目录。
- [ ] 发布包不包含水印、社媒截图、私人绝对路径、密钥或未知来源素材。

## 2. 中立母版

- [ ] 192×208 比例卡已按 humanoid/quadruped/bird/blob/object/plant/custom 选择合适标记点。
- [ ] 主体尺度、稳定锚点、alpha 边界、附属物边界和动作余量已记录。
- [ ] 没有通过拉长腿、缩小头、纵向压缩、裁切或缩小主体强行塞格。
- [ ] 身份固有的光环、火焰、翼、尾巴和道具连接关系清楚。
- [ ] 用户已明确批准中立母版。

## 3. 标准动画行

- [ ] row 0 idle：6 个有效帧，存在可见微变化，首尾自然闭环。
- [ ] row 1 running-right：8 帧，明确朝屏幕右，步态交替。
- [ ] row 2 running-left：8 帧，明确朝屏幕左；镜像时有 mirror_decision 证据。
- [ ] row 3 waving：4 帧，动作完整，没有动作弧或分离效果。
- [ ] row 4 jumping/hover reaction：5 帧，没有突然缩放或裁切。
- [ ] row 5 failed：8 帧，状态清楚且能回到 idle。
- [ ] row 6 waiting：6 帧，与 idle/review 可区分。
- [ ] row 7 running：6 帧，表达工作而非字面冲刺。
- [ ] row 8 review：6 帧，不凭空增加 UI、纸张、文字或道具。
- [ ] 每行实际附上中立母版和布局引导图。
- [ ] 使用同一色键或一致透明策略；未使用格完全透明。
- [ ] 身份、共享尺度、稳定锚点、左右关系和附属物拓扑跨帧稳定。
- [ ] 所有修复按完整动画行完成，最终图集没有独立生成的拼补格。

## 4. 注视方向

- [ ] 000 无标签时明确向上，不是中立正面。
- [ ] 090 无标签时明确朝屏幕右。
- [ ] 180 无标签时明确向下。
- [ ] 270 无标签时明确朝屏幕左。
- [ ] row 9 顺序为 000、022.5、045、067.5、090、112.5、135、157.5。
- [ ] row 10 顺序为 180、202.5、225、247.5、270、292.5、315、337.5。
- [ ] 相邻方向连续，157.5→180 和 337.5→000 无跳变。
- [ ] 没有旋转、倾斜或扭曲整张角色图伪造方向。
- [ ] 独立方向盲测已执行；基准方向无错误或含糊。

## 5. 确定性文件验证

- [ ] Desktop/CLI v2 图集为透明 PNG/WebP，严格 1536×2288。
- [ ] 图集为 8×11，每格严格 192×208。
- [ ] pet.json 的 spriteVersionNumber 为 2，图集路径为相对路径。
- [ ] 使用格非空；未使用格完全透明；透明像素隐藏 RGB 已归零。
- [ ] validation JSON 报告 `ok: true`。
- [ ] 若提供 Web 版，它从同一图集前九行裁出，为 1536×1872 且不超过 20 MiB。
- [ ] provenance.json、assembly manifest 和 SHA-256 清单齐全。

## 6. 视觉与播放 QA

- [ ] 已查看原尺寸、1× 和 2× 接触表。
- [ ] 已查看每行动画的实际时长预览。
- [ ] 没有主体尺度跳变、稳定锚点漂移、脸/比例变化或附属物断裂。
- [ ] 没有白框、色键面板、投影、柔光、分离粒子、文字、网格、越格或 alpha 泄漏。
- [ ] 已检查 idle 首尾、动作末帧和动作返回 idle 的接缝。
- [ ] 已检查 x3→idle 连播；重复播放时没有中心、基线、尺度或接缝跳变。
- [ ] 至少一次独立最终视觉 QA 已完成并记录证据。

## 7. 安装烟测

- [ ] Desktop：pet.json 与 spritesheet.webp 同目录安装，Settings > Pets 刷新后可选择。
- [ ] Desktop：`/pet` 可以唤醒和收起宠物。
- [ ] Running、Needs input、Ready、Blocked 状态已实机检查。
- [ ] 基准注视方向已在实际显示尺寸检查。
- [ ] Web：若交付 Web 版，Upload pet 成功且显示正常。

## 8. 最终裁决

```text
delivery_status=<specification-only|visual-sources-ready|needs-manual-assembly|assembled-unvalidated|validated|installed-and-smoke-tested>
qa_verdict=<pass|fail|not-run>
pet_package=<path|unavailable>
web_sheet=<path|unavailable>
validation=<path|unavailable>
provenance=<path|unavailable>
sha256=<path|unavailable>
manual_checks=<summary>
remaining_risks=<summary>
```

只有第 1–6 节所有适用硬门均为 `PASS` 时，才能填写 `validated`。只有第 7 节适用项目也通过时，才能填写 `installed-and-smoke-tested`。
