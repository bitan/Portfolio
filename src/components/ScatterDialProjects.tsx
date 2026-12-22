"use client"; // needed in Next.js; harmless in plain React
import { useEffect, useRef, useState } from "react";
import type { Project } from "@/lib/types";

/**
 * <ScatterDialProjects items={projects} />
 * Scroll-driven: scatter -> stack -> ring -> large dial -> ring -> stack -> scatter.
 * Everything is drawn in a 1400x800 design space that is scaled to fit its box,
 * and the sticky stage clips anything that leaves it.
 * 
 * To adjust animation timing, modify the KEYS array.
 * To adjust animation length (track height), change the trackHeight value in CSS.
 */

const W = 1400, H = 800;          // design space
const CARD_W = 420, CARD_H = 260; // card size before pose scale (16:10)

// [x, y, scale] from the centre of the stage. Cycled if you have more than 8 items.
const SCATTER = [
  [-280,  50, 1.0], [ 270, 140, 1.0], [ -30,-170, .9], [ 300,-110, .65],
  [ 90,   15, .5],  [-380,-160, .7],  [ 420,   8, .6], [-160, 220, .75],
];

const PLACEHOLDERS = ["#6b3fa0","#1b1464","#e8558f","#2b2b2b","#7a1f1f","#2f6fed","#0e8f76","#b8860b"];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function dial(i: number, n: number, turn: number, radius: number, cy: number, scale: number) {
  const a = (i / n) * Math.PI * 2 + turn;
  return [Math.cos(a) * radius * 1.15, cy + Math.sin(a) * radius, scale];
}

const POSES = {
  scatter: (i: number, n: number, turn: number, drift: number) => {
    const [x, y, s] = SCATTER[i % SCATTER.length];
    const z = 1 + drift;
    return [x * z, y * z, s * Math.min(z, 1.15)];
  },
  stack: () => [0, 0, .55],
  ring:  (i: number, n: number, turn: number) => dial(i, n, turn, 120, 0, .35),
  zoom:  (i: number, n: number, turn: number) => dial(i, n, turn, 240, 180, .6),
};

// [scroll progress, pose]
// Adjust these values to change animation timing
const KEYS = [
  [0, "scatter"], [.12, "scatter"], [.17, "stack"], [.23, "ring"], [.34, "zoom"],
  [.66, "zoom"], [.76, "ring"], [.82, "stack"], [.90, "scatter"], [1, "scatter"],
] as const;

const OPEN_FROM = .34, OPEN_TO = .66; // cards are clickable only in this range

// Scoped CSS with scatter-dial- namespace
// Adjust trackHeight value (600vh) to control animation duration
const CSS = `
.scatter-dial-track{position:relative;height:600vh}
.scatter-dial-view{position:sticky;top:0;height:100vh;height:100svh;overflow:hidden;
  overflow:clip;isolation:isolate;background:var(--scatter-dial-bg,transparent)}
.scatter-dial-stage{position:absolute;left:50%;top:50%;width:0;height:0}
.scatter-dial-card{position:absolute;left:${-CARD_W / 2}px;top:${-CARD_H / 2}px;
  width:${CARD_W}px;height:${CARD_H}px;border-radius:10px;overflow:hidden;
  display:block;background:var(--foreground,#222);color:var(--foreground,#fff);text-decoration:none;
  box-shadow:0 0 0 1px var(--foreground,.5),0 14px 34px #0009;
  will-change:transform;pointer-events:none;cursor:pointer;
  transition:box-shadow 0.2s ease-out}
.scatter-dial-card:focus-visible{outline:2px solid var(--blue-500,#3b82f6);outline-offset:-2px}
.scatter-dial-view[data-open="true"] .scatter-dial-card{pointer-events:auto}
.scatter-dial-card img,.scatter-dial-card video{width:100%;height:100%;display:block;
  object-fit:cover;object-position:top center}
.scatter-dial-card-label{position:absolute;inset:0;padding:16px;
  background:linear-gradient(180deg,rgba(0,0,0,0) 0%,rgba(0,0,0,0.3) 50%,rgba(0,0,0,0.9) 100%);
  display:flex;flex-direction:column;justify-content:flex-end;
  opacity:0;transition:opacity 0.3s ease-out}
.scatter-dial-view[data-open="true"] .scatter-dial-card:hover .scatter-dial-card-label{opacity:1}
.scatter-dial-card-title{font:700 16px system-ui;line-height:1.2;margin:0;
  color:var(--foreground,#fff)}
.scatter-dial-card-desc{font:400 13px system-ui;line-height:1.4;margin:6px 0 0 0;
  color:rgba(255,255,255,0.9);display:-webkit-box;-webkit-line-clamp:3;
  -webkit-box-orient:vertical;overflow:hidden}
.scatter-dial-grid{display:grid;gap:16px;padding:24px;
  grid-template-columns:repeat(auto-fill,minmax(240px,1fr))}
.scatter-dial-grid .scatter-dial-card{position:relative;left:0;top:0;width:100%;height:auto;
  aspect-ratio:16/10;pointer-events:auto;cursor:pointer}
`;

