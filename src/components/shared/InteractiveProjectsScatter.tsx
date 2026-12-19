import { useState, useRef, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import type { Project } from "@/lib/types";
import { ExternalLink, Github } from "lucide-react";

interface InteractiveProjectsScatterProps {
  projects: Project[];
  maxProjects?: number;
}

export function InteractiveProjectsScatter({ projects, maxProjects = 6 }: InteractiveProjectsScatterProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});

  const displayProjects = projects.slice(0, maxProjects);

  // Generate random positions on mount
  useEffect(() => {
    const newPositions: Record<string, { x: number; y: number }> = {};
    displayProjects.forEach((p) => {
      const angle = (Math.random() * 360 * Math.PI) / 180;
      const radius = 40 + Math.random() * 100;
      newPositions[p.slug] = {
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
      };
    });
    setPositions(newPositions);
  }, [displayProjects.length]);

  return (
    <div className="w-full">
      <div
        ref={containerRef}
        className="relative w-full h-[500px] md:h-[600px] rounded-2xl border border-foreground/10 bg-foreground/[0.02] overflow-hidden"
      >
        {/* Center point */}
        <div className="absolute top-1/2 left-1/2 w-1 h-1 bg-blue-500 rounded-full -translate-x-1/2 -translate-y-1/2 z-10" />

        {/* Projects grid */}
        <div className="absolute inset-0 flex items-center justify-center">
          {displayProjects.map((p, idx) => {
            const pos = positions[p.slug] || { x: 0, y: 0 };
            const isHovered = hoveredId === p.slug;

            return (
              <div
                key={p.slug}
                className="absolute transition-all duration-500 ease-out"
                style={{
                  transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))`,
                }}
                onMouseEnter={() => setHoveredId(p.slug)}
                onMouseLeave={() => setHoveredId(null)}
              >
                {/* Project card */}
                <div
                  className={`relative w-40 md:w-48 cursor-pointer transition-all duration-300 ${
                    isHovered ? "z-20 scale-110" : "z-auto"
                  }`}
                >
                  <Link
                    to="/projects/$slug"
                    params={{ slug: p.slug }}
                    className="block group"
                  >
                    {/* Thumbnail */}
                    <div className="relative w-full aspect-video rounded-lg overflow-hidden border border-foreground/10 group-hover:border-blue-500/50 transition-colors bg-foreground/5">
                      <img
                        src={p.mediaUrl || `https://opengraph.githubassets.com/1/bitan/${p.url.split("/").pop()}`}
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
                      className={`absolute -bottom-32 left-0 right-0 w-40 md:w-48 p-4 rounded-lg bg-background border border-foreground/20 shadow-lg transition-all duration-300 z-30 ${
                        isHovered
                          ? "opacity-100 translate-y-0"
                          : "opacity-0 translate-y-2 pointer-events-none"
                      }`}
                    >
                      <h3 className="font-bold text-sm line-clamp-2 mb-1">{p.t}</h3>
                      <p className="text-xs text-muted-foreground line-clamp-2 mb-2">{p.d}</p>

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
                        <span className="font-mono text-xs text-muted-foreground">{p.n}</span>
                        <span className="font-mono text-xs text-muted-foreground">{p.y}</span>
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
          <p>Hover over projects to see details</p>
          <div className="flex gap-3">
            <span className="font-mono">{displayProjects.length} projects</span>
          </div>
        </div>
      </div>
    </div>
  );
}
