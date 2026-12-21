import { useState, useEffect, useRef } from "react";
import type { Project } from "@/lib/types";

interface ScatterDialProjectsProps {
  projects: Project[];
}

export function ScatterDialProjects({ projects }: ScatterDialProjectsProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollProgress, setScrollProgress] = useState(0);

  // Convert projects to media array (use mediaUrl or placeholder color)
  const media = projects.slice(0, 8).map(p => ({
    url: p.mediaUrl || "",
    slug: p.slug,
    title: p.t,
    description: p.d,
  }));

  useEffect(() => {
    const handleScroll = () => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      
      // Calculate scroll progress: 0 when section enters, 1 when section leaves
      const progress = Math.max(0, Math.min(1, (viewportHeight - rect.top) / (viewportHeight + rect.height)));
      setScrollProgress(progress);
    };

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Animation stages (0-1 normalized)
  const stages = [
    { start: 0.0, end: 0.2, name: "scatter" },
    { start: 0.2, end: 0.35, name: "collapse" },
    { start: 0.35, end: 0.5, name: "burst" },
    { start: 0.5, end: 0.7, name: "dial" },
    { start: 0.7, end: 1.0, name: "shrink" },
  ];

  const getStage = () => {
    for (const stage of stages) {
      if (scrollProgress >= stage.start && scrollProgress <= stage.end) {
        const stageProgress = (scrollProgress - stage.start) / (stage.end - stage.start);
        return { name: stage.name, progress: stageProgress };
      }
    }
    return { name: "scatter", progress: 0 };
  };

  const stage = getStage();

  // Position calculation based on stage
  const getPosition = (index: number, total: number) => {
    const angle = (index / total) * Math.PI * 2;
    const radius = 300;

    switch (stage.name) {
      case "scatter": {
        // Random scattered positions
        const seed = Math.sin(index * 12.9898) * 43758.5453;
        const x = (seed - Math.floor(seed)) * 800 - 400;
        const y = Math.sin(index * 78.233 + seed) * 400 - 200;
        return { x, y, scale: 1, opacity: 1, rotation: (seed * 360) % 360 };
      }

      case "collapse": {
        // Move towards center
        const seed = Math.sin(index * 12.9898) * 43758.5453;
        const startX = (seed - Math.floor(seed)) * 800 - 400;
        const startY = Math.sin(index * 78.233 + seed) * 400 - 200;
        const x = startX * (1 - stage.progress);
        const y = startY * (1 - stage.progress);
        return { x, y, scale: 1 - stage.progress * 0.5, opacity: 1, rotation: 0 };
      }

      case "burst": {
        // Explode outward
        const x = Math.cos(angle) * radius * stage.progress;
        const y = Math.sin(angle) * radius * stage.progress;
        return {
          x,
          y,
          scale: 0.5 + stage.progress * 0.5,
          opacity: 1,
          rotation: (angle * 180) / Math.PI,
        };
      }

      case "dial": {
        // Grow into large dial
        const scale = 0.5 + stage.progress;
        const x = Math.cos(angle) * radius * (1 + stage.progress);
        const y = Math.sin(angle) * radius * (1 + stage.progress);
        return {
          x,
          y,
          scale,
          opacity: 1,
          rotation: (angle * 180) / Math.PI + scrollProgress * 360,
        };
      }

      case "shrink": {
        // Shrink and stack
        const x = Math.cos(angle) * radius * (2 - stage.progress);
        const y = Math.sin(angle) * radius * (2 - stage.progress);
        return {
          x,
          y,
          scale: 1.5 - stage.progress * 0.5,
          opacity: 1 - stage.progress * 0.3,
          rotation: (angle * 180) / Math.PI,
        };
      }

      default:
        return { x: 0, y: 0, scale: 1, opacity: 1, rotation: 0 };
    }
  };

  const colors = ["bg-red-500", "bg-blue-500", "bg-green-500", "bg-yellow-500", "bg-purple-500", "bg-pink-500", "bg-indigo-500", "bg-cyan-500"];

  return (
    <div ref={containerRef} className="relative w-full" style={{ height: "700vh" }}>
      {/* Fixed viewport for animation */}
      <div className="fixed inset-0 flex items-center justify-center overflow-hidden bg-background pointer-events-none">
        <div className="relative w-full h-full flex items-center justify-center">
          {/* Cards */}
          {media.map((item, index) => {
            const pos = getPosition(index, media.length);
            const bgColor = colors[index % colors.length];

            return (
              <div
                key={item.slug}
                className="absolute group cursor-pointer"
                style={{
                  transform: `translate(${pos.x}px, ${pos.y}px) scale(${pos.scale}) rotate(${pos.rotation}deg)`,
                  opacity: pos.opacity,
                  transition: "none",
                  width: "150px",
                  height: "120px",
                }}
              >
                <div className={`w-full h-full rounded-lg overflow-hidden border border-foreground/20 relative shadow-lg`}>
                  {item.url ? (
                    <>
                      <img
                        src={item.url}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-3">
                        <p className="text-white text-xs font-semibold truncate">{item.title}</p>
                        <p className="text-white/70 text-[10px] line-clamp-2">{item.description}</p>
                      </div>
                    </>
                  ) : (
                    <div className={`w-full h-full ${bgColor} flex items-center justify-center`}>
                      <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-3">
                        <p className="text-white text-xs font-semibold truncate">{item.title}</p>
                        <p className="text-white/70 text-[10px] line-clamp-2">{item.description}</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
