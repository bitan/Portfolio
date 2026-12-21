import { useEffect, useRef, useState, forwardRef } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Project } from "@/lib/types";

export function ScatterDialProjects() {
  const { data: allProjects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: async () => {
      try {
        const res = await fetch("/api/-projects");
        if (!res.ok) throw new Error(`API error: ${res.status}`);
        return res.json();
      } catch (error) {
        console.warn("Failed to fetch projects:", error);
        return [];
      }
    },
  });

  // Take only first 5 projects
  const projects = allProjects.slice(0, 5);

  // Check for reduced motion preference
  const prefersReducedMotion = typeof window !== "undefined" 
    ? matchMedia("(prefers-reduced-motion: reduce)").matches 
    : false;

  if (prefersReducedMotion) {
    return <ReducedMotionFallback projects={projects} />;
  }

  return <AnimatedScatterDial projects={projects} />;
}

function AnimatedScatterDial({ projects }: { projects: Project[] }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cardsRef = useRef<HTMLDivElement[]>([]);
  const [scrollProgress, setScrollProgress] = useState(0);
  const currentRef = useRef(0);

  useEffect(() => {
    if (!trackRef.current || !viewRef.current || !stageRef.current) return;

    const track = trackRef.current;
    const stage = stageRef.current;
    let target = 0;
    let current = 0;
    let animationId: number;

    // Scatter positions: [x, y, scale] from screen centre - reduced scale 0.5-1.0
    const scatter: [number, number, number][] = [
      [innerWidth * -0.12, innerHeight * 0.06, 0.5],
      [innerWidth * 0.11, innerHeight * 0.22, 0.55],
      [innerWidth * -0.025, innerHeight * -0.24, 0.48],
      [innerWidth * 0.12, innerHeight * -0.16, 0.4],
      [innerWidth * 0.11, innerHeight * -0.005, 0.35],
    ];

    // Pose functions
    const poses = {
      scatter: (i: number, turn: number, p: number): [number, number, number] => {
        const [x, y, s] = scatter[i];
        const z = 1 + p * 0.3;
        return [x * z, y * z, s * z];
      },
      stack: (): [number, number, number] => [0, 0, 0.3],
      ring: (i: number, turn: number): [number, number, number] =>
        dial(i, turn, innerWidth * 0.12, 0, 0.3),
      zoom: (i: number, turn: number): [number, number, number] =>
        dial(i, turn, 200, innerHeight * 0.18, 0.5),
    };

    function dial(
      i: number,
      turn: number,
      radius: number,
      cy: number,
      scale: number
    ): [number, number, number] {
      const a = (i / projects.length) * Math.PI * 2 + turn;
      return [Math.cos(a) * radius * 1.15, cy + Math.sin(a) * radius, scale];
    }

    // Timeline - kept as specified
    const keys: [number, keyof typeof poses][] = [
      [0, "scatter"],
      [0.12, "scatter"],
      [0.17, "stack"],
      [0.23, "ring"],
      [0.34, "zoom"],
      [0.66, "zoom"],
      [0.76, "ring"],
      [0.82, "stack"],
      [0.9, "scatter"],
      [1, "scatter"],
    ];

    const ease = (t: number): number =>
      t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const lerp = (a: number, b: number, t: number): number =>
      a + (b - a) * t;

    function draw(p: number) {
      let k = 0;
      while (k < keys.length - 2 && p > keys[k + 1][0]) k++;
      const [p0, from] = keys[k];
      const [p1, to] = keys[k + 1];
      const local = (p - p0) / (p1 - p0);
      const t = ease(local);
      const turn = p * Math.PI * 4;

      cardsRef.current.forEach((el, i) => {
        if (!el) return;
        const a = poses[from](
          i,
          turn,
          from === to ? local * 0.12 : from === "scatter" ? 0.12 : 0
        );
        const b = poses[to](i, turn, from === to ? local * 0.12 : 0);
        const [x, y, s] = a.map((v, n) => lerp(v, b[n], t));
        el.style.transform = `translate(${x}px,${y}px) scale(${s})`;
        el.style.zIndex = String(Math.round(s * 100) + i);

        // Store progress for click detection
        (el as any).scrollProgress = p;
      });

      setScrollProgress(p);
    }

    function readScroll() {
      const max = track.offsetHeight - innerHeight;
      target = Math.min(1, Math.max(0, -track.getBoundingClientRect().top / max));
    }

    function resize() {
      // Scale = Math.min(innerWidth / 1400, innerHeight / 800)
      const s = Math.min(innerWidth / 1400, innerHeight / 800);
      stage.style.transform = `scale(${s})`;
      readScroll();
    }

    function loop() {
      current = lerp(current, target, 0.1);
      draw(current);
      animationId = requestAnimationFrame(loop);
    }

    window.addEventListener("scroll", readScroll, { passive: true });
    window.addEventListener("resize", resize);

    resize();
    loop();

    return () => {
      window.removeEventListener("scroll", readScroll);
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(animationId);
    };
  }, [projects.length]);

  const isDialOpen = scrollProgress >= 0.34 && scrollProgress <= 0.66;

  return (
    <section className="scatter-dial-section">
      <div ref={trackRef} className="scatter-dial-track">
        <div ref={viewRef} className="scatter-dial-view">
          <div ref={stageRef} className="scatter-dial-stage">
            {projects.map((project, i) => (
              <ScatterCard
                key={project.slug}
                project={project}
                ref={(el) => {
                  if (el) cardsRef.current[i] = el;
                }}
                isClickable={isDialOpen}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

const ScatterCard = forwardRef<
  HTMLDivElement,
  { project: Project; isClickable: boolean }
>(({ project, isClickable }, ref) => {
  const [showTooltip, setShowTooltip] = useState(false);

  const handleClick = (e: React.MouseEvent) => {
    if (!isClickable) return;
    e.preventDefault();
    window.location.href = `/projects/${project.slug}`;
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isClickable) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      window.location.href = `/projects/${project.slug}`;
    }
  };

  return (
    <div
      ref={ref}
      className="scatter-dial-card"
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
      tabIndex={isClickable ? 0 : -1}
      role="button"
      aria-label={`${project.t} - ${project.d}`}
      style={{
        cursor: isClickable ? "pointer" : "default",
        opacity: isClickable ? 1 : 0.6,
      }}
    >
      {project.mediaUrl ? (
        project.mediaType === "video" ? (
          <video
            src={project.mediaUrl}
            muted
            loop
            autoPlay
            playsInline
            className="scatter-dial-media"
          />
        ) : (
          <img
            src={project.mediaUrl}
            alt={project.t}
            className="scatter-dial-media"
            loading="lazy"
          />
        )
      ) : (
        <div className="scatter-dial-placeholder">{project.n}</div>
      )}

      {showTooltip && isClickable && (
        <div className="scatter-dial-tooltip">
          <h3 className="scatter-dial-tooltip-title">{project.t}</h3>
          <p className="scatter-dial-tooltip-desc">{project.d}</p>
        </div>
      )}
    </div>
  );
});

ScatterCard.displayName = "ScatterCard";

function ReducedMotionFallback({ projects }: { projects: Project[] }) {
  return (
    <section className="scatter-dial-fallback-section">
      <div className="max-w-6xl mx-auto px-6 py-20">
        <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-12">
          Selected Work
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {projects.map((project) => (
            <a
              key={project.slug}
              href={`/projects/${project.slug}`}
              className="scatter-dial-fallback-card group"
            >
              {project.mediaUrl ? (
                project.mediaType === "video" ? (
                  <video
                    src={project.mediaUrl}
                    className="w-full h-48 object-cover rounded-lg"
                  />
                ) : (
                  <img
                    src={project.mediaUrl}
                    alt={project.t}
                    className="w-full h-48 object-cover rounded-lg group-hover:opacity-80 transition-opacity"
                    loading="lazy"
                  />
                )
              ) : (
                <div className="w-full h-48 bg-foreground/10 rounded-lg flex items-center justify-center group-hover:bg-foreground/20 transition-colors">
                  <span className="text-muted-foreground">{project.n}</span>
                </div>
              )}
              <h3 className="mt-3 font-semibold text-lg group-hover:text-blue-500 transition-colors">
                {project.t}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground line-clamp-2">
                {project.d}
              </p>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
