"use client";

import { useEffect, useRef } from "react";

type Mat3 = [
  number, number, number,
  number, number, number,
  number, number, number
];

function multiplyMat3(a: Mat3, b: Mat3): Mat3 {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
    a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
    a[0] * b[2] + a[1] * b[5] + a[2] * b[8],

    a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
    a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
    a[3] * b[2] + a[4] * b[5] + a[5] * b[8],

    a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
    a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
    a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
}

function rotationAroundAxis(ax: number, ay: number, az: number, angle: number): Mat3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  return [
    t * ax * ax + c,      t * ax * ay - s * az, t * ax * az + s * ay,
    t * ax * ay + s * az, t * ay * ay + c,      t * ay * az - s * ax,
    t * ax * az - s * ay, t * ay * az + s * ax, t * az * az + c,
  ];
}

export default function UniverseSkin({
  /** Gap between the empty entity ball and its skin (0 = flush, 0.06 = 6% gap) */
  skinGapRatio = 0.06,
}: {
  skinGapRatio?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const scaleRef = useRef(0.18);
  const matRef = useRef<Mat3>(
    multiplyMat3(
      rotationAroundAxis(1, 0, 0, 0.35),
      rotationAroundAxis(0, 1, 0, 0.4)
    )
  );
  const draggingRef = useRef(false);
  const lastPosRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let frameId = 0;

    function resize() {
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener("resize", resize);

    function handleWheel(e: WheelEvent) {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.07 : 1 / 1.07;
      scaleRef.current *= factor;
    }

    function handlePointerDown(e: PointerEvent) {
      draggingRef.current = true;
      lastPosRef.current = { x: e.clientX, y: e.clientY };
    }

    function handlePointerMove(e: PointerEvent) {
      if (!draggingRef.current) return;
      const dx = e.clientX - lastPosRef.current.x;
      const dy = e.clientY - lastPosRef.current.y;
      lastPosRef.current = { x: e.clientX, y: e.clientY };

      const dist = Math.hypot(dx, dy);
      if (dist === 0) return;

      const ax = dy / dist;
      const ay = dx / dist;
      const deltaRot = rotationAroundAxis(ax, ay, 0, dist * 0.008);
      matRef.current = multiplyMat3(deltaRot, matRef.current);
    }

    function handlePointerUp() {
      draggingRef.current = false;
    }

    canvas.addEventListener("wheel", handleWheel, { passive: false });
    canvas.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);

    function project(x: number, y: number, z: number, radius: number, cx: number, cy: number) {
      const m = matRef.current;
      return {
        px: cx + (m[0] * x + m[1] * y + m[2] * z) * radius,
        py: cy + (m[3] * x + m[4] * y + m[5] * z) * radius,
        z: m[6] * x + m[7] * y + m[8] * z,
      };
    }

    function drawWireframePass(
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      radius: number,
      front: boolean
    ) {
      const latLines = 4;
      const lonLines = 4;
      const segments = 64;

      ctx.strokeStyle = front
        ? "rgba(26, 26, 26, 0.48)"
        : "rgba(26, 26, 26, 0.11)";
      ctx.lineWidth = front ? 1 : 0.7;

      const isOnThisSide = (z: number) => (front ? z >= 0 : z < 0);

      for (let i = 1; i < latLines; i++) {
        const phi = (i / latLines) * Math.PI - Math.PI / 2;
        const rLat = Math.cos(phi);
        const y = Math.sin(phi);

        ctx.beginPath();
        let drawing = false;
        for (let s = 0; s <= segments; s++) {
          const theta = (s / segments) * Math.PI * 2;
          const p = project(rLat * Math.cos(theta), y, rLat * Math.sin(theta), radius, cx, cy);
          if (isOnThisSide(p.z)) {
            if (!drawing) {
              ctx.moveTo(p.px, p.py);
              drawing = true;
            } else {
              ctx.lineTo(p.px, p.py);
            }
          } else {
            drawing = false;
          }
        }
        ctx.stroke();
      }

      for (let j = 0; j < lonLines; j++) {
        const theta = (j / lonLines) * Math.PI * 2;

        ctx.beginPath();
        let drawing = false;
        for (let s = 0; s <= segments; s++) {
          const phi = (s / segments) * Math.PI - Math.PI / 2;
          const rLat = Math.cos(phi);
          const y = Math.sin(phi);
          const p = project(rLat * Math.cos(theta), y, rLat * Math.sin(theta), radius, cx, cy);
          if (isOnThisSide(p.z)) {
            if (!drawing) {
              ctx.moveTo(p.px, p.py);
              drawing = true;
            } else {
              ctx.lineTo(p.px, p.py);
            }
          } else {
            drawing = false;
          }
        }
        ctx.stroke();
      }
    }

    function draw() {
      if (!canvas || !ctx) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const cx = w / 2;
      const cy = h / 2;

      // Empty light backdrop
      ctx.fillStyle = "#f7f7f5";
      ctx.fillRect(0, 0, w, h);

      const baseRadius = Math.min(w, h) * 0.45;
      const entityRadius = baseRadius * scaleRef.current;
      const skinRadius = entityRadius * (1 + skinGapRatio);

      // 1. Outward glow from the skin
      if (skinRadius > 2) {
        const outerGrad = ctx.createRadialGradient(
          cx,
          cy,
          skinRadius,
          cx,
          cy,
          skinRadius * 1.12
        );
        outerGrad.addColorStop(0, "rgba(26, 26, 26, 0.14)");
        outerGrad.addColorStop(1, "rgba(26, 26, 26, 0)");
        ctx.fillStyle = outerGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, skinRadius * 1.12, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Back half of the skin (seen through the empty entity & front skin)
      drawWireframePass(ctx, cx, cy, skinRadius, false);

      // 3. The EMPTY ENTITY ball inside (clean silhouette separate from the skin)
      ctx.beginPath();
      ctx.arc(cx, cy, entityRadius, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(26, 26, 26, 0.35)";
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // 4. Translucent membrane wash at the skin radius (softens what's behind)
      if (skinRadius > 2) {
        const innerGlow = ctx.createRadialGradient(
          cx,
          cy,
          skinRadius * 0.72,
          cx,
          cy,
          skinRadius
        );
        innerGlow.addColorStop(0, "rgba(247, 247, 245, 0.25)");
        innerGlow.addColorStop(0.85, "rgba(247, 247, 245, 0.12)");
        innerGlow.addColorStop(1, "rgba(26, 26, 26, 0.10)");
        ctx.fillStyle = innerGlow;
        ctx.beginPath();
        ctx.arc(cx, cy, skinRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Front half of the skin
      drawWireframePass(ctx, cx, cy, skinRadius, true);

      // 6. Outer boundary edge of the skin
      ctx.beginPath();
      ctx.arc(cx, cy, skinRadius, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(26, 26, 26, 0.8)";
      ctx.lineWidth = 1;
      ctx.stroke();

      frameId = requestAnimationFrame(draw);
    }

    draw();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("wheel", handleWheel);
      canvas.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [skinGapRatio]);

  return (
    <canvas
      ref={canvasRef}
      className="block h-screen w-screen cursor-grab active:cursor-grabbing touch-none select-none"
    />
  );
}