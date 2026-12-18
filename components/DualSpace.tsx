"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import UniverseSkin, {
  Mat3,
  RenderEntity,
  multiplyMat3,
  rotationAroundAxis,
} from "@/components/UniverseSkin";

type Row = { a_id: string; b_id: string };

const BOUNDARY_SCALE = 0.72;
const SKIN_GAP_RATIO = 0.06;
const INNER_RATIO = 0.28;

export default function DualSpace() {
  const scaleRef = useRef(0.35);
  const matRef = useRef<Mat3>(
    multiplyMat3(
      rotationAroundAxis(1, 0, 0, 0.35),
      rotationAroundAxis(0, 1, 0, 0.4)
    )
  );
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from("relationships")
      .select("a_id, b_id")
      .then(({ data }) => {
        if (data) setRows(data);
      });
  }, []);

  // Single flat rule: any entity touching the boundary spawns its connected entities inside
  function getEntities(): RenderEntity[] {
    const list: RenderEntity[] = [
      { id: "universe", x: 0, y: 0, z: 0, scale: scaleRef.current, hasContainer: false },
    ];

    const e = list[0];
    const skinScale = e.scale * (1 + SKIN_GAP_RATIO);
    const touchesBoundary = Math.hypot(e.x, e.y, e.z) * scaleRef.current + skinScale >= BOUNDARY_SCALE;

    if (touchesBoundary) {
      const connected = new Set<string>();
      for (const r of rows) {
        if (r.a_id === e.id) connected.add(r.b_id);
        if (r.b_id === e.id) connected.add(r.a_id);
      }

      const items = Array.from(connected);
      items.forEach((id, i) => {
        const angle = (i / items.length) * Math.PI * 2;
        list.push({
          id,
          x: e.x + Math.cos(angle) * 0.48,
          y: e.y + Math.sin(angle) * 0.48,
          z: 0,
          scale: e.scale * INNER_RATIO,
          hasContainer: true,
        });
      });
    }

    return list;
  }

  return (
    <div className="grid h-screen w-screen grid-cols-2 overflow-hidden bg-[#f7f7f5]">
      {/* Left: MetaView */}
      <section className="relative h-full w-full overflow-hidden border-r border-[#1a1a1a]/15">
        <UniverseSkin
          scaleRef={scaleRef}
          matRef={matRef}
          getEntities={getEntities}
          showBoundary={true}
          boundaryScale={BOUNDARY_SCALE}
          skinGapRatio={SKIN_GAP_RATIO}
        />
      </section>

      {/* Right: UserScreenView */}
      <section className="relative h-full w-full overflow-hidden">
        <UniverseSkin
          scaleRef={scaleRef}
          matRef={matRef}
          getEntities={getEntities}
          showBoundary={false}
          boundaryScale={BOUNDARY_SCALE}
          skinGapRatio={SKIN_GAP_RATIO}
        />
      </section>
    </div>
  );
}