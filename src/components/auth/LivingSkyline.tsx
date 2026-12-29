"use client";

import { useEffect, useRef, useState } from "react";

export type SkylineMood =
  | "idle"
  | "typing"
  | "password_hidden"
  | "password_visible"
  | "hover_submit"
  | "error"
  | "success";

export interface LivingSkylineProps {
  mood: SkylineMood;
  typingProgress: number; // 0..1 controls window lighting
}

interface Pt {
  x: number;
  y: number;
}

interface Gaze {
  x: number;
  y: number;
}

type TowerKey = "indigo" | "alabaster" | "obsidian" | "pavilion";

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lookAt(origin: Pt, target: Pt, falloff = 155): Gaze {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.001) return { x: 0, y: 0 };
  const s = Math.min(1, dist / falloff);
  return { x: (dx / dist) * s, y: (dy / dist) * s };
}

function eyeOffset(g: Gaze, r: number): { dx: number; dy: number } {
  return { dx: g.x * r, dy: g.y * r };
}

const INDIGO_WINDOWS = [
  { x: 68, y: 192 },
  { x: 102, y: 192 },
  { x: 68, y: 224 },
  { x: 102, y: 224 },
  { x: 68, y: 256 },
  { x: 102, y: 256 },
  { x: 68, y: 288 },
  { x: 102, y: 288 },
];

const OBSIDIAN_WINDOWS = [
  { x: 134, y: 300 },
  { x: 168, y: 300 },
  { x: 134, y: 326 },
  { x: 168, y: 326 },
  { x: 134, y: 352 },
  { x: 168, y: 352 },
];

const RULER_TICKS = Array.from({ length: 17 }, (_, i) => 28 + i * 22.75);

/**
 * Pure-white Swiss/Bauhaus Living Architectural Skyline:
 * 4 minimalist geometric towers that rise on mount, track your cursor with crisp
 * oculus windows, illuminate interior panes as you type, and lower privacy louvers
 * + look away when you reveal your password.
 */
