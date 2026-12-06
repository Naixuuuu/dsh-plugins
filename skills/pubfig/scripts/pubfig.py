"""Publication figure kit for the cellseg paper.

Style is aligned with make_paper_figures.py: same 192 mm text width, same
Arial/Helvetica stack, same four colours, so matplotlib data figures and the
hand-written SVG schematics sit in one paper without visible drift.

Usage
-----
    from pubfig import setup, panel_label, bar_with_seeds, seg_overlay, save

    fig, axes = setup(width_mm=W_DOUBLE, height_mm=55, ncols=2)
    bar_with_seeds(axes[0], ["U-Net", "B0FT", "A2FT"], [0.5366, 0.5547, 0.5621],
                   [0.004, 0.005, 0.004], ylabel="corrected PQ")
    save(fig, "paper_figures", "figure_4_ablation")

Every helper returns the artist it drew, so callers can keep tweaking.
"""

from __future__ import annotations

from pathlib import Path

import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
from matplotlib.patches import Patch  # noqa: E402

__all__ = [
    "INK", "BLUE", "GREEN", "GRAY", "RED", "PALETTE",
    "MM", "W_SINGLE", "W_ONEHALF", "W_DOUBLE",
    "setup", "panel_label", "bar_with_seeds", "significance", "seg_overlay",
    "label_colors", "save",
]

# ── shared style (mirrors make_paper_figures.py) ─────────────────────────────
INK = "#202830"
BLUE = "#28649A"
GREEN = "#26734D"
GRAY = "#626970"
RED = "#AD4141"
PALETTE = [BLUE, GREEN, GRAY, RED, "#8C6D31", "#6A4C93"]

MM = 1 / 25.4
W_SINGLE = 85   # one-column figure
W_ONEHALF = 114  # 1.5-column
W_DOUBLE = 192  # full text width, what the existing SVGs use

_RC = {
    "font.family": "sans-serif",
    "font.sans-serif": ["Arial", "Helvetica", "DejaVu Sans"],
    "font.size": 7,
    "axes.titlesize": 8,
    "axes.labelsize": 7,
    "xtick.labelsize": 6.5,
    "ytick.labelsize": 6.5,
    "legend.fontsize": 6.5,
    "axes.linewidth": 0.6,
    "axes.edgecolor": INK,
    "axes.labelcolor": INK,
    "text.color": INK,
    "xtick.color": INK,
    "ytick.color": INK,
    "xtick.major.width": 0.6,
    "ytick.major.width": 0.6,
    "xtick.major.size": 2.5,
    "ytick.major.size": 2.5,
    "lines.linewidth": 0.9,
    "legend.frameon": False,
    "figure.dpi": 150,
    "savefig.dpi": 600,
    # keep text as text in every vector format: journals require it and it
    # lets text_inventory tooling read the labels back out of the file
    "pdf.fonttype": 42,
    "ps.fonttype": 42,
    "svg.fonttype": "none",
}


def setup(width_mm: float = W_DOUBLE, height_mm: float = 55,
          nrows: int = 1, ncols: int = 1, **subplots_kw):
    """Create a figure whose printed size is exactly `width_mm` x `height_mm`."""
    plt.rcParams.update(_RC)
    fig, axes = plt.subplots(
        nrows, ncols,
        figsize=(width_mm * MM, height_mm * MM),
        gridspec_kw={"wspace": 0.35, "hspace": 0.45, **subplots_kw.pop("gridspec_kw", {})},
        **subplots_kw,
    )
    return fig, axes


def panel_label(ax, letter: str, x: float = -0.10, y: float = 1.08, size: float = 8):
    """Bold (a)/(b)/(c) marker in axes coordinates."""
    return ax.text(x, y, f"({letter})", transform=ax.transAxes,
                   fontsize=size, fontweight="bold", va="bottom", ha="left")


def significance(ax, x1: float, x2: float, y: float, text: str = "*",
                 height: float = 0.004, color: str = INK, lw: float = 0.6):
    """Bracket + label between two x positions, for comparisons."""
    ax.plot([x1, x1, x2, x2], [y, y + height, y + height, y],
            lw=lw, color=color, clip_on=False)
    return ax.text((x1 + x2) / 2, y + height, text, ha="center", va="bottom",
                   fontsize=6.5, color=color)


