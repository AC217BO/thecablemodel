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
const MAX_ENTITIES = 40;

function randomColor() {
  const hue = Math.floor(Math.random() * 360);
  return `hsl(${hue}, 70%, 45%)`;
}

export default function DualSpace() {
  const scaleRef = useRef(0.35);
  const matRef = useRef<Mat3>(
    multiplyMat3(
      rotationAroundAxis(1, 0, 0, 0.35),
      rotationAroundAxis(0, 1, 0, 0.4)
    )
  );
  const [rows, setRows] = useState<Row[]>([]);
  // Runtime-only random color per entity instance (used only to test boundary contact)
  const colorMapRef = useRef<Record<string, string>>({});

  function getColor(key: string) {
    if (!colorMapRef.current[key]) {
      colorMapRef.current[key] = randomColor();
    }
    return colorMapRef.current[key];
  }

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from("relationships")
      .select("a_id, b_id")
      .then(({ data }) => {
        if (data) setRows(data);
      });
  }, []);

  // Flat contact loop: ANY entity whose skin touches the boundary generates connected entities inside
  function getEntities(): { entities: RenderEntity[]; boundaryColor: string | null } {
    const list: RenderEntity[] = [
      {
        id: "universe",
        x: 0,
        y: 0,
        z: 0,
        scale: scaleRef.current,
        hasContainer: false,
        color: getColor("universe-0"),
      },
    ];

    let boundaryColor: string | null = null;
    let i = 0;

    while (i < list.length && list.length < MAX_ENTITIES) {
      const e = list[i++];
      const skinScale = e.scale * (1 + SKIN_GAP_RATIO);
      const dist = Math.hypot(e.x, e.y, e.z) * scaleRef.current;
      const overflow = dist + skinScale - BOUNDARY_SCALE;

      if (overflow >= 0) {
        // Highlight boundary with the color tag of the skin touching it
        boundaryColor = e.color;

        const connected = new Set<string>();
        for (const r of rows) {
          if (r.a_id === e.id) connected.add(r.b_id);
          if (r.b_id === e.id) connected.add(r.a_id);
        }

        const items = Array.from(connected);
        items.forEach((id, idx) => {
          if (list.length >= MAX_ENTITIES) return;
          const angle = (idx / items.length) * Math.PI * 2;
          // Starts as a true dot right at contact and grows smoothly
          const childScale = Math.max(0.002, overflow * 0.15);
          const key = `${id}-${list.length}`;
          list.push({
            id,
            x: e.x + Math.cos(angle) * 0.48,
            y: e.y + Math.sin(angle) * 0.48,
            z: 0,
            scale: childScale,
            hasContainer: true,
            color: getColor(key),
          });
        });
      }
    }

    return { entities: list, boundaryColor };
  }

  return (
    <div className="grid h-screen w-screen grid-cols-2 overflow-hidden bg-[#f7f7f5]">
      {/* Left: MetaView (pulled back, above & right, with boundary + UserScreenView plane) */}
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

      {/* Right: UserScreenView (straight-on view, no boundary sphere) */}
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