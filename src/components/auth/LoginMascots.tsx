"use client";

import { useEffect, useRef, useState } from "react";

export type MascotMood =
  | "idle"
  | "typing"
  | "password_hidden"
  | "password_visible"
  | "hover_submit"
  | "error"
  | "success";

export interface LoginMascotsProps {
  mood: MascotMood;
  typingProgress: number; // 0..1 based on active text length
}

interface Pt {
  x: number;
  y: number;
}

interface Gaze {
  x: number; // -1..1
  y: number; // -1..1
}

type CharKey = "coral" | "pink" | "teal" | "blue";

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lookAt(origin: Pt, target: Pt, falloff = 160): Gaze {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.001) return { x: 0, y: 0 };
  const strength = Math.min(1, dist / falloff);
  return {
    x: (dx / dist) * strength,
    y: (dy / dist) * strength,
  };
}

function offset(g: Gaze, rx: number, ry = rx): { dx: number; dy: number } {
  return { dx: g.x * rx, dy: g.y * ry };
}

// Precomputed symmetrical 10-lobe fluffy cloud around (124, 294)
const CLOUD_LOBES: { cx: number; cy: number }[] = Array.from({ length: 10 }, (_, i) => {
  const angle = (i / 10) * Math.PI * 2;
  return {
    cx: Number((124 + Math.cos(angle) * 44).toFixed(2)),
    cy: Number((294 + Math.sin(angle) * 44).toFixed(2)),
  };
});

/**
 * Designer-crafted 4-character interactive mascot stage (viewBox 0 0 420 440):
 * - Heroic vertical proportions filling ~78% of the stage with zero overlap over any mouth
 * - Independent per-character cursor tracking (pupils turn toward each other when cursor is between them)
 * - Subtle 3D face parallax + organic idle breathing + entrance wave-out arm
 * - Direct hover easter-egg on Coral (flashes wide white teeth grin!)
 * - Polite hard-left look-away when password is revealed
 */