def bar_with_seeds(ax, labels, values, errors=None, colors=None, ylabel="",
                   fmt: str = "{:.4f}", annotate: bool = True,
                   baseline: float | None = None, width: float = 0.62):
    """Mean-over-seeds bar chart with error bars and value labels.

    `baseline` draws a dashed reference line (e.g. the U-Net floor) and keeps
    the y axis tight around the data instead of starting at zero, which is what
    reviewers ask for when the deltas are in the third decimal.
    """
    values = np.asarray(values, dtype=float)
    errors = None if errors is None else np.asarray(errors, dtype=float)
    colors = colors or (PALETTE * (len(values) // len(PALETTE) + 1))[: len(values)]
    x = np.arange(len(values))

    bars = ax.bar(x, values, width=width, color=colors, edgecolor="white",
                  linewidth=0.5, yerr=errors, capsize=2,
                  error_kw={"elinewidth": 0.6, "ecolor": INK})

    if annotate:
        for xi, (v, e) in enumerate(zip(values, errors if errors is not None else [0] * len(values))):
            ax.text(xi, v + (e or 0), fmt.format(v), ha="center", va="bottom",
                    fontsize=6.2)

    ax.set_xticks(x)
    ax.set_xticklabels(labels)
    if ylabel:
        ax.set_ylabel(ylabel)

    lo = values.min() - (errors.max() if errors is not None else 0)
    hi = values.max() + (errors.max() if errors is not None else 0)
    pad = max((hi - lo) * 0.35, 0.002)
    ax.set_ylim(lo - pad, hi + pad * 1.6)

    if baseline is not None:
        ax.axhline(baseline, ls=(0, (4, 3)), lw=0.6, color=GRAY, zorder=0)
        # keep the label inside the axes: outside it would either clip or land
        # on the y tick labels
        ax.set_xlim(-0.6, len(values) - 0.05)
        ax.annotate("floor", xy=(len(values) - 0.45, baseline), xytext=(2, 2),
                    textcoords="offset points", ha="left", va="bottom",
                    fontsize=6, color=GRAY)

    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    return bars


def label_colors(label_img: np.ndarray, seed: int = 0,
                 reference: np.ndarray | None = None) -> np.ndarray:
    """Deterministic instance colouring: every label gets a stable RGB value.

    Pass `reference` (e.g. the ground-truth label map) so a prediction is
    coloured by the same lookup table: a merged instance then keeps its
    partner's colour, which is exactly the visual cue a reviewer needs.
    """
    source = label_img if reference is None else reference
    labels = np.unique(source)
    labels = labels[labels > 0]
    rng = np.random.default_rng(seed)
    cmap = plt.get_cmap("tab20")
    lut = {0: (1.0, 1.0, 1.0)}
    for i, lab in enumerate(labels):
        lut[int(lab)] = cmap(rng.integers(0, 20))[:3]
    out = np.zeros(label_img.shape + (3,), dtype=float)
    for lab in np.unique(label_img):
        out[label_img == lab] = lut.get(int(lab), (0.5, 0.5, 0.5))
    return out


def seg_overlay(ax, image, gt_mask, pred_mask, title="", show_legend=False,
                legend_loc: str = "lower left"):
    """Qualitative panel: grayscale image with TP/FN/FP painted on top.

    Green  = true positive (predicted and annotated)
    Red    = false negative (annotated, missed)   -> the undersegmentation story
    Blue   = false positive (predicted, not annotated)
    This is the panel reviewers look at first, so it gets fixed colours.
    """
    img = np.asarray(image, dtype=float)
    if img.ndim == 3:
        img = img.mean(axis=2)
    img = (img - img.min()) / max(float(np.ptp(img)), 1e-9)
    ax.imshow(img, cmap="gray", vmin=0, vmax=1)

    gt = np.asarray(gt_mask, dtype=bool)
    pred = np.asarray(pred_mask, dtype=bool)
    overlay = np.zeros(img.shape + (4,), dtype=float)
    overlay[gt & pred] = matplotlib.colors.to_rgba(GREEN, 0.45)
    overlay[gt & ~pred] = matplotlib.colors.to_rgba(RED, 0.55)
    overlay[~gt & pred] = matplotlib.colors.to_rgba(BLUE, 0.55)
    ax.imshow(overlay)
    ax.set_xticks([])
    ax.set_yticks([])
    for spine in ax.spines.values():
        spine.set_visible(False)
    if title:
        ax.set_title(title, fontsize=7, pad=3)
    if show_legend:
        ax.legend(handles=[
            Patch(color=GREEN, alpha=0.45, label="TP"),
            Patch(color=RED, alpha=0.55, label="FN (missed)"),
            Patch(color=BLUE, alpha=0.55, label="FP (spurious)"),
        ], loc=legend_loc, fontsize=5.5, handlelength=1.0,
            borderaxespad=0.2, frameon=True, framealpha=0.85, edgecolor="none")
    return ax


def save(fig, outdir="paper_figures", name="figure", formats=("pdf", "png", "svg"),
         bbox_inches: str = "tight", **kwargs):
    """Write the figure in every requested format and return the paths.

    PNG lands at 600 dpi for review; PDF/SVG stay vector for submission.
    """
    out = Path(outdir)
    out.mkdir(parents=True, exist_ok=True)
    paths = []
    for fmt in formats:
        p = out / f"{name}.{fmt}"
        fig.savefig(p, format=fmt, bbox_inches=bbox_inches, pad_inches=0.02, **kwargs)
        paths.append(p)
    plt.close(fig)
    return paths
