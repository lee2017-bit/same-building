import { axisRange, besideLabel, centeredLabel, textWidth, tickStep, ticks as tickValues } from "@/lib/chartScale";
import { GUIDELINE_YEAR, increaseBandLabel, middleHalfLabel } from "@/lib/format";

type Props = {
  q1: number;
  median: number;
  q3: number;
  guideline: number;
  /** The visitor's own band, shown only to them (demo, or right after their own submit). */
  yours?: number | null;
};

const W = 260;
const H = 118;
const PAD_L = 12;
const PAD_R = 12;
/** Text never goes closer than this to the svg's edge. */
const EDGE = 2;
const INK = "#5b4a40";

/**
 * Increase quartile bands as a band chart: the middle half of the building (q1..q3 bands)
 * as a wide bar, the median band inside it, and the Ontario guideline as a line.
 * There is deliberately no minimum or maximum anywhere.
 *
 * The axis is fixed (0–10%, up to the building's q3 band, never past 15%) so one unusual
 * number can't stretch it; anything beyond it is drawn at the edge with an arrow.
 * Every label is placed so it stays inside the svg.
 */
export default function BandChart({ q1, median, q3, guideline, yours }: Props) {
  const { lo, hi } = axisRange(q3, guideline);
  const plotW = W - PAD_L - PAD_R;
  const clamp = (v: number) => Math.min(hi, Math.max(lo, v));
  const x = (v: number) => PAD_L + ((clamp(v) - lo) / (hi - lo)) * plotW;

  const step = tickStep(lo, hi, plotW, textWidth(`${hi}%`, 10));
  const ticks = tickValues(lo, hi, step);

  // middle half (q1..q3 bands) and the median band, clipped to the axis
  const halfX = x(q1);
  const halfW = Math.max(0, x(q3 + 1) - halfX);
  const medX = x(median);
  const medW = Math.max(0, x(median + 1) - medX);
  const showMiddleLabel = medW >= textWidth("middle", 9, true) + 4;

  // guideline label beside its line, flipped to the left near the right edge
  const gX = x(guideline);
  const gText = `${GUIDELINE_YEAR} guideline ${guideline}%`;
  const gLabel = besideLabel(gX, 4, textWidth(gText, 10, true), EDGE, W - EDGE);

  // the visitor's band: in place, or at the edge with an arrow when it's off the axis
  let you: { markX: number; text: string; label: ReturnType<typeof besideLabel> } | null = null;
  if (yours != null) {
    if (yours + 1 > hi) {
      const markX = W - PAD_R - 7;
      const text = `you: ${increaseBandLabel(yours)} →`;
      you = { markX, text, label: { x: markX - 10, anchor: "end" } };
    } else if (yours < lo) {
      const markX = PAD_L + 7;
      const text = `← you: ${increaseBandLabel(yours)}`;
      you = { markX, text, label: { x: markX + 10, anchor: "start" } };
    } else {
      const markX = (x(yours) + x(yours + 1)) / 2;
      you = { markX, text: "you", label: besideLabel(markX, 10, textWidth("you", 10, true), EDGE, W - EDGE) };
    }
  }

  const desc =
    `Half of the building's increases are between ${middleHalfLabel(q1, q3)}. ` +
    `The middle increase is in the ${increaseBandLabel(median)} band. ` +
    `Ontario's ${GUIDELINE_YEAR} guideline is ${guideline}%.` +
    (yours != null ? ` Your increase is in the ${increaseBandLabel(yours)} band.` : "");

  return (
    <figure className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={desc} className="h-auto w-full max-w-[26rem]" data-testid="band-chart">
        {/* axis */}
        <line x1={PAD_L} x2={W - PAD_R} y1="78" y2="78" stroke={INK} strokeWidth="1" />
        {ticks.map((t) => {
          const text = `${t}%`;
          const pos = centeredLabel(x(t), textWidth(text, 10), EDGE, W - EDGE);
          return (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1="78" y2="83" stroke={INK} />
              <text x={pos.x} y="96" textAnchor={pos.anchor} fontSize="10" fill={INK}>
                {text}
              </text>
            </g>
          );
        })}
        {/* middle half */}
        {halfW > 0 && <rect x={halfX} y="38" width={halfW} height="30" rx="6" fill="#ffd38a" stroke="#f0a03c" />}
        {/* median band; its in-bar label only when it fits (the legend explains it either way) */}
        {medW > 0 && <rect x={medX} y="34" width={medW} height="38" rx="5" fill="#ad4d36" />}
        {showMiddleLabel && (
          <text x={medX + medW / 2} y="56" textAnchor="middle" fontSize="9" fontWeight="700" fill="#fff8ee">
            middle
          </text>
        )}
        {/* guideline */}
        <line x1={gX} x2={gX} y1="16" y2="80" stroke="#3f6b4a" strokeWidth="2" strokeDasharray="4 3" />
        <text x={gLabel.x} y="14" textAnchor={gLabel.anchor} fontSize="10" fill="#3f6b4a" fontWeight="700">
          {gText}
        </text>
        {/* you */}
        {you && (
          <g data-testid="band-chart-you">
            <path d={`M${you.markX - 7} 112 L${you.markX + 7} 112 L${you.markX} 102 Z`} fill="#2b253d" />
            <text x={you.label.x} y="112" textAnchor={you.label.anchor} fontSize="10" fontWeight="700" fill="#2b253d">
              {you.text}
            </text>
          </g>
        )}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-5 rounded-sm border border-glow-500 bg-glow-300" aria-hidden /> middle half of the building
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-sm bg-brick-500" aria-hidden /> middle increase
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0 w-5 border-t-2 border-dashed border-moss-600" aria-hidden /> Ontario {GUIDELINE_YEAR} guideline
        </span>
      </figcaption>
    </figure>
  );
}
