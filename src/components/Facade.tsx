"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { windowOrder } from "@/lib/format";

type Props = {
  /** How many windows to draw (one per unit, capped). */
  windows: number;
  /** How many are lit (= submissions; says nothing about who). */
  lit: number;
  /** Seed for the scattered window order. */
  seed: number;
  /** Demo only: the position (in lighting order) of the visitor's window, marked while dark. */
  visitorSlot?: number;
  label: string;
  className?: string;
};

const COLS = 4;
const MAX_WINDOWS = 32;

export default function Facade({ windows, lit, seed, visitorSlot, label, className }: Props) {
  const count = Math.max(4, Math.min(MAX_WINDOWS, windows));
  const rows = Math.ceil(count / COLS);
  const order = useMemo(() => windowOrder(count, seed), [count, seed]);
  const litCount = Math.min(lit, count);
  const litSet = useMemo(() => new Set(order.slice(0, litCount)), [order, litCount]);
  const visitorIdx = visitorSlot != null ? order[Math.min(visitorSlot, count - 1)] : -1;
  const visitorIsLit = litSet.has(visitorIdx);

  // Remember which windows were lit before, so newly lit ones flicker on.
  const prevLit = useRef<Set<number>>(litSet);
  const [justLit, setJustLit] = useState<Set<number>>(new Set());
  useEffect(() => {
    const fresh = new Set([...litSet].filter((i) => !prevLit.current.has(i)));
    prevLit.current = litSet;
    if (fresh.size) setJustLit(fresh);
  }, [litSet]);

  // Geometry
  const W = 300;
  const padX = 34;
  const top = 92;
  const floorH = 58;
  const winW = 38;
  const winH = 40;
  const gap = (W - 2 * padX - COLS * winW) / (COLS - 1);
  const bodyH = rows * floorH + 96; // plus ground floor with door
  const H = top + bodyH + 18;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={label}
      className={className}
      preserveAspectRatio="xMidYMax meet"
    >
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1e1a2c" />
          <stop offset="0.6" stopColor="#3d3454" />
          <stop offset="1" stopColor="#a65a4a" />
        </linearGradient>
        <pattern id="bricks" width="24" height="12" patternUnits="userSpaceOnUse">
          <rect width="24" height="12" fill="#93402c" />
          <path d="M0 0.5H24M0 6.5H24M6 0.5V6.5M18 6.5V12.5" stroke="#763322" strokeWidth="1" />
        </pattern>
        <linearGradient id="glass-lit" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe7b8" />
          <stop offset="1" stopColor="#f0a03c" />
        </linearGradient>
        <filter id="window-glow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="5" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Sky */}
      <rect width={W} height={H} fill="url(#sky)" rx="14" />
      <circle cx="252" cy="36" r="13" fill="#ffe7b8" opacity="0.9" />
      <circle cx="258" cy="32" r="12" fill="#2b253d" opacity="0.85" />
      {[
        [30, 24], [70, 50], [118, 18], [170, 40], [210, 14], [284, 64], [16, 70],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={1.3} fill="#ffe7b8" opacity={0.7} />
      ))}

      {/* Building */}
      <rect x="14" y={top - 14} width={W - 28} height="16" fill="#57261a" />
      <rect x="20" y={top - 26} width={W - 40} height="14" fill="#763322" />
      <rect x="20" y={top} width={W - 40} height={bodyH} fill="url(#bricks)" />
      {/* Floor ledges */}
      {Array.from({ length: rows }, (_, r) => (
        <rect key={r} x="20" y={top + (r + 1) * floorH - 4} width={W - 40} height="3" fill="#763322" opacity="0.8" />
      ))}

      {/* Windows */}
      {Array.from({ length: count }, (_, i) => {
        const r = Math.floor(i / COLS);
        const c = i % COLS;
        const x = padX + c * (winW + gap);
        const y = top + 12 + r * floorH;
        const isLit = litSet.has(i);
        const isVisitor = i === visitorIdx;
        return (
          <g key={i}>
            <rect x={x - 3} y={y - 3} width={winW + 6} height={winH + 8} fill="#57261a" rx="2" />
            <rect
              x={x}
              y={y}
              width={winW}
              height={winH}
              rx="1.5"
              className={`window-glass ${isLit ? "window-lit" : ""} ${isLit && justLit.has(i) ? "window-just-lit" : ""}`}
              fill={isLit ? "url(#glass-lit)" : "#221d30"}
            />
            <path d={`M${x + winW / 2} ${y}V${y + winH}M${x} ${y + winH / 2}H${x + winW}`} stroke={isLit ? "#c97f2c" : "#3d3454"} strokeWidth="2" />
            <rect x={x - 4} y={y + winH + 3} width={winW + 8} height="4" fill="#c4664d" />
            {isVisitor && !visitorIsLit && (
              <>
                <rect x={x - 6} y={y - 6} width={winW + 12} height={winH + 18} rx="4" fill="none" stroke="#ffd38a" strokeWidth="2" strokeDasharray="4 3" />
                <text x={x + winW / 2} y={y + winH / 2 + 4} textAnchor="middle" fontSize="10" fontWeight="700" fill="#ffd38a" fontFamily="system-ui, sans-serif">
                  you
                </text>
              </>
            )}
          </g>
        );
      })}

      {/* Ground floor: door and awning */}
      <g transform={`translate(0 ${top + rows * floorH})`}>
        <rect x="20" y="0" width={W - 40} height="96" fill="#763322" opacity="0.35" />
        <path d={`M${W / 2 - 40} 18 H${W / 2 + 40} L${W / 2 + 48} 34 H${W / 2 - 48} Z`} fill="#3f6b4a" />
        <rect x={W / 2 - 22} y="34" width="44" height="62" fill="#2b253d" rx="2" />
        <rect x={W / 2 - 18} y="40" width="36" height="22" fill="#ffd38a" opacity="0.55" />
        <circle cx={W / 2 + 12} cy="72" r="2" fill="#ffd38a" />
        <text x={W / 2} y="13" textAnchor="middle" fontSize="9" letterSpacing="2" fill="#f3e6d3" fontFamily="system-ui, sans-serif" opacity="0.85">
          RESIDENCE
        </text>
      </g>
      <rect x="0" y={H - 18} width={W} height="18" fill="#15121f" rx="0" />
    </svg>
  );
}
