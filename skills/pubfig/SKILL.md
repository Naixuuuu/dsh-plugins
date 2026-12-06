---
name: pubfig
description: 生成细胞分割论文的发表级图表：matplotlib 数据图、PQ 消融图、分割定性对比与误差图。输出矢量 PDF/SVG + 600dpi PNG，版心与配色对齐已有的手写 SVG 架构图。
whenToUse: 需要为 cellseg 论文制作或修改数据图、消融柱状图、分割结果面板、误差图、方法示意图，或检查图表是否达到投稿要求时。
---

# 论文图表规范（cellseg / SCI 投稿）

## 先看现状再动手

这个项目已经有一套手写 SVG 的示意图（`make_paper_figures.py`，输出 192 mm 宽、Arial、四色）。
**新图必须沿用同一套视觉语言**，否则正文里的示意图和数据图会明显不是一个人做的：

| 用途 | 颜色 |
|---|---|
| 标准组件 / 基线 | `#626970` 灰 |
| 前人方法 / prior | `#28649A` 蓝 |
| 本文方法 / ours | `#26734D` 绿 |
| 错误 / 反例 | `#AD4141` 红 |
| 文字与坐标轴 | `#202830` 墨 |

版心：单栏 85 mm、1.5 栏 114 mm、通栏 192 mm。字号下限 6 pt（印刷后小字不低于 5 pt）。

## 用哪个工具

数据图和定性图用 `pubfig.py`（本 skill 的 `scripts/pubfig.py`，复制到项目根目录后 `import pubfig as pf`）：

```python
import pubfig as pf

fig, ax = pf.setup(width_mm=pf.W_SINGLE, height_mm=52)
pf.bar_with_seeds(ax, ["U-Net", "B0FT", "A2FT"], means, sds,
                  ylabel="corrected PQ", baseline=means[0])
pf.significance(ax, 0, 2, y=0.545, "*")
pf.save(fig, "paper_figures", "figure_4_ablation")   # 同时出 pdf/png/svg
```

- `setup()` 按毫米定死版面，不要用 `figsize` 英寸硬编码。
- `bar_with_seeds()` 画种子均值 + 误差棒；传 `baseline` 时纵轴不归零（差值在第三位小数时必须这样，否则差异看不出来），但**必须**画那条虚线标注 floor。
- `seg_overlay()` 出 TP 绿 / FN 红 / FP 蓝 的误差图。FN 红是这套图的核心叙事——本项目主要错误是欠分割（预测 92 个 vs 真值 139 个），误差图要让这条一眼可见。
- `label_colors(pred, reference=gt)` 用真值的查找表给预测上色，被合并的实例会保留伙伴的颜色，比两张独立上色的图信息量大得多。
- `save()` 固定输出 pdf/png/svg：PDF/SVG 进投稿系统，PNG 600 dpi 给自己和合作者看。

## 必须遵守的投稿纪律

1. **矢量优先**。位图只用于显微图像本身；线条、文字、色块一律矢量。`svg.fonttype=none` 已设好，文字在 Illustrator/Inkscape 里可编辑。
2. **误差棒必标 n**。图注或图中写明 seeds 数（本项目 6 seeds；A0FT 只有 4 seeds，必须在图注里说明）。
3. **不做无意义的 3D、阴影、渐变、双 Y 轴**。审稿人反感，印刷也会糊。
4. **显著性只标真做过的检验**。本项目用配对 t 检验（df=5，临界值 2.571），图上标 `*` / `n.s.` 必须与正文数字一致；不要凭肉眼标星。
5. **图的文字可核查**。已有 `paper_figures/text_inventory.json` 的做法很好——新增图沿用，把所有 label 从生成代码里导出，投稿前核对拼写与术语一致（PQ / corrected PQ / merge / split 不能混用）。
6. **色盲友好**。现有四色在 deuteranopia 下绿/红可分辨度一般；误差图里同时用**位置和颜色**冗余编码（FN 为红色块 + 图例文字），不要只靠颜色区分。
7. **图注写"这张图证明什么"**，不是描述图里有什么。审稿人读图 20 秒，图注要能独立成立。

## 交付前自查

- [ ] 打印尺寸量过：`fig.get_size_inches() * 25.4` 等于目标毫米数
- [ ] 最小字号 ≥ 6 pt
- [ ] 所有 panel 有 (a)(b)(c) 且正文按序引用
- [ ] 误差 / 显著性 / n 三者齐全
- [ ] PDF 里文字可选中（不是路径）
- [ ] 与 `make_paper_figures.py` 的 SVG 放在同一 `paper_figures/` 下，风格无冲突