export function LivingSkyline({ mood, typingProgress }: LivingSkylineProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [cursorPt, setCursorPt] = useState<Pt>({ x: 350, y: 210 });
  const [blinks, setBlinks] = useState<Record<TowerKey, boolean>>({
    indigo: false,
    alabaster: false,
    obsidian: false,
    pavilion: false,
  });

  // Live cursor tracking mapped into SVG coordinate space (0..420 x 0..440)
  useEffect(() => {
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const el = svgRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        const sx = ((e.clientX - rect.left) / rect.width) * 420;
        const sy = ((e.clientY - rect.top) / rect.height) * 440;
        setCursorPt({ x: clamp(sx, -240, 680), y: clamp(sy, -180, 560) });
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  // Natural staggered blinking
  useEffect(() => {
    if (mood === "error" || mood === "success") return;
    const keys: TowerKey[] = ["indigo", "alabaster", "obsidian", "pavilion"];
    const timers: number[] = [];
    const schedule = (key: TowerKey, baseMs: number) => {
      const id = window.setTimeout(() => {
        setBlinks((prev) => ({ ...prev, [key]: true }));
        const unblink = window.setTimeout(() => {
          setBlinks((prev) => ({ ...prev, [key]: false }));
          schedule(key, baseMs + Math.random() * 1800);
        }, 125);
        timers.push(unblink);
      }, baseMs + Math.random() * 1400);
      timers.push(id);
    };
    keys.forEach((k, i) => schedule(k, 2500 + i * 760));
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [mood]);

  function gazeFor(origin: Pt): Gaze {
    if (mood === "password_visible") return { x: -1, y: -0.05 };
    if (mood === "typing") return { x: 0.9, y: -0.15 + typingProgress * 0.25 };
    if (mood === "password_hidden") return { x: 0.85, y: 0.14 };
    if (mood === "hover_submit") return { x: 0.92, y: 0.3 };
    if (mood === "error") return { x: 0, y: 0 };
    if (mood === "success") return { x: 0.15, y: -0.2 };
    return lookAt(origin, cursorPt, 155);
  }

  const gIndigo = gazeFor({ x: 97, y: 154 });
  const gAlabaster = gazeFor({ x: 292, y: 196 });
  const gObsidian = gazeFor({ x: 164, y: 256 });
  const gPavilion = gazeFor({ x: 258, y: 322 });

  const eyeTr = { transition: "transform 130ms cubic-bezier(0.22, 1, 0.36, 1)" };
  const shutterTr = { transition: "transform 260ms cubic-bezier(0.22, 1, 0.36, 1)" };

  const pIndigo = eyeOffset(gIndigo, 4.2);
  const pAlabaster = eyeOffset(gAlabaster, 9.5);
  const pObsidian = eyeOffset(gObsidian, 4.0);
  const pPavilion = eyeOffset(gPavilion, 3.8);

  const isPeek = mood === "password_visible";
  const isError = mood === "error";
  const isSuccess = mood === "success";
  const isReady = mood === "hover_submit" || isSuccess;

  const beaconColor = isError
    ? "#ef4444"
    : isReady
      ? "#10b981"
      : isPeek
        ? "#f59e0b"
        : "#4a38f5";

  const indigoLitCount = isSuccess
    ? INDIGO_WINDOWS.length
    : mood === "typing" || mood === "password_hidden"
      ? Math.max(2, Math.round(typingProgress * INDIGO_WINDOWS.length))
      : isReady
        ? 6
        : 2;

  const obsidianLitCount = isSuccess
    ? OBSIDIAN_WINDOWS.length
    : mood === "typing" || mood === "password_hidden"
      ? Math.max(1, Math.round(typingProgress * OBSIDIAN_WINDOWS.length))
      : isReady
        ? 4
        : 1;

  return (
    <div className="relative flex h-full w-full items-end justify-center overflow-hidden select-none">
      <svg
        ref={svgRef}
        viewBox="0 0 420 440"
        preserveAspectRatio="xMidYMax meet"
        className="h-full w-full max-w-[440px]"
        role="img"
        aria-label="Interactive architectural skyline reacting to your sign-in"
      >
        {/* Subtle blueprint sun / drafting geometry */}
        <circle cx="332" cy="86" r="28" fill="#f3f3f6" stroke="#e5e5ec" strokeWidth="1.2" />
        <line x1="22" y1="104" x2="398" y2="104" stroke="#ededf2" strokeWidth="1" strokeDasharray="3 5" />
        <line x1="22" y1="214" x2="398" y2="214" stroke="#ededf2" strokeWidth="1" strokeDasharray="3 5" />
        <line x1="22" y1="316" x2="398" y2="316" stroke="#ededf2" strokeWidth="1" strokeDasharray="3 5" />

        {/* Blueprint registration crosshairs & labels */}
        <g fill="#a1a1aa" fontFamily="ui-monospace, monospace" fontSize="8.5" letterSpacing="0.08em">
          <text x="26" y="99">EL. +48M</text>
          <text x="26" y="209">EL. +28M</text>
          <text x="360" y="99">SEC-A</text>
          <text x="26" y="432">0.00</text>
          <text x="372" y="432">BASE</text>
        </g>

        {/* 1. INDIGO SPIRE MONOLITH (Back-Left) */}
        <g className="animate-tower-rise" style={{ animationDelay: "40ms" }}>
          {/* Rooftop antenna & live beacon */}
          <line x1="97" y1="68" x2="97" y2="104" stroke="#1c1c1c" strokeWidth="1.8" />
          <circle
            cx="97"
            cy="64"
            r="4.5"
            fill={beaconColor}
            style={{ transition: "fill 240ms ease" }}
          />
          <circle
            cx="97"
            cy="64"
            r="9"
            fill="none"
            stroke={beaconColor}
            strokeWidth="1.2"
            opacity={isReady || isError || isPeek ? 0.45 : 0.22}
          />
          {/* Sleek chamfered monolith */}
          <path
            d="M52 412 L52 126 L74 104 L120 104 L142 126 L142 412 Z"
            fill="#4a38f5"
          />
          {/* Subtle architectural seam line */}
          <line x1="97" y1="104" x2="97" y2="132" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />

          {/* Recessed white oculi eyes */}
          <g transform="translate(80 154)">
            <circle r="10.5" fill="#ffffff" />
            {blinks.indigo && !isError && !isSuccess ? (
              <rect x="-6.5" y="-1.5" width="13" height="3" rx="1.5" fill="#1c1c1c" />
            ) : isSuccess ? (
              <path d="M-5 1 Q0 -5 5 1" stroke="#1c1c1c" strokeWidth="2.6" fill="none" strokeLinecap="round" />
            ) : (
              <circle
                r={isError ? 3.8 : 4.6}
                fill="#1c1c1c"
                style={{ ...eyeTr, transform: `translate(${pIndigo.dx}px, ${pIndigo.dy}px)` }}
              />
            )}
          </g>
          <g transform="translate(114 154)">
            <circle r="10.5" fill="#ffffff" />
            {blinks.indigo && !isError && !isSuccess ? (
              <rect x="-6.5" y="-1.5" width="13" height="3" rx="1.5" fill="#1c1c1c" />
            ) : isSuccess ? (
              <path d="M-5 1 Q0 -5 5 1" stroke="#1c1c1c" strokeWidth="2.6" fill="none" strokeLinecap="round" />
            ) : (
              <circle
                r={isError ? 3.8 : 4.6}
                fill="#1c1c1c"
                style={{ ...eyeTr, transform: `translate(${pIndigo.dx}px, ${pIndigo.dy}px)` }}
              />
            )}
          </g>

          {/* Privacy louver shutters over eyes when password is revealed */}
          <g
            style={{
              ...shutterTr,
              transform: isPeek ? "translateY(0px)" : "translateY(-14px)",
              opacity: isPeek ? 1 : 0,
            }}
          >
            <rect x="66" y="141" width="28" height="10" rx="2" fill="#3223b8" />
            <rect x="100" y="141" width="28" height="10" rx="2" fill="#3223b8" />
          </g>

          {/* Illuminated architectural window grid */}
          {INDIGO_WINDOWS.map((w, idx) => {
            const lit = idx < indigoLitCount;
            const winFill = isError
              ? lit ? "#fca5a5" : "rgba(255,255,255,0.16)"
              : isSuccess
                ? "#a7f3d0"
                : lit
                  ? "#e4e0fd"
                  : "rgba(255,255,255,0.16)";
            return (
              <rect
                key={`${w.x}-${w.y}`}
                x={w.x}
                y={w.y}
                width="24"
                height="16"
                rx="2.5"
                fill={winFill}
                style={{ transition: "fill 260ms ease" }}
              />
            );
          })}
        </g>

        {/* 2. ALABASTER ARCH TOWER (Back-Right) */}
        <g className="animate-tower-rise" style={{ animationDelay: "130ms" }}>
          <path
            d="M218 412 L218 200 C218 152 251 124 292 124 C333 124 366 152 366 200 L366 412 Z"
            fill="#f1f1f5"
            stroke="#c9c9d4"
            strokeWidth="1.5"
          />
          {/* Subtle floor slab hairlines */}
          <line x1="218" y1="268" x2="366" y2="268" stroke="#e2e2ea" strokeWidth="1.2" />
          <line x1="218" y1="308" x2="366" y2="308" stroke="#e2e2ea" strokeWidth="1.2" />
          <line x1="218" y1="348" x2="366" y2="348" stroke="#e2e2ea" strokeWidth="1.2" />

          {/* Large circular architectural oculus window (cyclops eye) */}
          <g transform="translate(292 196)">
            <circle r="24" fill="#ffffff" stroke="#1c1c1c" strokeWidth="1.8" />
            {blinks.alabaster && !isError && !isSuccess ? (
              <rect x="-15" y="-2.5" width="30" height="5" rx="2.5" fill="#1c1c1c" />
            ) : isSuccess ? (
              <path d="M-11 2 Q0 -10 11 2" stroke="#10b981" strokeWidth="4.2" fill="none" strokeLinecap="round" />
            ) : (
              <g style={{ ...eyeTr, transform: `translate(${pAlabaster.dx}px, ${pAlabaster.dy}px)` }}>
                <circle r={isError ? 8 : 9.8} fill="#1c1c1c" />
                <circle cx="-3.2" cy="-3.2" r="2.8" fill="#ffffff" opacity="0.92" />
              </g>
            )}
          </g>

          {/* Privacy louver slats descending over oculus when password visible */}
          <g
            style={{
              ...shutterTr,
              transform: isPeek ? "translateY(0px)" : "translateY(-18px)",
              opacity: isPeek ? 1 : 0,
            }}
          >
            <rect x="266" y="170" width="52" height="6" rx="2" fill="#d4d4df" />
            <rect x="266" y="179" width="52" height="5" rx="2" fill="#d4d4df" />
          </g>

          {/* Refined geometric balcony/smile arc cleanly above Pavilion */}
          {isPeek ? (
            <line x1="274" y1="242" x2="310" y2="242" stroke="#1c1c1c" strokeWidth="3" strokeLinecap="round" />
          ) : isError ? (
            <path d="M276 245 Q292 235 308 245" stroke="#ef4444" strokeWidth="3" fill="none" strokeLinecap="round" />
          ) : isReady ? (
            <path d="M274 236 Q292 252 310 236" stroke="#10b981" strokeWidth="3.2" fill="none" strokeLinecap="round" />
          ) : (
            <path d="M276 238 Q292 248 308 238" stroke="#1c1c1c" strokeWidth="2.8" fill="none" strokeLinecap="round" />
          )}

          {/* Side vertical accent louvers */}
          <rect x="338" y="280" width="12" height="106" rx="2" fill="#e5e5ee" />
        </g>

        {/* 3. OBSIDIAN STEPPED BAUHAUS TOWER (Mid-Left) */}
        <g className="animate-tower-rise" style={{ animationDelay: "220ms" }}>
          <path
            d="M116 412 L116 226 L138 226 L138 206 L190 206 L190 226 L212 226 L212 412 Z"
            fill="#1c1c1c"
          />
          {/* Minimal crisp white eyes */}
          <g transform="translate(148 256)">
            <circle r="9.5" fill="#ffffff" />
            {blinks.obsidian && !isError && !isSuccess ? (
              <rect x="-6" y="-1.4" width="12" height="2.8" rx="1.4" fill="#1c1c1c" />
            ) : isSuccess ? (
              <path d="M-4.5 1 Q0 -4.5 4.5 1" stroke="#1c1c1c" strokeWidth="2.4" fill="none" strokeLinecap="round" />
            ) : (
              <circle
                r={isError ? 3.5 : 4.2}
                fill="#1c1c1c"
                style={{ ...eyeTr, transform: `translate(${pObsidian.dx}px, ${pObsidian.dy}px)` }}
              />
            )}
          </g>
          <g transform="translate(180 256)">
            <circle r="9.5" fill="#ffffff" />
            {blinks.obsidian && !isError && !isSuccess ? (
              <rect x="-6" y="-1.4" width="12" height="2.8" rx="1.4" fill="#1c1c1c" />
            ) : isSuccess ? (
              <path d="M-4.5 1 Q0 -4.5 4.5 1" stroke="#1c1c1c" strokeWidth="2.4" fill="none" strokeLinecap="round" />
            ) : (
              <circle
                r={isError ? 3.5 : 4.2}
                fill="#1c1c1c"
                style={{ ...eyeTr, transform: `translate(${pObsidian.dx}px, ${pObsidian.dy}px)` }}
              />
            )}
          </g>

          {/* Privacy blind */}
          <g
            style={{
              ...shutterTr,
              transform: isPeek ? "translateY(0px)" : "translateY(-12px)",
              opacity: isPeek ? 1 : 0,
            }}
          >
            <rect x="135" y="244" width="26" height="9" rx="2" fill="#3a3a40" />
            <rect x="167" y="244" width="26" height="9" rx="2" fill="#3a3a40" />
          </g>

          {/* Minimal horizontal smile slit */}
          <line
            x1={isPeek ? 150 : 154}
            y1="278"
            x2={isPeek ? 174 : 178}
            y2="278"
            stroke={isSuccess ? "#10b981" : isError ? "#ef4444" : "#ffffff"}
            strokeWidth="2.4"
            strokeLinecap="round"
          />

          {/* Slit windows lighting up indigo/white on typing */}
          {OBSIDIAN_WINDOWS.map((w, idx) => {
            const lit = idx < obsidianLitCount;
            const fill = isError
              ? lit ? "#ef4444" : "#2f2f35"
              : isSuccess
                ? "#10b981"
                : lit
                  ? "#7d6ff7"
                  : "#2f2f35";
            return (
              <rect
                key={`${w.x}-${w.y}`}
                x={w.x}
                y={w.y}
                width="24"
                height="10"
                rx="2"
                fill={fill}
                style={{ transition: "fill 260ms ease" }}
              />
            );
          })}
        </g>

        {/* 4. PURE WHITE SCULPTURAL PAVILION (Front-Center-Right) */}
        <g className="animate-tower-rise" style={{ animationDelay: "310ms" }}>
          <rect
            x="202"
            y="286"
            width="112"
            height="126"
            rx="8"
            fill="#ffffff"
            stroke="#1c1c1c"
            strokeWidth="1.8"
          />
          {/* Subtle roof parapet accent */}
          <rect x="202" y="286" width="112" height="10" rx="2" fill="#1c1c1c" />

          {/* Recessed indigo arch doorway */}
          <path
            d="M242 412 L242 380 C242 371 249 364 258 364 C267 364 274 371 274 380 L274 412 Z"
            fill={isSuccess ? "#10b981" : isError ? "#ef4444" : "#4a38f5"}
            style={{ transition: "fill 240ms ease" }}
          />

          {/* Crisp dark-ringed eyes */}
          <g transform="translate(242 324)">
            <circle r="9" fill="#ffffff" stroke="#1c1c1c" strokeWidth="1.5" />
            {blinks.pavilion && !isError && !isSuccess ? (
              <rect x="-5.5" y="-1.4" width="11" height="2.8" rx="1.4" fill="#1c1c1c" />
            ) : isSuccess ? (
              <path d="M-4 1 Q0 -4 4 1" stroke="#1c1c1c" strokeWidth="2.3" fill="none" strokeLinecap="round" />
            ) : (
              <circle
                r={isError ? 3.2 : 3.9}
                fill="#1c1c1c"
                style={{ ...eyeTr, transform: `translate(${pPavilion.dx}px, ${pPavilion.dy}px)` }}
              />
            )}
          </g>
          <g transform="translate(274 324)">
            <circle r="9" fill="#ffffff" stroke="#1c1c1c" strokeWidth="1.5" />
            {blinks.pavilion && !isError && !isSuccess ? (
              <rect x="-5.5" y="-1.4" width="11" height="2.8" rx="1.4" fill="#1c1c1c" />
            ) : isSuccess ? (
              <path d="M-4 1 Q0 -4 4 1" stroke="#1c1c1c" strokeWidth="2.3" fill="none" strokeLinecap="round" />
            ) : (
              <circle
                r={isError ? 3.2 : 3.9}
                fill="#1c1c1c"
                style={{ ...eyeTr, transform: `translate(${pPavilion.dx}px, ${pPavilion.dy}px)` }}
              />
            )}
          </g>

          {/* Privacy louver over Pavilion eyes */}
          <g
            style={{
              ...shutterTr,
              transform: isPeek ? "translateY(0px)" : "translateY(-10px)",
              opacity: isPeek ? 1 : 0,
            }}
          >
            <rect x="230" y="313" width="24" height="8" rx="1.5" fill="#1c1c1c" />
            <rect x="262" y="313" width="24" height="8" rx="1.5" fill="#1c1c1c" />
          </g>

          {/* Tiny geometric smile */}
          {isPeek ? (
            <line x1="248" y1="346" x2="268" y2="346" stroke="#1c1c1c" strokeWidth="2.4" strokeLinecap="round" />
          ) : isError ? (
            <path d="M249 349 Q258 341 267 349" stroke="#ef4444" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          ) : (
            <path d="M249 344 Q258 352 267 344" stroke="#1c1c1c" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          )}
        </g>

        {/* Ground datum baseline + architectural elevation ruler ticks */}
        <line x1="20" y1="412" x2="400" y2="412" stroke="#1c1c1c" strokeWidth="2" />
        {RULER_TICKS.map((tx, i) => (
          <line
            key={tx}
            x1={tx}
            y1="412"
            x2={tx}
            y2={i % 4 === 0 ? "421" : "417"}
            stroke="#c4c4cf"
            strokeWidth="1"
          />
        ))}
      </svg>
    </div>
  );
}
