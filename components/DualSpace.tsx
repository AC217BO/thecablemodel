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

export default function DualSpace() {
  const scaleRef = useRef(0.35);
  const matRef = useRef<Mat3>(
    multiplyMat3(
      rotationAroundAxis(1, 0, 0, 0.35),
      rotationAroundAxis(0, 1, 0, 0.4)
    )
  );
  const entitiesRef = useRef<RenderEntity[]>([]);

  // All entity IDs connected to universe (no filters — includes universe itself)
  const [connectedIds, setConnectedIds] = useState<string[]>([]);

  useEffect(() => {
    const supabase = createClient();
    async function load() {
      const { data } = await supabase
        .from("relationships")
        .select("a_id, b_id")
        .or("a_id.eq.universe,b_id.eq.universe");

      if (!data) return;

      const connected = new Set<string>();
      for (const row of data) {
        connected.add(row.a_id);
        connected.add(row.b_id);
      }
      setConnectedIds(Array.from(connected));
    }
    load();
  }, []);

  // Entity generation machine: runs once inside DualSpace and feeds BOTH views
  useEffect(() => {
    let frameId = 0;

    function updateEntities() {
      const universeScale = scaleRef.current;
      const universeSkinScale = universeScale * (1 + SKIN_GAP_RATIO);
      const overflow = universeSkinScale - BOUNDARY_SCALE;

      const list: RenderEntity[] = [
        {
          id: "universe",
          x: 0,
          y: 0,
          z: 0,
          scale: universeScale,
          hasContainer: false,
        },
      ];

      if (overflow > 0 && connectedIds.length > 0) {
        const count = connectedIds.length;
        const childScale = overflow * 0.25;
        const orbitDist = 0.48;

        connectedIds.forEach((id, idx) => {
          const angle = (idx / count) * Math.PI * 2;
          list.push({
            id,
            x: Math.cos(angle) * orbitDist,
            y: Math.sin(angle) * orbitDist,
            z: 0,
            scale: childScale,
            hasContainer: true,
          });
        });
      }

      entitiesRef.current = list;
      frameId = requestAnimationFrame(updateEntities);
    }

    updateEntities();
    return () => cancelAnimationFrame(frameId);
  }, [connectedIds]);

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