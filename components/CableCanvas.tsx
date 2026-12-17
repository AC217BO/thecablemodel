"use client";

import { useState, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

type Relationship = { a_id: string; b_id: string };

export default function CableCanvas({
  initialRows,
}: {
  initialRows: Relationship[];
}) {
  const [layers, setLayers] = useState<string[]>(["universe"]);
  const [rows, setRows] = useState<Relationship[]>(initialRows);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [nearEdge, setNearEdge] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Fetch all relationships whenever layers change and compute intersection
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

  // Compute entities connected to ALL active backdrop layers
  const visibleEntities = (() => {
    if (layers.length === 0) return [];

    // Start with entities connected to the first layer
    let sets: Set<string>[] = layers.map((layer) => {
      const connected = new Set<string>();
      for (const r of rows) {
        if (r.a_id === layer) connected.add(r.b_id);
        if (r.b_id === layer) connected.add(r.a_id);
      }
      return connected;
    });

    const first = sets[0];
    if (!first) return [];

    return Array.from(first).filter((id) => sets.every((s) => s.has(id)));
  })();

  function handlePointerDown(id: string, e: React.PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingId(id);
    setDragPos({ x: e.clientX, y: e.clientY });
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (!draggingId) return;
    setDragPos({ x: e.clientX, y: e.clientY });

    const edge = 60;
    const isNear =
      e.clientX < edge ||
      e.clientX > window.innerWidth - edge ||
      e.clientY < edge ||
      e.clientY > window.innerHeight - edge;
    setNearEdge(isNear);
  }

  function handlePointerUp() {
    if (draggingId && nearEdge && !layers.includes(draggingId)) {
      setLayers((prev) => [...prev, draggingId]);
    }
    setDraggingId(null);
    setDragPos(null);
    setNearEdge(false);
  }

  function removeLayer(id: string) {
    setLayers((prev) => prev.filter((l) => l !== id));
  }

  return (
    <main
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className="relative flex h-screen w-screen flex-wrap items-center justify-center gap-6 overflow-hidden bg-[#f7f7f5] select-none"
    >
      {/* Stacked backdrop frames representing active layers */}
      {layers.map((layer, index) => {
        const inset = index * 12;
        return (
          <div
            key={layer}
            style={{ inset: `${inset}px` }}
            className={`pointer-events-none absolute border transition-colors ${
              nearEdge && index === layers.length - 1
                ? "border-[#1a1a1a]"
                : "border-[#1a1a1a]/25"
            }`}
          >
            <button
              type="button"
              onClick={() => removeLayer(layer)}
              className="pointer-events-auto absolute top-1 left-2 bg-[#f7f7f5] px-1 text-[11px] text-[#1a1a1a]/70 hover:text-[#1a1a1a]"
            >
              {layer}
            </button>
          </div>
        );
      })}

      {/* Visible entity circles matching all active backdrop layers */}
      {visibleEntities.map((id) => {
        const isDragging = draggingId === id && dragPos;
        return (
          <div
            key={id}
            onPointerDown={(e) => handlePointerDown(id, e)}
            style={
              isDragging
                ? {
                    position: "fixed",
                    left: dragPos.x - 60,
                    top: dragPos.y - 60,
                    zIndex: 50,
                  }
                : undefined
            }
            className="flex h-[120px] w-[120px] cursor-grab items-center justify-center rounded-full border border-[#1a1a1a] text-[14px] text-[#1a1a1a] active:cursor-grabbing"
          >
            {id}
          </div>
        );
      })}
    </main>
  );
}
