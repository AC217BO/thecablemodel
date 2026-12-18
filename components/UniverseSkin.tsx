"use client";

import { useEffect, useRef } from "react";

/**
 * Genesis View: The Universe entity sitting in light Nothingness (0).
 * - Scroll scales the entity itself (no camera movement in nothingness).
 * - Drag rotates the entity freely around any axis (trackball matrix rotation).
 * - The minimal wireframe + subtle glow is the "skin" wrapped around the empty ball.
 */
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

export default function UniverseSkin() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const scaleRef = useRef(0.18);
  // Start with a slight tilt using an orthonormal 3x3 rotation matrix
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

      // Rotate freely around the axis perpendicular to the drag direction
      const ax = dy / dist;
      const ay = dx / dist;
      const angle = dist * 0.008;
      const deltaRot = rotationAroundAxis(ax, ay, 0, angle);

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
      const rx = m[0] * x + m[1] * y + m[2] * z;
      const ry = m[3] * x + m[4] * y + m[5] * z;
      const rz = m[6] * x + m[7] * y + m[8] * z;
      return {
        px: cx + rx * radius,
        py: cy + ry * radius,
        z: rz,
      };
    }

    function draw() {
      if (!canvas || !ctx) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const cx = w / 2;
      const cy = h / 2;

      ctx.fillStyle = "#f7f7f5";
      ctx.fillRect(0, 0, w, h);

      const baseRadius = Math.min(w, h) * 0.45;
      const radius = baseRadius * scaleRef.current;

      // Outer skin boundary with subtle glow
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.shadowColor = "rgba(26, 26, 26, 0.25)";
      ctx.shadowBlur = Math.min(24, Math.max(4, radius * 0.08));
      ctx.strokeStyle = "rgba(26, 26, 26, 0.85)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // Minimal wireframe lines
      const latLines = 4;
      const lonLines = 4;
      const segments = 64;

      ctx.strokeStyle = "rgba(26, 26, 26, 0.22)";
      ctx.lineWidth = 0.8;

      for (let i = 1; i < latLines; i++) {
        const phi = (i / latLines) * Math.PI - Math.PI / 2;
        const rLat = Math.cos(phi);
        const y = Math.sin(phi);

        ctx.beginPath();
        for (let s = 0; s <= segments; s++) {
          const theta = (s / segments) * Math.PI * 2;
          const p = project(rLat * Math.cos(theta), y, rLat * Math.sin(theta), radius, cx, cy);
          if (s === 0) ctx.moveTo(p.px, p.py);
          else ctx.lineTo(p.px, p.py);
        }
        ctx.stroke();
      }

      for (let j = 0; j < lonLines; j++) {
        const theta = (j / lonLines) * Math.PI * 2;

        ctx.beginPath();
        for (let s = 0; s <= segments; s++) {
          const phi = (s / segments) * Math.PI - Math.PI / 2;
          const rLat = Math.cos(phi);
          const y = Math.sin(phi);
          const p = project(rLat * Math.cos(theta), y, rLat * Math.sin(theta), radius, cx, cy);
          if (s === 0) ctx.moveTo(p.px, p.py);
          else ctx.lineTo(p.px, p.py);
        }
        ctx.stroke();
      }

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
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="block h-screen w-screen cursor-grab active:cursor-grabbing touch-none select-none"
    />
  );
}