"use client";

import { useState, useEffect, useRef } from "react";

type Relationship = { a_id: string; b_id: string };

const ENTITY_BOUNDARY = "border border-[#1a1a1a]";
const ENTITY_NAME = "text-[13px] leading-none text-[#1a1a1a]";
const BASE_SIZE = 120;
const BASE_GAP = 24;
const TOP_PADDING = 8;

export default function CableCanvas({
  initialRows,
}: {
  initialRows: Relationship[];
}) {
  const [layers, setLayers] = useState<string[]>(["universe"]);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);

  // Just two simple states: panning the canvas, or dragging an entity's name.
  const [panStart, setPanStart] = useState<{
    x: number;
    y: number;
    originX: number;
    originY: number;
  } | null>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(
    null
  );

  const containerRef = useRef<HTMLDivElement>(null);

  // Infinite zoom anchored at cursor, blocking browser zoom/scrollbars
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    function handleWheel(e: WheelEvent) {
      e.preventDefault();
      const rect = el!.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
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

  // Empty backdrop = show all entities; otherwise show only distinct entities
  // connected to every active layer (excluding the layers themselves).
  const visibleEntities = (() => {
    if (layers.length === 0) {
      return Array.from(new Set(initialRows.flatMap((r) => [r.a_id, r.b_id])));
    }

    const sets = layers.map((layer) => {
      const connected = new Set<string>();
      for (const r of initialRows) {
        if (r.a_id === r.b_id) continue;
        if (r.a_id === layer) connected.add(r.b_id);
        if (r.b_id === layer) connected.add(r.a_id);
      }
      return connected;
    });

    const first = sets[0];
    if (!first) return [];
    return Array.from(first).filter(
      (id) => !layers.includes(id) && sets.every((s) => s.has(id))
    );
  })();

  // Position every visible entity using zoom/pan so text stays capped at 13px
  const totalWidth =
    visibleEntities.length * BASE_SIZE +
    Math.max(0, visibleEntities.length - 1) * BASE_GAP;

  const entities = visibleEntities.map((id, i) => {
    const worldX = i * (BASE_SIZE + BASE_GAP) - totalWidth / 2;
    const worldY = -BASE_SIZE / 2;
    const size = BASE_SIZE * zoom;
    const left = window.innerWidth / 2 + worldX * zoom + pan.x;
    const top = window.innerHeight / 2 + worldY * zoom + pan.y;
    const isCaught = top <= TOP_PADDING;
    return { id, left, top, size, isCaught };
  });

  // Top-center caught row = backdrop layers + any zoomed entity whose top edge hit the top
  const caughtNames = [
    ...layers,
    ...entities.filter((e) => e.isCaught).map((e) => e.id),
  ];

  function isNearEdge(x: number, y: number) {
    const edge = 60;
    return (
      x < edge ||
      x > window.innerWidth - edge ||
      y < edge ||
      y > window.innerHeight - edge
    );
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (panStart) {
      setPan({
        x: panStart.originX + (e.clientX - panStart.x),
        y: panStart.originY + (e.clientY - panStart.y),
      });
    } else if (drag) {
      setDrag({ id: drag.id, x: e.clientX, y: e.clientY });
    }
  }

  function handlePointerUp() {
    if (drag) {
      const near = isNearEdge(drag.x, drag.y);
      const isLayer = layers.includes(drag.id);

      if (near && !isLayer) setLayers((prev) => [...prev, drag.id]);
      if (!near && isLayer) setLayers((prev) => prev.filter((l) => l !== drag.id));
    }
    setPanStart(null);
    setDrag(null);
  }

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
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className="relative h-screen w-screen overflow-hidden bg-[#f7f7f5] select-none touch-none"
    >
      {/* 1. Max-zoom backdrop circles */}
      {layers.map((layer) => (
        <div
          key={layer}
          style={{
            width: "150vmax",
            height: "150vmax",
            borderRadius: "9999px",
            left: "50%",
            top: "50%",
            transform: "translate(-50%, -50%)",
          }}
          className={`pointer-events-none absolute ${ENTITY_BOUNDARY}`}
        />
      ))}

      {/* 2. Top-center row of caught names */}
      {caughtNames.length > 0 && (
        <div className="pointer-events-none fixed top-2 left-1/2 z-40 flex -translate-x-1/2 items-center gap-4">
          {caughtNames.map((id) => (
            <span
              key={id}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                setDrag({ id, x: e.clientX, y: e.clientY });
              }}
              className={`pointer-events-auto ${ENTITY_NAME}`}
            >
              {id}
            </span>
          ))}
        </div>
      )}

      {/* 3. Entity circles */}
      {entities.map((e) => (
        <div
          key={e.id}
          style={{
            left: e.left,
            top: e.top,
            width: e.size,
            height: e.size,
            borderRadius: "9999px",
          }}
          className={`pointer-events-none fixed flex justify-center pt-2 ${ENTITY_BOUNDARY}`}
        >
          {!e.isCaught && (
            <span
              onPointerDown={(ev) => {
                ev.stopPropagation();
                ev.currentTarget.setPointerCapture(ev.pointerId);
                setDrag({ id: e.id, x: ev.clientX, y: ev.clientY });
              }}
              className={`pointer-events-auto h-fit ${ENTITY_NAME}`}
            >
              {e.id}
            </span>
          )}
        </div>
      ))}

      {/* 4. Dragged entity */}
      {drag && (
        <div
          style={{
            position: "fixed",
            left: drag.x - 60,
            top: drag.y - 60,
            zIndex: 50,
            borderRadius: "9999px",
          }}
          className={`pointer-events-none flex h-[120px] w-[120px] justify-center pt-2 ${ENTITY_BOUNDARY}`}
        >
          <span className={ENTITY_NAME}>{drag.id}</span>
        </div>
      )}
    </main>
  );
}
