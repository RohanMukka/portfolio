import React, { useEffect, useRef } from "react";
import { onMotionPaused } from "../../lib/motion";
import { HIGH, WIDE, aim, mount, play, setTyping, settle } from "./mailbox";
import { signals } from "./signals";

// The drawing of the mailbox; mailbox.ts moves it. Two halves: the back of
// the box stands on the page, and the door and whatever flies are above
// Runner's layer (z 40, RunnerLayer.tsx), so he sits between them.
// Decoration only: its clicks are a joke, and assistive tech never meets it.

const ARCH = "M27 98V56a48 48 0 0 1 96 0v42Z";
/** The opening, and the door that fills it. */
const OPENING = "M34 97V57a41 41 0 0 1 82 0v40Z";

const Mailbox = () => {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current!;
    const part = (name: string) => el.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
    const off = mount({ root: el, box: part("box"), door: part("door"), flash: part("flash"), flag: part("flag"), copy: part("copy"), sheet: part("sheet"), plane: part("plane") });
    Object.assign(signals, { play, setTyping, aim });
    const offMotion = onMotionPaused(settle);
    return () => {
      off();
      offMotion();
    };
  }, []);

  // As tall as Runner needs it to be (runnerHeight in runner/director.ts).
  // Placed without a transform, which would lock the door in under his layer.
  const wide = `${WIDE / 100} * clamp(88px, 12.05vh, 115px)`;
  const size: React.CSSProperties = { width: `calc(${wide})`, left: `calc(50% - 58px - ${wide} / 2)`, aspectRatio: `${WIDE} / ${HIGH}` };
  return (
    <div ref={root} data-mailbox aria-hidden="true" onClick={() => play("knock")} className="hidden lg:block absolute bottom-5 select-none" style={size}>
      <div data-part="box" className="absolute inset-0 origin-bottom">
        <svg viewBox={`0 0 ${WIDE} ${HIGH}`} className="absolute inset-0 w-full h-full overflow-visible">
          <defs>
            <linearGradient id="mb-shell" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#7d92ff" />
              <stop offset="0.35" stopColor="#4a5ee0" />
              <stop offset="1" stopColor="#2a3596" />
            </linearGradient>
            <linearGradient id="mb-inside" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#070a1d" />
              <stop offset="1" stopColor="#1c2560" />
            </linearGradient>
            <linearGradient id="mb-post" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#c9cbe0" />
              <stop offset="0.4" stopColor="#ffffff" />
              <stop offset="1" stopColor="#8f93b8" />
            </linearGradient>
            <linearGradient id="mb-flag" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ff9a4d" />
              <stop offset="1" stopColor="#e85a0c" />
            </linearGradient>
            <radialGradient id="mb-floor">
              <stop offset="0" stopColor="#4a5ee0" stopOpacity="0.5" />
              <stop offset="1" stopColor="#4a5ee0" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="75" cy="152" rx="56" ry="7" fill="url(#mb-floor)" />
          <rect x="67" y="98" width="16" height="54" rx="3" fill="url(#mb-post)" />
          <rect x="67" y="98" width="16" height="9" fill="#0b0f2c" opacity="0.35" />
          {/* The flag turns on its pin, at the box's right side. */}
          <g data-part="flag" style={{ transformOrigin: "127px 72px", transform: "scaleY(-1)" }}>
            <rect x="124.5" y="34" width="5" height="40" rx="2.5" fill="#a9b0dc" />
            <path d="M129 34h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-16Z" fill="url(#mb-flag)" />
          </g>
          <path d={ARCH} fill="url(#mb-shell)" />
          <path d="M31 90V56a44 44 0 0 1 34-42.6" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="2.4" strokeLinecap="round" />
          <path d={OPENING} fill="url(#mb-inside)" />
          <path d="M34 97V57a41 41 0 0 1 82 0" fill="none" stroke="#050816" strokeOpacity="0.6" strokeWidth="3" />
          <rect x="24" y="95" width="102" height="6" rx="3" fill="#5f74f2" />
          <circle cx="127" cy="72" r="4" fill="#a9b0dc" />
        </svg>
      </div>

      <div data-part="hinge" className="absolute inset-0 pointer-events-none" style={{ zIndex: 41 }}>
        <div data-part="door" className="absolute inset-0" style={{ transformOrigin: `50% ${(97 / HIGH) * 100}%` }}>
          <svg viewBox={`0 0 ${WIDE} ${HIGH}`} className="w-full h-full overflow-visible">
            <clipPath id="mb-door">
              <path d={OPENING} />
            </clipPath>
            <path d={OPENING} fill="url(#mb-shell)" />
            <g clipPath="url(#mb-door)">
              <g data-part="flash" style={{ opacity: 0 }}>
                <rect x="55" y="10" width="40" height="92" fill="#dff0ff" opacity="0.35" />
                <rect x="70" y="10" width="10" height="92" fill="#fff" />
              </g>
            </g>
            <path d="M38 95V57a37 37 0 0 1 74 0v38Z" fill="none" stroke="#fff" strokeOpacity="0.28" strokeWidth="1.6" />
            <rect x="66" y="31" width="18" height="6" rx="3" fill="#eceaf4" />
          </svg>
        </div>
      </div>

      <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 42 }}>
        <div className="absolute overflow-hidden" style={{ left: "24%", right: "24%", top: 0, height: `${(97 / HIGH) * 100}%` }}>
          <svg data-part="copy" viewBox="0 0 48 58" className="absolute left-1/2 bottom-0 w-[58%] -ml-[29%]" style={{ visibility: "hidden" }}>
            <Paper />
            <circle cx="24" cy="29" r="6" fill="none" stroke="#3447c9" strokeWidth="3" />
            <path d="M30 22v9a5 5 0 0 0 9-2 15 15 0 1 0-6 12" fill="none" stroke="#3447c9" strokeWidth="3" strokeLinecap="round" />
          </svg>
        </div>
        <svg data-part="sheet" viewBox="0 0 48 58" className="absolute left-0 top-0 w-[27%]" style={{ display: "none" }}>
          <Paper />
          <path d="M9 12h18" stroke="#f26a16" strokeWidth="4" strokeLinecap="round" />
          <path d="M9 22h30M9 29h30M9 36h24M9 43h28" stroke="#3447c9" strokeOpacity="0.55" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
        <svg data-part="plane" viewBox="0 0 24 24" className="absolute left-0 top-0 w-[23%] overflow-visible" style={{ display: "none" }}>
          <path d="M22 2 2.5 9.3l8.3 3.9Z" fill="#ffffff" />
          <path d="M22 2 10.8 13.2l3.9 8.3Z" fill="#c7cdf5" />
          <path d="M22 2 2.5 9.3l8.3 3.9 3.9 8.3ZM22 2 10.8 13.2" fill="none" stroke="#3447c9" strokeWidth="0.9" strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  );
};

const Paper = () => <path d="M3 1h42a2 2 0 0 1 2 2v52a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2Z" fill="#fdfdff" stroke="#c7cdf5" strokeWidth="1.5" />;

export default Mailbox;
