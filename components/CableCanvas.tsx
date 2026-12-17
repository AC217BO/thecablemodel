"use client";

import { useState, useEffect, useRef } from "react";

type Relationship = { a_id: string; b_id: string };

const BASE_SIZE = 120;
const BASE_GAP = 24;

export default function CableCanvas({
  initialRows,
}: {
  initialRows: Relationship[];
}) {
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [panStart, setPanStart] = useState<{
    x: number;
    y: number;
    originX: number;
    originY: number;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);

  // Deduplicated list of all entities from the relationships table
  const entities = Array.from(
    new Set(initialRows.flatMap((r) => [r.a_id, r.b_id]))
  );

  // Infinite zoom anchored at the cursor (prevents browser zoom & scrollbars)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    function handleWheel(e: WheelEvent) {
      e.preventDefault();
      const cx = e.clientX - window.innerWidth / 2;
      const cy = e.clientY - window.innerHeight / 2;
      const factor = e.deltaY < 0 ? 1.08 : 1 / 1.08;

      setZoom((z) => {
        const nextZ = z * factor;
        setPan((p) => ({
          x: cx - ((cx - p.x) / z) * nextZ,
          y: cy - ((cy - p.y) / z) * nextZ,
        }));
        return nextZ;
      });
    }

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, []);

  const totalWidth =
    entities.length * BASE_SIZE + Math.max(0, entities.length - 1) * BASE_GAP;

  return (
    <main
      ref={containerRef}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setPanStart({
          x: e.clientX,
          y: e.clientY,
          originX: pan.x,
          originY: pan.y,
        });
      }}
      onPointerMove={(e) => {
        if (!panStart) return;
        setPan({
          x: panStart.originX + (e.clientX - panStart.x),
          y: panStart.originY + (e.clientY - panStart.y),
        });
      }}
      onPointerUp={() => setPanStart(null)}
      className="relative h-screen w-screen overflow-hidden bg-[#f7f7f5] select-none touch-none"
    >
      {entities.map((id, i) => {
        const worldX = i * (BASE_SIZE + BASE_GAP) - totalWidth / 2;
        const worldY = -BASE_SIZE / 2;
        const size = BASE_SIZE * zoom;
        const left = window.innerWidth / 2 + worldX * zoom + pan.x;
        const top = window.innerHeight / 2 + worldY * zoom + pan.y;

        return (
          <div
            key={id}
            style={{
              left,
              top,
              width: size,
              height: size,
              borderRadius: "9999px",
            }}
            className="pointer-events-none fixed flex items-center justify-center border border-[#1a1a1a]"
          >
            <span className="text-[13px] leading-none text-[#1a1a1a]">
              {id}
            </span>
          </div>
        );
      })}
    </main>
  );
}
