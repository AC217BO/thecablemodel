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

function randomPointInSphere(maxRadius = 0.85) {
  const u = Math.random();
  const v = Math.random();
  const theta = u * 2.0 * Math.PI;
  const phi = Math.acos(2.0 * v - 1.0);
  const r = Math.cbrt(Math.random()) * maxRadius;
  return {
    x: r * Math.sin(phi) * Math.cos(theta),
    y: r * Math.sin(phi) * Math.sin(theta),
    z: r * Math.cos(phi),
  };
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

  // Runtime-only random color tag (used strictly for the boundary contact test)
  const colorMapRef = useRef<Record<string, string>>({});
  // Runtime-only random position offset strictly inside the breaching sphere
  const posMapRef = useRef<Record<string, { x: number; y: number; z: number }>>({});

  function getColor(key: string) {
    if (!colorMapRef.current[key]) {
      colorMapRef.current[key] = randomColor();
    }
    return colorMapRef.current[key];
  }

  function getOffset(key: string) {
    if (!posMapRef.current[key]) {
      posMapRef.current[key] = randomPointInSphere(0.85);
    }
    return posMapRef.current[key];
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

  // Flat contact loop: ANY entity whose skin touches the boundary generates its connected entities strictly inside itself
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
        const parentRatio = e.scale / scaleRef.current;

        items.forEach((id) => {
          if (list.length >= MAX_ENTITIES) return;
          // Starts as a true dot right at contact and grows smoothly strictly inside `e`
          const childScale = Math.max(0.002, overflow * 0.15);
          const key = `${id}-${list.length}`;
          const offset = getOffset(key);

          list.push({
            id,
            x: e.x + offset.x * parentRatio,
            y: e.y + offset.y * parentRatio,
            z: e.z + offset.z * parentRatio,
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
      {/* Left: MetaView (pulled back, above & right, with boundary + UserScreenView camera plane) */}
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

      {/* Right: UserScreenView (straight-on camera perspective of the rectangle) */}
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