function Media({ item }: { item: { src?: string; title?: string } }) {
  if (!item.src) return null;
  return /\.(mp4|webm)$/i.test(item.src)
    ? <video src={item.src} muted loop playsInline />
    : <img src={item.src} alt={item.title || "Project"} loading="lazy" draggable={false} />;
}

interface ScatterDialItem {
  src?: string;
  title?: string;
  description?: string;
  href?: string;
}

export default function ScatterDialProjects({ items = [] }: { items: ScatterDialItem[] }) {
  const track = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  useEffect(() => {
    if (reduced || !items.length) return;
    const n = items.length;
    let target = 0, current = 0, raf: number, open = false;

    const readScroll = () => {
      if (!track.current || !view.current) return;
      const r = track.current.getBoundingClientRect();
      const max = track.current.offsetHeight - view.current.clientHeight;
      target = clamp(-r.top / max);
    };

    const resize = () => {
      if (!view.current || !stage.current) return;
      const { clientWidth: w, clientHeight: h } = view.current;
      // fit the whole design space inside the stage
      stage.current.style.transform = `scale(${Math.min(w / W, h / H)})`;
      readScroll();
    };

    const draw = (p: number) => {
      let k = 0;
      while (k < KEYS.length - 2 && p > KEYS[k + 1][0]) k++;
      const [p0, from] = KEYS[k];
      const [p1, to] = KEYS[k + 1];
      const local = (p - p0) / (p1 - p0);
      const t = ease(local);
      const turn = p * Math.PI * 4;
      const driftA = from === "scatter" ? (to === "scatter" ? local * .1 : .1) : 0;
      const driftB = to === "scatter" ? (from === "scatter" ? local * .1 : 0) : 0;

      cardRefs.current.forEach((el, i) => {
        if (!el) return;
        const a = (POSES as any)[from](i, n, turn, driftA);
        const b = (POSES as any)[to](i, n, turn, driftB);
        const [x, y, s] = a.map((v: number, j: number) => lerp(v, b[j], t));
        el.style.transform = `translate3d(${x}px,${y}px,0) scale(${s})`;
        el.style.zIndex = String(Math.round(s * 100) + i);
      });

      const isOpen = p > OPEN_FROM && p < OPEN_TO;
      if (isOpen !== open) {
        open = isOpen;
        if (view.current) view.current.dataset.open = String(isOpen);
      }
    };

    const loop = () => {
      current = lerp(current, target, .1);
      draw(current);
      raf = requestAnimationFrame(loop);
    };

    resize();
    addEventListener("scroll", readScroll, { passive: true });
    addEventListener("resize", resize);
    loop();

    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("scroll", readScroll);
      removeEventListener("resize", resize);
    };
  }, [items, reduced]);

  const Card = ({ item, i, setRef }: { item: ScatterDialItem; i: number; setRef?: (el: HTMLElement | null) => void }) => {
    const href = item.href || `/projects/${i}`;
    const Tag = item.href ? "a" : "div";
    const isClickable = item.href !== undefined;

    return (
      <Tag
        className="scatter-dial-card"
        href={href}
        ref={setRef}
        key={i}
        aria-label={item.title}
        tabIndex={isClickable ? 0 : -1}
        style={item.src ? undefined : {
          background: PLACEHOLDERS[i % PLACEHOLDERS.length],
          display: "grid",
          placeItems: "center",
          font: "700 28px system-ui",
        }}
      >
        <Media item={item} />
        {item.title && (
          <div className="scatter-dial-card-label">
            <p className="scatter-dial-card-title">{item.title}</p>
            {item.description && <p className="scatter-dial-card-desc">{item.description}</p>}
          </div>
        )}
      </Tag>
    );
  };

  // Reduced motion: simple static grid
  if (reduced) {
    return (
      <section aria-label="Selected work" className="scatter-dial-reduced-motion">
        <style>{CSS}</style>
        <div className="scatter-dial-grid">
          {items.map((it, i) => (
            <Card key={i} item={it} i={i} />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section
      ref={track}
      className="scatter-dial-track"
      aria-label="Selected work"
    >
      <style>{CSS}</style>
      <div ref={view} className="scatter-dial-view" data-open="false">
        <div ref={stage} className="scatter-dial-stage">
          {items.map((it, i) => (
            <Card
              key={i}
              item={it}
              i={i}
              setRef={(el) => {
                cardRefs.current[i] = el;
              }}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
