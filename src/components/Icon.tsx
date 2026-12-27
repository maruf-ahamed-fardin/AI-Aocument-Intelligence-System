import type { SVGProps } from "react";

/** Line icons drawn on a 24px grid with a 1.75 stroke, so they sit evenly next to Inter text. */
const PATHS = {
  inbox: ["M4 13.5h4.2l1.6 2.5h4.4l1.6-2.5H20", "M6.2 5h11.6l2.2 8.5V18a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-4.5z"],
  search: ["M10.8 17.6a6.8 6.8 0 1 0 0-13.6 6.8 6.8 0 0 0 0 13.6z", "M20 20l-4.4-4.4"],
  compare: ["M4 5.5A1.5 1.5 0 0 1 5.5 4H10v16H5.5A1.5 1.5 0 0 1 4 18.5z", "M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14", "M14 9.5h3.5M14 13.5h3.5M6.5 9.5H8M6.5 13.5H8"],
  upload: ["M12 15.5V4.5", "M7.5 9l4.5-4.5L16.5 9", "M4.5 15v3a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-3"],
  file: ["M13.5 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8.5z", "M13.5 3.5v5h5"],
  image: ["M5 4.5h14a.5.5 0 0 1 .5.5v14a.5.5 0 0 1-.5.5H5a.5.5 0 0 1-.5-.5V5a.5.5 0 0 1 .5-.5z", "M9 10.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z", "M19.5 15l-4.5-4.5-9.5 9"],
  sheet: ["M5 4.5h14a.5.5 0 0 1 .5.5v14a.5.5 0 0 1-.5.5H5a.5.5 0 0 1-.5-.5V5a.5.5 0 0 1 .5-.5z", "M4.5 9.5h15M4.5 14.5h15M10 9.5v10"],
  refresh: ["M19.5 11.5a7.5 7.5 0 1 0-2.2 5.3", "M19.5 4.5v6h-6"],
  download: ["M12 4.5v11", "M7.5 11l4.5 4.5 4.5-4.5", "M4.5 19.5h15"],
  check: ["M5 12.5l4.5 4.5L19 7.5"],
  checkCircle: ["M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17z", "M8.3 12.3l2.6 2.6 4.9-5.3"],
  alert: ["M10.3 4.4L2.9 17.5A2 2 0 0 0 4.6 20.5h14.8a2 2 0 0 0 1.7-3L13.7 4.4a2 2 0 0 0-3.4 0z", "M12 9.5v4", "M12 17h.01"],
  info: ["M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17z", "M12 11v5", "M12 7.8h.01"],
  x: ["M6.5 6.5l11 11M17.5 6.5l-11 11"],
  chevronRight: ["M9.5 6l6 6-6 6"],
  chevronDown: ["M6 9.5l6 6 6-6"],
  arrowLeft: ["M19 12H5.5", "M11 6l-6 6 6 6"],
  arrowRight: ["M5 12h13.5", "M13 6l6 6-6 6"],
  swap: ["M7 4.5L3.5 8 7 11.5", "M3.5 8h13", "M17 12.5l3.5 3.5-3.5 3.5", "M20.5 16h-13"],
  menu: ["M4 7h16M4 12h16M4 17h16"],
  plus: ["M12 5v14M5 12h14"],
  trash: ["M4.5 7h15", "M10 11v6M14 11v6", "M6.5 7l.9 12a1.5 1.5 0 0 0 1.5 1.5h6.2a1.5 1.5 0 0 0 1.5-1.5l.9-12", "M9.5 7V4.5h5V7"],
  sliders: ["M4 7h9M17 7h3M4 17h3M11 17h9", "M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"],
  clock: ["M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17z", "M12 7.5V12l3 2"],
  quote: ["M9.5 7.5H6.2A1.2 1.2 0 0 0 5 8.7v3.1A1.2 1.2 0 0 0 6.2 13H9v.5c0 1.6-.9 2.6-2.5 3", "M18.5 7.5h-3.3A1.2 1.2 0 0 0 14 8.7v3.1a1.2 1.2 0 0 0 1.2 1.2H18v.5c0 1.6-.9 2.6-2.5 3"],
  pencil: ["M15.2 5.2l3.6 3.6", "M4.5 19.5l1-4.2L16.3 4.5a1.4 1.4 0 0 1 2 0l1.2 1.2a1.4 1.4 0 0 1 0 2L8.7 18.5z"],
  layers: ["M12 4l8.5 4.5L12 13 3.5 8.5z", "M3.5 12.5L12 17l8.5-4.5", "M3.5 16.5L12 21l8.5-4.5"],
  pulse: ["M3.5 12h4l2-5 4 10 2-5h5"],
  external: ["M14 4.5h5.5V10", "M19.5 4.5L11 13", "M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"],
  book: ["M5 5.5a2 2 0 0 1 2-2h11v13.5H7a2 2 0 0 0-2 2z", "M5 18.5a2 2 0 0 0 2 2h11V17"],
  shield: ["M12 3.5l7 2.8v5.2c0 4.2-3 7.9-7 9-4-1.1-7-4.8-7-9V6.3z", "M9 12l2.2 2.2L15.5 10"],
  sun: ["M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"],
  moon: ["M20 14.5A8 8 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"],
  zoomIn: ["M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z", "M20 20l-4.2-4.2", "M11 8v6M8 11h6"],
  zoomOut: ["M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z", "M20 20l-4.2-4.2", "M8 11h6"],
  rotateCw: ["M20 12a8 8 0 1 1-2.3-5.6", "M20 4.5v5h-5"],
  arrowUpDown: ["M7 4.5v15M3.5 8L7 4.5 10.5 8", "M17 19.5v-15M13.5 16L17 19.5 20.5 16"],
  chevronUp: ["M6 14.5l6-6 6 6"],
  filePlus: ["M13.5 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8.5z", "M13.5 3.5v5h5", "M12 11.5v5M9.5 14h5"],
  printer: ["M7 8.5V4h10v4.5", "M6 17H4.5A1.5 1.5 0 0 1 3 15.5v-5A1.5 1.5 0 0 1 4.5 9h15A1.5 1.5 0 0 1 21 10.5v5a1.5 1.5 0 0 1-1.5 1.5H18", "M7 13.5h10v6.5H7z"],
  grip: ["M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01"],
  code: ["M8.5 8l-4 4 4 4", "M15.5 8l4 4-4 4", "M13.5 5l-3 14"],
  layout: ["M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z", "M4 9.5h16", "M10 9.5V20"],
  eye: ["M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z", "M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"],
  eyeOff: ["M3.5 3.5l17 17", "M10.5 5.6A9.8 9.8 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3.1 3.9", "M6.5 6.6A17 17 0 0 0 2.5 12s3.5 6.5 9.5 6.5a9.8 9.8 0 0 0 4.3-1"],
  bookmark: ["M6.5 4.5h11A1.5 1.5 0 0 1 19 6v14.5l-7-4.2-7 4.2V6a1.5 1.5 0 0 1 1.5-1.5z"],
  sparkles: ["M12 3.5l1.6 4.4 4.4 1.6-4.4 1.6-1.6 4.4-1.6-4.4L6 9.5l4.4-1.6z", "M18.5 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"],
  stamp: ["M7 17h10v2.5H7z", "M9.5 17v-3.5a2.5 2.5 0 1 1 5 0V17", "M5 17h14a1.5 1.5 0 0 0 0-3H5a1.5 1.5 0 0 0 0 3z"],
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18, className, ...rest }: { name: IconName; size?: number } & Omit<SVGProps<SVGSVGElement>, "name">) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      className={className}
      {...rest}
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** Brand mark: a page with a folded corner and an indigo check — "documents, verified". */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden focusable="false">
      <rect width="32" height="32" rx="8" fill="#1c1c1c" />
      <path d="M10 7.5h8.2l4.3 4.3V23a1.5 1.5 0 0 1-1.5 1.5H10A1.5 1.5 0 0 1 8.5 23V9A1.5 1.5 0 0 1 10 7.5z" fill="#fff" />
      <path d="M18.2 7.5v3.3c0 .55.45 1 1 1h3.3" fill="#dbdbdb" />
      <path d="M11.8 17.2l2.4 2.4 4.6-5" fill="none" stroke="#4a38f5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
