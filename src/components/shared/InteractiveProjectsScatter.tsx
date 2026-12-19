import { useState, useRef, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import type { Project } from "@/lib/types";
import { ExternalLink, Github } from "lucide-react";

interface InteractiveProjectsScatterProps {
  projects: Project[];
  maxProjects?: number;
}

// Scatter positions (loose scatter around center)
const scatterPositions = [
  [-330, 60, 1.55],
  [300, 210, 1.7],
  [-60, -230, 1.45],
  [320, -150, 0.95],
  [300, -5, 0.65],
  [-460, -240, 1.0],
  [500, 230, 0.9],
  [-200, 330, 1.1],
];

// Pose generators
const poses = {
  scatter: (i: number, turn: number, p: number) => {
    const [x, y, s] = scatterPositions[i] || [0, 0, 1];
    const z = 1 + p * 0.6;
    return [x * z, y * z, s * z];
  },
  stack: () => [0, 0, 0.75],
  ring: (i: number, turn: number) => dial(i, turn, 190, 0, 0.42),
  zoom: (i: number, turn: number) => dial(i, turn, 370, 330, 0.9),
};

function dial(
  i: number,
  turn: number,
  radius: number,
  cy: number,
  scale: number
) {
  const a = (i / 8) * Math.PI * 2 + turn;
  return [Math.cos(a) * radius * 1.15, cy + Math.sin(a) * radius, scale];
}

// Easing function
const ease = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// Timeline: [scroll progress, pose]
const keys: Array<[number, keyof typeof poses]> = [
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

export function InteractiveProjectsScatter({
  projects,
  maxProjects = 8,
}: InteractiveProjectsScatterProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [transform, setTransform] = useState(1);

  const displayProjects = projects.slice(0, maxProjects);

  // Animation loop
  useEffect(() => {
    let currentProgress = 0;
    const targetRef = { target: 0 };

    const handleScroll = () => {
      if (!containerRef.current) return;

      const rect = containerRef.current.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const totalScrollHeight = 700; // viewport heights to fully animate

      // Calculate scroll progress for this element
      const topOffset = rect.top;
      const elementHeight = rect.height;

      // Scroll progress: 0 when element is at bottom, 1 when it's at top
      const progress = Math.min(
        1,
        Math.max(0, 1 - (topOffset + elementHeight / 2) / (viewportHeight / 2))
      );

      targetRef.target = progress;
    };

    const draw = () => {
      // Smooth animation
      currentProgress = lerp(currentProgress, targetRef.target, 0.1);
      setScrollProgress(currentProgress);
    };

    const loop = () => {
      draw();
      requestAnimationFrame(loop);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", () => {
      if (!stageRef.current) return;
      const scale = Math.min(
        window.innerWidth / 1280,
        window.innerHeight / 720
      );
      setTransform(scale);
    });

    const rafl = requestAnimationFrame(loop);

    // Initial setup
    handleScroll();
    const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    setTransform(scale);

    return () => {
      window.removeEventListener("scroll", handleScroll);
      cancelAnimationFrame(rafl);
    };
  }, []);

  return (
    <div className="w-full">
      <div
        ref={containerRef}
        className="relative w-full h-[500px] md:h-[600px] rounded-2xl border border-foreground/10 bg-foreground/[0.02] overflow-hidden"
      >
        {/* Animated stage */}
        <div
          ref={stageRef}
          className="absolute inset-0 flex items-center justify-center"
          style={{
            transform: `scale(${transform})`,
            transformOrigin: "center",
          }}
        >
          {displayProjects.map((p, idx) => {
            // Get current pose positions
            let keyIndex = 0;
            while (
              keyIndex < keys.length - 2 &&
              scrollProgress > keys[keyIndex + 1][0]
            ) {
              keyIndex++;
            }

            const [p0, fromPose] = keys[keyIndex];
            const [p1, toPose] = keys[keyIndex + 1];
            const local = (scrollProgress - p0) / (p1 - p0);
            const eased = ease(local);

            const turn = scrollProgress * Math.PI * 4;

            // Calculate from and to positions
            const fromFn = poses[fromPose];
            const toFn = poses[toPose];

            const fromPos = fromFn(
              idx,
              turn,
              fromPose === toPose ? local * 0.12 : fromPose === "scatter" ? 0.12 : 0
            );
            const toPos = toFn(
              idx,
              turn,
              fromPose === toPose ? local * 0.12 : 0
            );

            const [x, y, s] = fromPos.map((v, n) =>
              lerp(v, toPos[n], eased)
            );
            const zIndex = Math.round(s * 100) + idx;

            const isHovered = hoveredId === p.slug;

            return (
              <div
                key={p.slug}
                className="absolute transition-all duration-300"
                style={{
                  transform: `translate(${x}px, ${y}px) scale(${s})`,
                  zIndex,
                  left: "-160px",
                  top: "-90px",
                }}
                onMouseEnter={() => setHoveredId(p.slug)}
                onMouseLeave={() => setHoveredId(null)}
              >
                {/* Project card */}
                <div
                  className={`relative w-80 cursor-pointer transition-all duration-300 ${
                    isHovered ? "z-20 scale-110" : "z-auto"
                  }`}
                >
                  <Link
                    to="/projects/$slug"
                    params={{ slug: p.slug }}
                    className="block group"
                  >
                    {/* Thumbnail */}
                    <div className="relative w-80 h-48 rounded-lg overflow-hidden border border-foreground/10 group-hover:border-blue-500/50 transition-colors bg-foreground/5">
                      <img
                        src={
                          p.mediaUrl ||
                          `https://opengraph.githubassets.com/1/bitan/${p.url
                            .split("/")
                            .pop()}`
                        }
                        alt={p.t}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                    </div>

                    {/* Info on hover */}
                    <div
                      className={`absolute -bottom-32 left-0 right-0 w-80 p-4 rounded-lg bg-background border border-foreground/20 shadow-lg transition-all duration-300 z-30 ${
                        isHovered
                          ? "opacity-100 translate-y-0"
                          : "opacity-0 translate-y-2 pointer-events-none"
                      }`}
                    >
                      <h3 className="font-bold text-sm line-clamp-2 mb-1">
                        {p.t}
                      </h3>
                      <p className="text-xs text-muted-foreground line-clamp-2 mb-2">
                        {p.d}
                      </p>

                      {/* Tags */}
                      <div className="flex flex-wrap gap-1 mb-3">
                        {p.tags.slice(0, 2).map((tag) => (
                          <span
                            key={tag}
                            className="text-[9px] font-mono bg-blue-500/10 text-blue-400 px-1.5 py-0.5 rounded"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>

                      {/* Links */}
                      <div className="flex gap-2">
                        {p.url && (
                          <a
                            href={p.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center gap-1 text-xs text-blue-500 hover:text-blue-400 transition-colors"
                          >
                            <Github size={12} />
                            Code
                          </a>
                        )}
                        {p.live && (
                          <a
                            href={p.live}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center gap-1 text-xs text-blue-500 hover:text-blue-400 transition-colors"
                          >
                            <ExternalLink size={12} />
                            Live
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Title below thumbnail */}
                    <div className="mt-3">
                      <div className="flex items-start justify-between mb-1">
                        <span className="font-mono text-xs text-muted-foreground">
                          {p.n}
                        </span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {p.y}
                        </span>
                      </div>
                      <h4 className="font-semibold text-xs line-clamp-2 group-hover:text-blue-500 transition-colors">
                        {p.t}
                      </h4>
                    </div>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>

        {/* Legend */}
        <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-xs text-muted-foreground">
          <p>Scroll to animate • Hover for details</p>
          <div className="flex gap-3">
            <span className="font-mono">{displayProjects.length} projects</span>
          </div>
        </div>
      </div>
    </div>
  );
}
