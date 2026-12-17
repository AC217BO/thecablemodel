"use client";

import { useState, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

type Relationship = { a_id: string; b_id: string };

type DragState =
  | { kind: "entity"; id: string; x: number; y: number; nearEdge: boolean }
  | { kind: "layer"; id: string; x: number; y: number; insideCanvas: boolean }
  | { kind: "pan"; startX: number; startY: number; originX: number; originY: number }
  | null;

export default function CableCanvas({
  initialRows,
}: {
  initialRows: Relationship[];
}) {
  // Ordered stack of active backdrop entities (first item = outermost frame).
  const [layers, setLayers] = useState<string[]>(["universe"]);
  const [rows, setRows] = useState<Relationship[]>(initialRows);

  // Map-like camera state (pan offset + zoom scale).
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);

  // Single unified drag state for moving entities, pulling layers back in, or panning the map.
  const [drag, setDrag] = useState<DragState>(null);

  const containerRef = useRef<HTMLDivElement>(null);

  // Refresh relationships whenever the backdrop stack changes.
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

  // Prevent browser-level zoom/scrollbars when scrolling or trackpad-pinching on the canvas.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    function handleWheel(e: WheelEvent) {
      e.preventDefault(); // Stops the browser page from zooming or scrolling

      const rect = el!.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;

      // Smooth zoom factor (works for both mouse wheel and trackpad pinch)
      const zoomFactor = e.deltaY < 0 ? 1.08 : 1 / 1.08;

      setZoom((prevZoom) => {
        const nextZoom = Math.min(Math.max(prevZoom * zoomFactor, 0.1), 10);
        // Adjust pan so zooming stays anchored right under your cursor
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

  // --- INTERSECTION FILTER ---
  // If there are NO active backdrop layers, nothing is filtered so EVERY entity in `rows` is shown.
  // Otherwise, show only entities that:
  // 1. Appear in at least one NON-self-referential relationship (a_id !== b_id)
  // 2. Have a relationship with EVERY entity currently in `layers`
  // 3. Are not already sitting in the backdrop stack itself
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
        if (r.a_id === r.b_id) continue; // Ignore self-referential rows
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

  // --- POINTER HANDLERS ---

  // Pan the map when dragging on the empty background.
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

  // Grab an entity circle to drag it to the edge.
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

  // Grab a backdrop layer label (top-left) to drag it back into the canvas.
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
      {/* --- 1. ORDERED BACKDROP ENTITY FRAMES --- */}
      {layers.map((layer, index) => {
        const inset = index * 14;
        const isDraggingThisLayer = drag?.kind === "layer" && drag.id === layer;
        const highlightForAdd =
          drag?.kind === "entity" &&
          drag.nearEdge &&
          index === layers.length - 1;

        return (
          <div
            key={layer}
            style={{ inset: `${inset}px` }}
            className={`pointer-events-none absolute border transition-colors ${
              highlightForAdd ? "border-[#1a1a1a]" : "border-[#1a1a1a]/25"
            }`}
          >
            {/* Top-left draggable entity handle */}
            <div
              onPointerDown={(e) => handleLayerPointerDown(layer, e)}
              className={`pointer-events-auto absolute top-1 left-2 cursor-grab bg-[#f7f7f5] px-1 text-[11px] text-[#1a1a1a]/75 active:cursor-grabbing ${
                isDraggingThisLayer ? "opacity-30" : "hover:text-[#1a1a1a]"
              }`}
            >
              {layer}
            </div>
          </div>
        );
      })}

      {/* --- 2. PAN/ZOOM MAP WORLD --- */}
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
              className={`pointer-events-auto flex h-[120px] w-[120px] cursor-grab items-center justify-center rounded-full border border-[#1a1a1a] text-[14px] text-[#1a1a1a] active:cursor-grabbing ${
                isBeingDragged ? "opacity-0" : ""
              }`}
            >
              {id}
            </div>
          );
        })}
      </div>

      {/* --- 3. FLOATING DRAG PREVIEW (for either an entity or a layer pulled back in) --- */}
      {(drag?.kind === "entity" || drag?.kind === "layer") && (
        <div
          style={{
            position: "fixed",
            left: drag.x - 60,
            top: drag.y - 60,
            zIndex: 50,
          }}
          className="pointer-events-none flex h-[120px] w-[120px] items-center justify-center rounded-full border border-[#1a1a1a] bg-[#f7f7f5]/80 text-[14px] text-[#1a1a1a]"
        >
          {drag.id}
        </div>
      )}
    </main>
  );
}
