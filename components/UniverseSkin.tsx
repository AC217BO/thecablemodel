"use client";

import { useEffect, useRef, MutableRefObject } from "react";

export type Mat3 = [
  number, number, number,
  number, number, number,
  number, number, number
];

export type RenderEntity = {
  id: string;
  x: number;
  y: number;
  z: number;
  scale: number;
  hasContainer: boolean;
  color: string;
};

export function multiplyMat3(a: Mat3, b: Mat3): Mat3 {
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

export function rotationAroundAxis(ax: number, ay: number, az: number, angle: number): Mat3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  return [
    t * ax * ax + c,      t * ax * ay - s * az, t * ax * az + s * ay,
    t * ax * ay + s * az, t * ay * ay + c,      t * ay * az - s * ax,
    t * ax * az - s * ay, t * ay * az + s * ax, t * az * az + c,
  ];
}

// MetaView camera offset: slightly above (pitch X) and to the right (yaw Y)
const META_CAMERA_MAT: Mat3 = multiplyMat3(
  rotationAroundAxis(1, 0, 0, -0.28),
  rotationAroundAxis(0, 1, 0, -0.42)
);
const META_ZOOM = 0.78;

export default function UniverseSkin({
  scaleRef,
  matRef,
  getEntities,
  showBoundary = false,
  boundaryScale = 0.72,
  skinGapRatio = 0.06,
}: {
  scaleRef: MutableRefObject<number>;
  matRef: MutableRefObject<Mat3>;
  getEntities: () => { entities: RenderEntity[]; boundaryColor: string | null };
  showBoundary?: boolean;
  boundaryScale?: number;
  skinGapRatio?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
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
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = window.devicePixelRatio || 1;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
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

      const ax = -dy / dist;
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

    function projectWithMatrix(
      m: Mat3,
      x: number,
      y: number,
      z: number,
      radius: number,
      cx: number,
      cy: number
    ) {
      return {
        px: cx + (m[0] * x + m[1] * y + m[2] * z) * radius,
        py: cy + (m[3] * x + m[4] * y + m[5] * z) * radius,
        z: m[6] * x + m[7] * y + m[8] * z,
      };
    }

    function drawWireframePass(
      ctx: CanvasRenderingContext2D,
      viewMat: Mat3,
      cx: number,
      cy: number,
      radius: number,
      front: boolean
    ) {
      const latLines = 4;
      const lonLines = 4;
      const segments = 48;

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
          const p = projectWithMatrix(
            viewMat,
            rLat * Math.cos(theta),
            y,
            rLat * Math.sin(theta),
            radius,
            cx,
            cy
          );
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
          const p = projectWithMatrix(
            viewMat,
            rLat * Math.cos(theta),
            y,
            rLat * Math.sin(theta),
            radius,
            cx,
            cy
          );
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

    function drawEntitySphere(
      ctx: CanvasRenderingContext2D,
      viewMat: Mat3,
      cx: number,
      cy: number,
      entityRadius: number
    ) {
      if (entityRadius <= 0) return;

      const skinRadius = entityRadius * (1 + skinGapRatio);

      // Emerging dot state when tiny
      if (skinRadius < 4) {
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(1.2, skinRadius), 0, Math.PI * 2);
        ctx.fillStyle = "rgba(26, 26, 26, 0.85)";
        ctx.fill();
        return;
      }

      // 1. Back half of the skin
      drawWireframePass(ctx, viewMat, cx, cy, skinRadius, false);

      // 2. Empty entity ball inside
      ctx.beginPath();
      ctx.arc(cx, cy, entityRadius, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(26, 26, 26, 0.35)";
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // 3. Translucent membrane wash at the skin radius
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

      // 4. Front half of the skin
      drawWireframePass(ctx, viewMat, cx, cy, skinRadius, true);

      // 5. Outer boundary edge of the skin
      ctx.beginPath();
      ctx.arc(cx, cy, skinRadius, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(26, 26, 26, 0.8)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    function drawScreenPlane(
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      w: number,
      h: number,
      zoom: number
    ) {
      // Pull the screen rectangle back along the UserScreenView camera axis (+z),
      // facing the sphere centered at (0, 0, 0).
      const cameraZ = 1.65;
      const hw = (w * 0.34) * zoom;
      const aspect = h / w;

      const corners = [
        projectWithMatrix(META_CAMERA_MAT, -1, -aspect, cameraZ, hw, cx, cy),
        projectWithMatrix(META_CAMERA_MAT,  1, -aspect, cameraZ, hw, cx, cy),
        projectWithMatrix(META_CAMERA_MAT,  1,  aspect, cameraZ, hw, cx, cy),
        projectWithMatrix(META_CAMERA_MAT, -1,  aspect, cameraZ, hw, cx, cy),
      ];

      // Subtle sightlines from the 4 screen corners toward the sphere's center
      ctx.beginPath();
      for (const c of corners) {
        ctx.moveTo(c.px, c.py);
        ctx.lineTo(cx, cy);
      }
      ctx.strokeStyle = "rgba(26, 26, 26, 0.12)";
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.setLineDash([]);

      // The UserScreenView screen rectangle itself
      ctx.beginPath();
      ctx.moveTo(corners[0].px, corners[0].py);
      ctx.lineTo(corners[1].px, corners[1].py);
      ctx.lineTo(corners[2].px, corners[2].py);
      ctx.lineTo(corners[3].px, corners[3].py);
      ctx.closePath();
      ctx.fillStyle = "rgba(26, 26, 26, 0.04)";
      ctx.fill();
      ctx.strokeStyle = "rgba(26, 26, 26, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    
    function draw() {
      if (!canvas || !ctx) return;
      const parent = canvas.parentElement;
      if (!parent) return;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      const cx = w / 2;
      const cy = h / 2;

      ctx.fillStyle = "#f7f7f5";
      ctx.fillRect(0, 0, w, h);

      const viewZoom = showBoundary ? META_ZOOM : 1;
      const viewMat = showBoundary
        ? multiplyMat3(META_CAMERA_MAT, matRef.current)
        : matRef.current;

      const baseRadius = Math.min(w, h) * 0.45 * viewZoom;
      const universeEntityRadius = baseRadius * scaleRef.current;

      const { entities, boundaryColor } = getEntities();

      // MetaView ONLY: draw the UserScreenView rectangle plane in 3D space
      if (showBoundary) {
        drawScreenPlane(ctx, cx, cy, w, h, viewZoom);
      }

      // MetaView ONLY: fixed boundary sphere lights up with the touching skin's color
      if (showBoundary) {
        const boundaryRadius = baseRadius * boundaryScale;
        ctx.beginPath();
        ctx.arc(cx, cy, boundaryRadius, 0, Math.PI * 2);
        ctx.strokeStyle = boundaryColor ?? "rgba(26, 26, 26, 0.35)";
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = boundaryColor ? 1.8 : 1;
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Draw ALL entities generated by DualSpace (identical monochrome styling)
      for (const entity of entities) {
        const p = projectWithMatrix(
          viewMat,
          entity.x,
          entity.y,
          entity.z,
          universeEntityRadius,
          cx,
          cy
        );
        drawEntitySphere(ctx, viewMat, p.px, p.py, baseRadius * entity.scale);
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
  }, [scaleRef, matRef, getEntities, showBoundary, boundaryScale, skinGapRatio]);

  return (
    <canvas
      ref={canvasRef}
      className="block h-full w-full cursor-grab active:cursor-grabbing touch-none select-none"
    />
  );
}