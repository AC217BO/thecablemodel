"use client";

import { useState, useEffect, useRef } from "react";

type Relationship = { a_id: string; b_id: string };

export default function CableCanvas({
  initialRows,
}: {
  initialRows: Relationship[];
}) {
  const [view, setView] = useState({ x: 0, y: 0, zoom: 1 });
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const entities = Array.from(
    new Set(initialRows.flatMap((r) => [r.a_id, r.b_id]))
  );

  // Infinite zoom anchored at the cursor
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    function handleWheel(e: WheelEvent) {
      e.preventDefault();
      const cx = e.clientX - window.innerWidth / 2;
      const cy = e.clientY - window.innerHeight / 2;
      const factor = e.deltaY < 0 ? 1.08 : 1 / 1.08;

      setView((v) => {
        const zoom = v.zoom * factor;
        return {
          x: cx - ((cx - v.x) / v.zoom) * zoom,
          y: cy - ((cy - v.y) / v.zoom) * zoom,
          zoom,
        };
      });
    }

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, []);

  return (
    <main
      ref={containerRef}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        dragging.current = true;
      }}
      onPointerMove={(e) => {
        if (!dragging.current) return;
        setView((v) => ({ ...v, x: v.x + e.movementX, y: v.y + e.movementY }));
      }}
      onPointerUp={() => {
        dragging.current = false;
      }}
      className="flex h-screen w-screen items-center justify-center overflow-hidden bg-[#f7f7f5] select-none touch-none"
    >
      <div
        style={{
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`,
        }}
        className="pointer-events-none flex items-center justify-center gap-6"
      >
        {entities.map((id) => (
          <div
            key={id}
            className="flex h-[120px] w-[120px] items-center justify-center rounded-full border border-[#1a1a1a]"
          >
            <span className="text-[14px] text-[#1a1a1a]">{id}</span>
          </div>
        ))}
      </div>
    </main>
  );
}
