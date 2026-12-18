"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import UniverseSkin, {
  Mat3,
  RenderEntity,
  multiplyMat3,
  rotationAroundAxis,
} from "@/components/UniverseSkin";

const BOUNDARY_SCALE = 0.72;
const SKIN_GAP_RATIO = 0.06;
/** Starting fraction of an emerging entity relative to the one it emerges within */
const INNER_RATIO = 0.28;
/** Browser safety cap so self-referential loops don't freeze the tab */
const MAX_DEPTH = 4;

export default function DualSpace() {
  const scaleRef = useRef(0.35);
  const matRef = useRef<Mat3>(
    multiplyMat3(
      rotationAroundAxis(1, 0, 0, 0.35),
      rotationAroundAxis(0, 1, 0, 0.4)
    )
  );
  const entitiesRef = useRef<RenderEntity[]>([]);

  // Lookup map: entityId -> all entity IDs connected to it (no filters)
  const [graph, setGraph] = useState<Record<string, string[]>>({});

  useEffect(() => {
    const supabase = createClient();
    async function load() {
      const { data } = await supabase
        .from("relationships")
        .select("a_id, b_id");

      if (!data) return;

      const map: Record<string, Set<string>> = {};
      const addEdge = (from: string, to: string) => {
        if (!map[from]) map[from] = new Set();
        map[from].add(to);
      };

      for (const row of data) {
        addEdge(row.a_id, row.b_id);
        addEdge(row.b_id, row.a_id);
      }

      const result: Record<string, string[]> = {};
      for (const [id, set] of Object.entries(map)) {
        result[id] = Array.from(set);
      }
      setGraph(result);
    }
    load();
  }, []);

  // Flat generation loop: uniform zoom applied identically to EVERY entity
  useEffect(() => {
    let frameId = 0;

    function generateFrom(
      list: RenderEntity[],
      id: string,
      x: number,
      y: number,
      z: number,
      entityScale: number,
      hasContainer: boolean,
      depth: number
    ) {
      list.push({
        id,
        x,
        y,
        z,
        scale: entityScale,
        hasContainer,
      });

      if (depth >= MAX_DEPTH) return;

      const skinScale = entityScale * (1 + SKIN_GAP_RATIO);
      const connected = graph[id] ?? [];

      // Whenever ANY entity's skin crosses the boundary threshold,
      // generate its connected entities using the exact same uniform zoom ratio
      if (skinScale > BOUNDARY_SCALE && connected.length > 0) {
        const count = connected.length;
        const nextScale = entityScale * INNER_RATIO;
        const orbitDist = 0.48;

        connected.forEach((nextId, idx) => {
          const angle = (idx / count) * Math.PI * 2;
          const nx = x + Math.cos(angle) * orbitDist * (entityScale / scaleRef.current);
          const ny = y + Math.sin(angle) * orbitDist * (entityScale / scaleRef.current);
          const nz = z;

          generateFrom(list, nextId, nx, ny, nz, nextScale, true, depth + 1);
        });
      }
    }

    function updateEntities() {
      const list: RenderEntity[] = [];
      generateFrom(list, "universe", 0, 0, 0, scaleRef.current, false, 0);
      entitiesRef.current = list;
      frameId = requestAnimationFrame(updateEntities);
    }

    updateEntities();
    return () => cancelAnimationFrame(frameId);
  }, [graph]);

  return (
    <div className="grid h-screen w-screen grid-cols-2 overflow-hidden bg-[#f7f7f5]">
      {/* Left: MetaView (shows the fixed meta boundary sphere) */}
      <section className="relative h-full w-full overflow-hidden border-r border-[#1a1a1a]/15">
        <UniverseSkin
          scaleRef={scaleRef}
          matRef={matRef}
          entitiesRef={entitiesRef}
          showBoundary={true}
          boundaryScale={BOUNDARY_SCALE}
          skinGapRatio={SKIN_GAP_RATIO}
        />
      </section>

      {/* Right: UserScreenView (shows all the same entities, no meta sphere) */}
      <section className="relative h-full w-full overflow-hidden">
        <UniverseSkin
          scaleRef={scaleRef}
          matRef={matRef}
          entitiesRef={entitiesRef}
          showBoundary={false}
          boundaryScale={BOUNDARY_SCALE}
          skinGapRatio={SKIN_GAP_RATIO}
        />
      </section>
    </div>
  );
}