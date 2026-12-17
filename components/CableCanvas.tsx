"use client";

import { useState, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

type Relationship = { a_id: string; b_id: string };

type DragState =
  | { kind: "entity"; id: string; x: number; y: number; nearEdge: boolean }
  | { kind: "layer"; id: string; x: number; y: number; insideCanvas: boolean }
  | { kind: "pan"; startX: number; startY: number; originX: number; originY: number }
  | null;

const ENTITY_BOUNDARY = "border border-[#1a1a1a]";
const ENTITY_NAME = "text-[13px] leading-none text-[#1a1a1a]";

export default function CableCanvas({
  initialRows,
}: {
  initialRows: Relationship[];
}) {
  const [layers, setLayers] = useState<string[]>(["universe"]);
  const [rows, setRows] = useState<Relationship[]>(initialRows);

  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [drag, setDrag] = useState<DragState>(null);

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const supabase = createClient();
    async function load() {
      const { data } = await supabase
        .from("relationships")
        .select("a_id, b_id");
      if (data) setRows(data);
    }
    load();
  }, [layers]);

  // Infinite zoom anchored at cursor, blocking browser zoom/scrollbars
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    function handleWheel(e: WheelEvent) {
      e.preventDefault();

      const rect = el!.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;
      const zoomFactor = e.deltaY < 0 ? 1.08 : 1 / 1.08;

      setZoom((prevZoom) => {
        const nextZoom = prevZoom * zoomFactor;
        setPan((prevPan) => ({
          x: cursorX - ((cursorX - prevPan.x) / prevZoom) * nextZoom,
          y: cursorY - ((cursorY - prevPan.y) / prevZoom) * nextZoom,
        }));
        return nextZoom;
      });
    }

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, []);

  // Empty backdrop = show all entities; otherwise show only distinct entities
  // connected to every active layer (excluding the layers themselves).
  const visibleEntities = (() => {
    if (layers.length === 0) {
      const all = new Set<string>();
      for (const r of rows) {
        all.add(r.a_id);
        all.add(r.b_id);
      }
      return Array.from(all);
    }

    const sets: Set<string>[] = layers.map((layer) => {
      const connected = new Set<string>();
      for (const r of rows) {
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

  const edge = 60;

  function handlePanPointerDown(e: React.PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({
      kind: "pan",
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
    });
  }

  function handleEntityNamePointerDown(id: string, e: React.PointerEvent) {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({
      kind: "entity",
      id,
      x: e.clientX,
      y: e.clientY,
      nearEdge: false,
    });
  }

  function handleLayerPointerDown(id: string, e: React.PointerEvent) {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({
      kind: "layer",
      id,
      x: e.clientX,
      y: e.clientY,
      insideCanvas: false,
    });
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (!drag) return;

    if (drag.kind === "pan") {
      setPan({
        x: drag.originX + (e.clientX - drag.startX),
        y: drag.originY + (e.clientY - drag.startY),
      });
      return;
    }

    const isNearEdge =
      e.clientX < edge ||
      e.clientX > window.innerWidth - edge ||
      e.clientY < edge ||
      e.clientY > window.innerHeight - edge;

    if (drag.kind === "entity") {
      setDrag({ ...drag, x: e.clientX, y: e.clientY, nearEdge: isNearEdge });
    } else if (drag.kind === "layer") {
      setDrag({
        ...drag,
        x: e.clientX,
        y: e.clientY,
        insideCanvas: !isNearEdge,
      });
    }
  }

  function handlePointerUp() {
    if (!drag) return;

    // Dropping an entity near the edge sends it to its max-zoom backdrop state
    if (drag.kind === "entity" && drag.nearEdge && !layers.includes(drag.id)) {
      setLayers((prev) => [...prev, drag.id]);
    } else if (drag.kind === "layer" && drag.insideCanvas) {
      setLayers((prev) => prev.filter((l) => l !== drag.id));
    }

    setDrag(null);
  }

  return (
    <main
      ref={containerRef}
      onPointerDown={handlePanPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className="relative h-screen w-screen overflow-hidden bg-[#f7f7f5] select-none touch-none"
    >
      {/* 1. Max-zoom backdrop entities (cover the entire screen) */}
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

      {/* Caught names row: centered at the top edge, new layers appear to the right */}
      {layers.length > 0 && (
        <div className="pointer-events-none fixed top-2 left-1/2 z-40 flex -translate-x-1/2 items-center gap-4">
          {layers.map((layer) => (
            <span
              key={layer}
              onPointerDown={(e) => handleLayerPointerDown(layer, e)}
              className={`pointer-events-auto ${ENTITY_NAME}`}
            >
              {layer}
            </span>
          ))}
        </div>
      )}

      {/* 2. Entities in space */}
      <div
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: "0 0",
        }}
        className="pointer-events-none flex h-full w-full flex-wrap items-center justify-center gap-6"
      >
        {visibleEntities.map((id) => (
          <div
            key={id}
            style={{ borderRadius: "9999px" }}
            className={`pointer-events-none flex h-[120px] w-[120px] justify-center pt-2 ${ENTITY_BOUNDARY}`}
          >
            <span
              onPointerDown={(e) => handleEntityNamePointerDown(id, e)}
              className={`pointer-events-auto h-fit ${ENTITY_NAME}`}
            >
              {id}
            </span>
          </div>
        ))}
      </div>

      {/* 3. Dragged entity */}
      {(drag?.kind === "entity" || drag?.kind === "layer") && (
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
