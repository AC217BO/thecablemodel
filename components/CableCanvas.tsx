"use client";

import { useState, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

type Relationship = { a_id: string; b_id: string };

type DragState =
  | { kind: "entity"; id: string; x: number; y: number; nearEdge: boolean }
  | { kind: "layer"; id: string; x: number; y: number; insideCanvas: boolean }
  | { kind: "pan"; startX: number; startY: number; originX: number; originY: number }
  | null;

// --- SHARED ENTITY RULES ---
const ENTITY_BOUNDARY_CLASS = "border border-[#1a1a1a]";
const ENTITY_NAME_CLASS = "text-[13px] leading-none text-[#1a1a1a]";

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

  // Prevent browser-level zoom/scrollbars when scrolling or pinching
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
        const nextZoom = Math.min(Math.max(prevZoom * zoomFactor, 0.1), 10);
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

  // Empty backdrop = show everything; otherwise show only distinct entities
  // connected to every active backdrop layer (excluding the layers themselves).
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

  function handleBackgroundPointerDown(e: React.PointerEvent) {
    if (e.target !== e.currentTarget) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({
      kind: "pan",
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
    });
  }

  function handleEntityPointerDown(id: string, e: React.PointerEvent) {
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
      onPointerDown={handleBackgroundPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className="relative h-screen w-screen overflow-hidden bg-[#f7f7f5] select-none touch-none"
    >
      {/* --- 1. ZOOMED-IN BACKDROP ENTITIES --- */}
      {layers.map((layer, index) => {
        // Each deeper layer zooms slightly further in so boundaries remain concentric
        const sizeVmin = 135 - index * 12;
        return (
          <div key={layer}>
            {/* The zoomed-in entity circle itself */}
            <div
              style={{
                width: `${sizeVmin}vmin`,
                height: `${sizeVmin}vmin`,
                borderRadius: "9999px",
                left: "50%",
                top: "50%",
                transform: "translate(-50%, -50%)",
              }}
              className={`pointer-events-none absolute ${ENTITY_BOUNDARY_CLASS}`}
            />

            {/* Name caught/clamped at the top-center edge of the canvas */}
            <div
              onPointerDown={(e) => handleLayerPointerDown(layer, e)}
              style={{
                top: `${8 + index * 20}px`,
                left: "50%",
                transform: "translateX(-50%)",
              }}
              className={`pointer-events-auto fixed cursor-grab active:cursor-grabbing ${ENTITY_NAME_CLASS}`}
            >
              {layer}
            </div>
          </div>
        );
      })}

      {/* --- 2. VISIBLE ENTITIES IN SPACE --- */}
      <div
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: "0 0",
        }}
        className="pointer-events-none flex h-full w-full flex-wrap items-center justify-center gap-6"
      >
        {visibleEntities.map((id) => {
          const isBeingDragged = drag?.kind === "entity" && drag.id === id;
          return (
            <div
              key={id}
              onPointerDown={(e) => handleEntityPointerDown(id, e)}
              style={{
                borderRadius: "9999px",
                ...(isBeingDragged ? { opacity: 0 } : {}),
              }}
              className={`pointer-events-auto flex h-[120px] w-[120px] cursor-grab justify-center pt-2 active:cursor-grabbing ${ENTITY_BOUNDARY_CLASS}`}
            >
              <span className={ENTITY_NAME_CLASS}>{id}</span>
            </div>
          );
        })}
      </div>

      {/* --- 3. DRAGGED ENTITY --- */}
      {(drag?.kind === "entity" || drag?.kind === "layer") && (
        <div
          style={{
            position: "fixed",
            left: drag.x - 60,
            top: drag.y - 60,
            zIndex: 50,
            borderRadius: "9999px",
          }}
          className={`pointer-events-none flex h-[120px] w-[120px] justify-center pt-2 ${ENTITY_BOUNDARY_CLASS}`}
        >
          <span className={ENTITY_NAME_CLASS}>{drag.id}</span>
        </div>
      )}
    </main>
  );
}
