"use client";

import { useEffect, useRef } from "react";

/**
 * Genesis View: The Universe entity sitting in light Nothingness (0).
 * - Scroll scales the entity itself (no camera movement in nothingness).
 * - Drag rotates the entity around its own center (no orbiting in nothingness).
 * - The wireframe + subtle glow is the "skin" wrapped around the empty ball.
 */
export default function UniverseSkin() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Entity-owned state (lives on the sphere itself, not a camera)
  const scaleRef = useRef(0.18); // starts distant
  const rotRef = useRef({ x: 0.35, y: 0.4 });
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
      // Zoom alters ONLY the entity's own scale (infinitely)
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
      // Drag rotates ONLY the entity around itself
      rotRef.current.y += dx * 0.008;
      rotRef.current.x += dy * 0.008;
    }

    function handlePointerUp() {
      draggingRef.current = false;
    }

    canvas.addEventListener("wheel", handleWheel, { passive: false });
    canvas.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);

    // 3D -> 2D projection helper for a point on a unit sphere
    function project(x: number, y: number, z: number, radius: number, cx: number, cy: number) {
      const rx = rotRef.current.x;
      const ry = rotRef.current.y;

      // Rotate around Y
      const x1 = x * Math.cos(ry) - z * Math.sin(ry);
      const z1 = x * Math.sin(ry) + z * Math.cos(ry);

      // Rotate around X
      const y2 = y * Math.cos(rx) - z1 * Math.sin(rx);
      const z2 = y * Math.sin(rx) + z1 * Math.cos(rx);

      return {
        px: cx + x1 * radius,
        py: cy + y2 * radius,
        z: z2,
      };
    }

    function draw() {
      if (!canvas || !ctx) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const cx = w / 2;
      const cy = h / 2;

      // Light nothingness backdrop
      ctx.fillStyle = "#f7f7f5";
      ctx.fillRect(0, 0, w, h);

      const baseRadius = Math.min(w, h) * 0.45;
      const radius = baseRadius * scaleRef.current;

      // --- THE SKIN (relationship boundary) ---
      // Subtle glow shining slightly inward and outward from the boundary
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.shadowColor = "rgba(26, 26, 26, 0.25)";
      ctx.shadowBlur = Math.min(24, Math.max(4, radius * 0.08));
      ctx.strokeStyle = "rgba(26, 26, 26, 0.85)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // Wireframe latitude & longitude lines defining the 3D skin
      const latLines = 10;
      const lonLines = 12;
      const segments = 64;

      ctx.strokeStyle = "rgba(26, 26, 26, 0.22)";
      ctx.lineWidth = 0.8;

      // Latitudes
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

      // Longitudes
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