export function LoginMascots({ mood, typingProgress }: LoginMascotsProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [cursorPt, setCursorPt] = useState<Pt>({ x: 340, y: 210 });
  const [hoveredChar, setHoveredChar] = useState<CharKey | null>(null);
  const [blinks, setBlinks] = useState<Record<CharKey, boolean>>({
    coral: false,
    pink: false,
    teal: false,
    blue: false,
  });

  // Map live pointer coordinates directly into SVG space (0..420 x 0..440)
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
    const keys: CharKey[] = ["coral", "pink", "teal", "blue"];
    const timers: number[] = [];
    const schedule = (key: CharKey, baseMs: number) => {
      const id = window.setTimeout(() => {
        setBlinks((prev) => ({ ...prev, [key]: true }));
        const unblink = window.setTimeout(() => {
          setBlinks((prev) => ({ ...prev, [key]: false }));
          schedule(key, baseMs + Math.random() * 1900);
        }, 125);
        timers.push(unblink);
      }, baseMs + Math.random() * 1400);
      timers.push(id);
    };
    keys.forEach((k, i) => schedule(k, 2300 + i * 780));
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [mood]);

  function gazeFor(origin: Pt): Gaze {
    if (mood === "password_visible") return { x: -1, y: -0.06 };
    if (mood === "typing") return { x: 0.9, y: -0.2 + typingProgress * 0.3 };
    if (mood === "password_hidden") return { x: 0.85, y: 0.14 };
    if (mood === "hover_submit") return { x: 0.94, y: 0.34 };
    if (mood === "error") return { x: 0, y: 0.04 };
    if (mood === "success") return { x: 0.25, y: -0.18 };
    return lookAt(origin, cursorPt, 145);
  }

  const gCoral = gazeFor({ x: 126, y: 120 });
  const gPink = gazeFor({ x: 276, y: 206 });
  const gTeal = gazeFor({ x: 124, y: 284 });
  const gBlue = gazeFor({ x: 244, y: 342 });

  const eyeTr = { transition: "transform 125ms cubic-bezier(0.22, 1, 0.36, 1)" };
  const faceTr = { transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)" };
  const bodyTr = {
    transformOrigin: "bottom center",
    transition: "transform 300ms cubic-bezier(0.22, 1, 0.36, 1)",
  };

  const bodyShift = (g: Gaze, mult = 1) => ({
    ...bodyTr,
    transform: `translateX(${(g.x * 4.2 * mult).toFixed(2)}px) rotate(${(g.x * 1.8 * mult).toFixed(2)}deg)`,
  });

  const faceShift = (g: Gaze, rx = 5.5, ry = 3.2) => ({
    ...faceTr,
    transform: `translate(${(g.x * rx).toFixed(2)}px, ${(g.y * ry).toFixed(2)}px)`,
  });

  const pCoral = offset(gCoral, 4.8);
  const pPink = offset(gPink, 11.2);
  const pTeal = offset(gTeal, 4.9);
  const pBlue = offset(gBlue, 4.9);

  const isPeek = mood === "password_visible";
  const isTyping = mood === "typing" || mood === "password_hidden";
  const isHappy = mood === "idle" || mood === "hover_submit" || mood === "success";
  const isError = mood === "error";
  const isSuccess = mood === "success";
  const coralTeeth = isPeek || isError || hoveredChar === "coral";

  return (
    <div className="relative flex h-full w-full items-end justify-center overflow-hidden select-none">
      {/* Grounded contact shadow so characters feel physically seated */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-8 bottom-0 h-10 rounded-full bg-black/[0.06] blur-xl"
      />

      <svg
        ref={svgRef}
        viewBox="0 0 420 440"
        preserveAspectRatio="xMidYMax meet"
        className="h-full w-full max-w-[430px]"
        role="img"
        aria-label="Playful animated characters reacting to your login"
      >
        {/* 1. CORAL TALL PILL-HEAD (Back-Left) */}
        <g
          className="animate-mascot-pop"
          style={{ animationDelay: "50ms" }}
          onPointerEnter={() => setHoveredChar("coral")}
          onPointerLeave={() => setHoveredChar((c) => (c === "coral" ? null : c))}
        >
          <g className={isSuccess ? "animate-mascot-jump" : ""} style={{ animationDelay: "0ms" }}>
            <g className={mood === "idle" ? "animate-mascot-breathe" : ""} style={{ animationDelay: "0s" }}>
              <g style={bodyShift(gCoral, 0.9)}>
                {/* Slender legs */}
                <path d="M106 440 L124 156" stroke="#ff6877" strokeWidth="15" strokeLinecap="round" />
                <path d="M146 440 L146 156" stroke="#ff6877" strokeWidth="15" strokeLinecap="round" />
                {/* Pill head */}
                <rect x="46" y="108" width="158" height="54" rx="27" fill="#ff6877" />

                {/* 3D parallax face */}
                <g style={faceShift(gCoral, 6.5, 2.5)}>
                  {/* Perched eyes */}
                  <g transform="translate(110 105)">
                    <circle r="12.5" fill="#ffffff" />
                    {blinks.coral && !isError && !isSuccess ? (
                      <rect x="-8" y="-1.8" width="16" height="3.6" rx="1.8" fill="#1b1b22" />
                    ) : isSuccess ? (
                      <path d="M-6 1.5 Q0 -6 6 1.5" stroke="#1b1b22" strokeWidth="3.2" fill="none" strokeLinecap="round" />
                    ) : (
                      <g style={{ ...eyeTr, transform: `translate(${pCoral.dx}px, ${pCoral.dy}px)` }}>
                        <circle r={isError ? 4.4 : 5.6} fill="#1b1b22" />
                        <circle cx="-1.6" cy="-1.6" r="1.4" fill="#ffffff" opacity="0.85" />
                      </g>
                    )}
                  </g>
                  <g transform="translate(142 105)">
                    <circle r="12.5" fill="#ffffff" />
                    {blinks.coral && !isError && !isSuccess ? (
                      <rect x="-8" y="-1.8" width="16" height="3.6" rx="1.8" fill="#1b1b22" />
                    ) : isSuccess ? (
                      <path d="M-6 1.5 Q0 -6 6 1.5" stroke="#1b1b22" strokeWidth="3.2" fill="none" strokeLinecap="round" />
                    ) : (
                      <g style={{ ...eyeTr, transform: `translate(${pCoral.dx}px, ${pCoral.dy}px)` }}>
                        <circle r={isError ? 4.4 : 5.6} fill="#1b1b22" />
                        <circle cx="-1.6" cy="-1.6" r="1.4" fill="#ffffff" opacity="0.85" />
                      </g>
                    )}
                  </g>

                  {/* Mouth */}
                  {coralTeeth ? (
                    <g transform="translate(75 123)">
                      <rect width="100" height="24" rx="12" fill="#ffffff" />
                      <line x1="20" y1="0" x2="20" y2="24" stroke="#ff6877" strokeWidth="2.4" />
                      <line x1="40" y1="0" x2="40" y2="24" stroke="#ff6877" strokeWidth="2.4" />
                      <line x1="60" y1="0" x2="60" y2="24" stroke="#ff6877" strokeWidth="2.4" />
                      <line x1="80" y1="0" x2="80" y2="24" stroke="#ff6877" strokeWidth="2.4" />
                    </g>
                  ) : isTyping ? (
                    <ellipse cx="126" cy="136" rx="8" ry="9" fill="#231218" />
                  ) : mood === "hover_submit" || isSuccess ? (
                    <path d="M98 128 Q125 152 152 128" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" fill="none" />
                  ) : (
                    <path d="M111 130 C111 144 139 144 139 130 Z" fill="#231218" />
                  )}
                </g>
              </g>
            </g>
          </g>
        </g>

        {/* 2. SOFT-PINK TALL CYCLOPS ARCH (Back-Right) */}
        <g className="animate-mascot-pop" style={{ animationDelay: "140ms" }}>
          <g className={isSuccess ? "animate-mascot-jump" : ""} style={{ animationDelay: "60ms" }}>
            <g className={mood === "idle" ? "animate-mascot-breathe" : ""} style={{ animationDelay: "0.7s" }}>
              <g style={bodyShift(gPink, 0.72)}>
                {/* Temporary hello wave arm: waves twice on entrance, then tucks away cleanly */}
                <g
                  className="animate-mascot-arm-wave-out"
                  style={{ transformOrigin: "348px 258px" }}
                >
                  <path
                    d="M348 258 Q384 242 394 206"
                    stroke="#ffadd2"
                    strokeWidth="22"
                    strokeLinecap="round"
                    fill="none"
                  />
                </g>

                {/* Heroic rounded dome body flush to y=440 */}
                <path
                  d="M176 440 L176 244 C176 172 216 130 275 130 C334 130 374 172 374 244 L374 440 Z"
                  fill="#ffadd2"
                />

                {/* 3D parallax face — mouth at y=254 sits cleanly ABOVE Blue Blob (top y=298) */}
                <g style={faceShift(gPink, 7.5, 4)}>
                  {/* Large cyclops eye */}
                  <g transform="translate(275 206)">
                    <circle r="28" fill="#ffffff" />
                    {blinks.pink && !isError && !isSuccess ? (
                      <rect x="-18" y="-3" width="36" height="6" rx="3" fill="#1b1b22" />
                    ) : isSuccess ? (
                      <path d="M-13 3 Q0 -12 13 3" stroke="#1b1b22" strokeWidth="5.2" fill="none" strokeLinecap="round" />
                    ) : (
                      <g style={{ ...eyeTr, transform: `translate(${pPink.dx}px, ${pPink.dy}px)` }}>
                        <circle r={isError ? 9.5 : 12} fill="#1b1b22" />
                        <circle cx="-4" cy="-4" r="3.4" fill="#ffffff" opacity="0.92" />
                      </g>
                    )}
                  </g>

                  {/* Cyclops mouth — always 100% visible */}
                  {isHappy ? (
                    <g transform="translate(275 256)">
                      <path d="M-19 -6 C-19 16 19 16 19 -6 Z" fill="#68243b" />
                      <rect x="-7" y="-6" width="14" height="6" rx="2" fill="#ffffff" />
                      <ellipse cx="0" cy="7.5" rx="10.5" ry="5.5" fill="#ee5268" />
                    </g>
                  ) : isPeek ? (
                    <path d="M255 259 Q268 254 281 259" stroke="#68243b" strokeWidth="4.6" strokeLinecap="round" fill="none" />
                  ) : isError ? (
                    <path d="M253 262 Q263 252 275 260 Q287 268 297 258" stroke="#68243b" strokeWidth="4.6" strokeLinecap="round" fill="none" />
                  ) : (
                    <ellipse cx="277" cy="259" rx="10.5" ry="12.5" fill="#68243b" />
                  )}
                </g>
              </g>
            </g>
          </g>
        </g>

        {/* 3. MINT/TEAL FLUFFY CLOUD (Front-Left) */}
        <g className="animate-mascot-pop" style={{ animationDelay: "230ms" }}>
          <g className={isSuccess ? "animate-mascot-jump" : ""} style={{ animationDelay: "120ms" }}>
            <g className={mood === "idle" ? "animate-mascot-breathe" : ""} style={{ animationDelay: "1.4s" }}>
              <g style={bodyShift(gTeal, 1.08)}>
                {/* Sturdy legs flush to y=440 */}
                <rect x="101" y="346" width="14" height="94" rx="7" fill="#78d5de" />
                <rect x="135" y="346" width="14" height="94" rx="7" fill="#78d5de" />
                {/* Symmetrical 10-lobe scalloped cloud */}
                <g fill="#78d5de">
                  <circle cx="124" cy="294" r="52" />
                  {CLOUD_LOBES.map((l, idx) => (
                    <circle key={idx} cx={l.cx} cy={l.cy} r="20" />
                  ))}
                </g>

                {/* 3D parallax face */}
                <g style={faceShift(gTeal, 5.5, 3)}>
                  <g transform="translate(108 280)">
                    <circle r="12" fill="#ffffff" />
                    {blinks.teal && !isError && !isSuccess ? (
                      <rect x="-7.5" y="-1.6" width="15" height="3.2" rx="1.6" fill="#1b1b22" />
                    ) : isSuccess ? (
                      <path d="M-5.5 1.5 Q0 -5.5 5.5 1.5" stroke="#1b1b22" strokeWidth="3" fill="none" strokeLinecap="round" />
                    ) : (
                      <g style={{ ...eyeTr, transform: `translate(${pTeal.dx}px, ${pTeal.dy}px)` }}>
                        <circle r={isError ? 4.3 : 5.3} fill="#1b1b22" />
                        <circle cx="-1.5" cy="-1.5" r="1.3" fill="#ffffff" opacity="0.85" />
                      </g>
                    )}
                  </g>
                  <g transform="translate(140 280)">
                    <circle r="12" fill="#ffffff" />
                    {blinks.teal && !isError && !isSuccess ? (
                      <rect x="-7.5" y="-1.6" width="15" height="3.2" rx="1.6" fill="#1b1b22" />
                    ) : isSuccess ? (
                      <path d="M-5.5 1.5 Q0 -5.5 5.5 1.5" stroke="#1b1b22" strokeWidth="3" fill="none" strokeLinecap="round" />
                    ) : (
                      <g style={{ ...eyeTr, transform: `translate(${pTeal.dx}px, ${pTeal.dy}px)` }}>
                        <circle r={isError ? 4.3 : 5.3} fill="#1b1b22" />
                        <circle cx="-1.5" cy="-1.5" r="1.3" fill="#ffffff" opacity="0.85" />
                      </g>
                    )}
                  </g>

                  {isPeek ? (
                    <path d="M107 313 L133 313" stroke="#144953" strokeWidth="4.4" strokeLinecap="round" />
                  ) : isTyping ? (
                    <circle cx="127" cy="313" r="6.2" fill="#144953" />
                  ) : isError ? (
                    <path d="M110 318 Q124 306 138 318" stroke="#144953" strokeWidth="4" strokeLinecap="round" fill="none" />
                  ) : (
                    <path d="M109 307 C109 322 139 322 139 307 Z" fill="#144953" />
                  )}
                </g>
              </g>
            </g>
          </g>
        </g>

        {/* 4. COBALT-BLUE ROUND BLOB (Front-Center-Right, top y=298) */}
        <g className="animate-mascot-pop" style={{ animationDelay: "320ms" }}>
          <g className={isSuccess ? "animate-mascot-jump" : ""} style={{ animationDelay: "180ms" }}>
            <g className={mood === "idle" ? "animate-mascot-breathe" : ""} style={{ animationDelay: "2.1s" }}>
              <g style={bodyShift(gBlue, 1.2)}>
                {/* Short sturdy legs flush to y=440 */}
                <rect x="218" y="388" width="14" height="52" rx="7" fill="#2787f5" />
                <rect x="258" y="388" width="14" height="52" rx="7" fill="#2787f5" />
                {/* Cute round body */}
                <ellipse cx="244" cy="348" rx="56" ry="50" fill="#2787f5" />

                {/* 3D parallax face */}
                <g style={faceShift(gBlue, 5.5, 3)}>
                  <g transform="translate(229 333)">
                    <circle r="12" fill="#ffffff" />
                    {blinks.blue && !isError && !isSuccess ? (
                      <rect x="-7.5" y="-1.6" width="15" height="3.2" rx="1.6" fill="#0d1e3b" />
                    ) : isSuccess ? (
                      <path d="M-5.5 1.5 Q0 -5.5 5.5 1.5" stroke="#0d1e3b" strokeWidth="3" fill="none" strokeLinecap="round" />
                    ) : (
                      <g style={{ ...eyeTr, transform: `translate(${pBlue.dx}px, ${pBlue.dy}px)` }}>
                        <circle r={isError ? 4.3 : 5.3} fill="#0d1e3b" />
                        <circle cx="-1.5" cy="-1.5" r="1.3" fill="#ffffff" opacity="0.85" />
                      </g>
                    )}
                  </g>
                  <g transform="translate(259 333)">
                    <circle r="12" fill="#ffffff" />
                    {blinks.blue && !isError && !isSuccess ? (
                      <rect x="-7.5" y="-1.6" width="15" height="3.2" rx="1.6" fill="#0d1e3b" />
                    ) : isSuccess ? (
                      <path d="M-5.5 1.5 Q0 -5.5 5.5 1.5" stroke="#0d1e3b" strokeWidth="3" fill="none" strokeLinecap="round" />
                    ) : (
                      <g style={{ ...eyeTr, transform: `translate(${pBlue.dx}px, ${pBlue.dy}px)` }}>
                        <circle r={isError ? 4.3 : 5.3} fill="#0d1e3b" />
                        <circle cx="-1.5" cy="-1.5" r="1.3" fill="#ffffff" opacity="0.85" />
                      </g>
                    )}
                  </g>

                  {isPeek ? (
                    <path d="M225 364 L249 364" stroke="#0d244a" strokeWidth="4.2" strokeLinecap="round" />
                  ) : isTyping ? (
                    <ellipse cx="249" cy="364" rx="6.5" ry="7.8" fill="#0d244a" />
                  ) : isError ? (
                    <circle cx="244" cy="365" r="9" fill="#0d244a" />
                  ) : (
                    <g transform="translate(244 361)">
                      <path d="M-13 -3 C-13 11 13 11 13 -3 Z" fill="#0d244a" />
                      <ellipse cx="0" cy="4.8" rx="7" ry="3.5" fill="#ff7c98" />
                    </g>
                  )}
                </g>
              </g>
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
}
