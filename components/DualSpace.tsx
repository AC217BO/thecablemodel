"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import ThreeDualView, { RenderEntity } from "@/components/ThreeDualView";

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
  const [rows, setRows] = useState<Row[]>([]);

  const colorMapRef = useRef<Record<string, string>>({});
  const posMapRef = useRef<Record<string, { x: number; y: number; z: number }>>({});

  function getColor(key: string) {
    if (!colorMapRef.current[key]) colorMapRef.current[key] = randomColor();
    return colorMapRef.current[key];
  }

  function getOffset(key: string) {
    if (!posMapRef.current[key]) posMapRef.current[key] = randomPointInSphere(0.85);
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

  // Flat contact loop: ANY entity touching the boundary spawns its connected entities strictly inside itself
  function getEntities(): { entities: RenderEntity[]; boundaryColor: string | null } {
    const list: RenderEntity[] = [
      {
        id: "universe",
        x: 0,
        y: 0,
        z: 0,
        scale: scaleRef.current,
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
        boundaryColor = e.color;

        const connected = new Set<string>();
        for (const r of rows) {
          if (r.a_id === e.id) connected.add(r.b_id);
          if (r.b_id === e.id) connected.add(r.a_id);
        }

        const parentRatio = e.scale / scaleRef.current;
        Array.from(connected).forEach((id) => {
          if (list.length >= MAX_ENTITIES) return;
          const childScale = Math.max(0.002, overflow * 0.15);
          const key = `${id}-${list.length}`;
          const offset = getOffset(key);

          list.push({
            id,
            x: e.x + offset.x * parentRatio,
            y: e.y + offset.y * parentRatio,
            z: e.z + offset.z * parentRatio,
            scale: childScale,
            color: getColor(key),
          });
        });
      }
    }

    return { entities: list, boundaryColor };
  }

  return (
    <ThreeDualView
      scaleRef={scaleRef}
      getEntities={getEntities}
      boundaryScale={BOUNDARY_SCALE}
      skinGapRatio={SKIN_GAP_RATIO}
    />
  );
}