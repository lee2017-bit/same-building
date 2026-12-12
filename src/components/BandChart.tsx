import { increaseBandLabel, middleHalfLabel } from "@/lib/format";

type Props = {
  q1: number;
  median: number;
  q3: number;
  guideline: number;
  /** The visitor's own band, shown only to them (demo, or right after their own submit). */
  yours?: number | null;
};

/**
 * Increase quartile bands as a band chart: the middle half of the building (q1..q3 bands)
 * as a wide bar, the median band inside it, and the Ontario guideline as a line.
 * There is deliberately no minimum or maximum anywhere.
 */
export default function BandChart({ q1, median, q3, guideline, yours }: Props) {
  const lo = Math.min(0, q1 - 1, yours ?? q1);
  const hi = Math.max(q3 + 2, Math.ceil(guideline) + 2, (yours ?? q3) + 2);
  const W = 260;
  const padL = 12;
  const padR = 12;
  const x = (v: number) => padL + ((v - lo) / (hi - lo)) * (W - padL - padR);
  const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const step = ticks.length > 12 ? 2 : 1;

  const desc =
    `Half of the building's increases are between ${middleHalfLabel(q1, q3)}. ` +
    `The middle increase is in the ${increaseBandLabel(median)} band. ` +
    `Ontario's guideline is ${guideline}%.` +
    (yours != null ? ` Your increase is in the ${increaseBandLabel(yours)} band.` : "");

  return (
    <figure className="w-full">
      <svg viewBox={`0 0 ${W} 118`} role="img" aria-label={desc} className="h-auto w-full max-w-[26rem]">
        {/* axis */}
        <line x1={padL} x2={W - padR} y1="78" y2="78" stroke="#5b4a40" strokeWidth="1" />
        {ticks.map((t, i) =>
          i % step === 0 ? (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1="78" y2="83" stroke="#5b4a40" />
              <text x={x(t)} y="96" textAnchor="middle" fontSize="10" fill="#5b4a40">
                {t}%
              </text>
            </g>
          ) : null,
        )}
        {/* middle half */}
        <rect x={x(q1)} y="38" width={x(q3 + 1) - x(q1)} height="30" rx="6" fill="#ffd38a" stroke="#f0a03c" />
        {/* median band */}
        <rect x={x(median)} y="34" width={x(median + 1) - x(median)} height="38" rx="5" fill="#ad4d36" />
        <text x={(x(median) + x(median + 1)) / 2} y="28" textAnchor="middle" fontSize="10" fontWeight="700" fill="#763322">
          middle
        </text>
        {/* guideline */}
        <line x1={x(guideline)} x2={x(guideline)} y1="16" y2="80" stroke="#3f6b4a" strokeWidth="2" strokeDasharray="4 3" />
        <text x={x(guideline) + 4} y="14" fontSize="10" fill="#3f6b4a" fontWeight="700">
          guideline {guideline}%
        </text>
        {/* you */}
        {yours != null && (
          <g>
            <path
              d={`M${(x(yours) + x(yours + 1)) / 2 - 7} 112 L${(x(yours) + x(yours + 1)) / 2 + 7} 112 L${(x(yours) + x(yours + 1)) / 2} 102 Z`}
              fill="#2b253d"
            />
            <text x={(x(yours) + x(yours + 1)) / 2 + 10} y="112" fontSize="10" fontWeight="700" fill="#2b253d">
              you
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
          <span className="inline-block h-0 w-5 border-t-2 border-dashed border-moss-600" aria-hidden /> Ontario guideline
        </span>
      </figcaption>
    </figure>
  );
}
