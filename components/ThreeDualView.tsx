"use client";

import { useEffect, useRef, MutableRefObject } from "react";
import * as THREE from "three";

export type RenderEntity = {
  id: string;
  x: number;
  y: number;
  z: number;
  scale: number;
  color: string;
};

export default function ThreeDualView({
  scaleRef,
  getEntities,
  boundaryScale = 0.72,
  skinGapRatio = 0.06,
}: {
  scaleRef: MutableRefObject<number>;
  getEntities: () => { entities: RenderEntity[]; boundaryColor: string | null };
  boundaryScale?: number;
  skinGapRatio?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio || 1);
    renderer.setScissorTest(true);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#f7f7f5");

    // Shared group that rotates when you drag anywhere
    const worldGroup = new THREE.Group();
    worldGroup.rotation.set(0.35, 0.4, 0);
    scene.add(worldGroup);

    // 1. UserScreenView camera (straight-on, looking at origin)
    const userCamera = new THREE.PerspectiveCamera(45, 1, 0.6, 4.5);
    userCamera.position.set(0, 0, 2.8);
    userCamera.lookAt(0, 0, 0);

    // 2. MetaView camera (pulled back, above, and to the right)
    const metaCamera = new THREE.PerspectiveCamera(45, 1, 0.1, 20);
    metaCamera.position.set(2.4, 1.8, 3.6);
    metaCamera.lookAt(0, 0, 0);

    // Real frustum helper showing UserScreenView's camera & screen plane inside MetaView
    const cameraHelper = new THREE.CameraHelper(userCamera);
    scene.add(cameraHelper);

    // Fixed boundary sphere (MetaView only)
    const boundaryGeo = new THREE.SphereGeometry(boundaryScale, 32, 20);
    const boundaryMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color("rgba(26,26,26,1)"),
      wireframe: true,
      transparent: true,
      opacity: 0.22,
    });
    const boundaryMesh = new THREE.Mesh(boundaryGeo, boundaryMat);
    scene.add(boundaryMesh);

    // Shared geometries & monochrome materials for ALL entities (identical look)
    const innerGeo = new THREE.SphereGeometry(1, 24, 16);
    const skinGeo = new THREE.SphereGeometry(1 + skinGapRatio, 16, 12);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0x1a1a1a,
      wireframe: true,
      transparent: true,
      opacity: 0.16,
    });
    const skinMat = new THREE.MeshBasicMaterial({
      color: 0x1a1a1a,
      wireframe: true,
      transparent: true,
      opacity: 0.35,
    });
    const dotGeo = new THREE.SphereGeometry(1, 8, 8);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0x1a1a1a });

    const entityPool: THREE.Group[] = [];
    function ensurePool(count: number) {
      while (entityPool.length < count) {
        const g = new THREE.Group();
        const inner = new THREE.Mesh(innerGeo, innerMat);
        const skin = new THREE.Mesh(skinGeo, skinMat);
        const dot = new THREE.Mesh(dotGeo, dotMat);
        g.add(inner, skin, dot);
        worldGroup.add(g);
        entityPool.push(g);
      }
    }

    // Resize handler
    function resize() {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      const halfW = Math.max(1, w / 2);
      renderer.setSize(w, h);

      userCamera.aspect = halfW / h;
      userCamera.updateProjectionMatrix();
      metaCamera.aspect = halfW / h;
      metaCamera.updateProjectionMatrix();
      cameraHelper.update();
    }
    resize();
    window.addEventListener("resize", resize);

    // Wheel = uniform zoom, Drag = rotate worldGroup
    let dragging = false;
    let last = { x: 0, y: 0 };

    function onWheel(e: WheelEvent) {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.07 : 1 / 1.07;
      scaleRef.current *= factor;
    }
    function onDown(e: PointerEvent) {
      dragging = true;
      last = { x: e.clientX, y: e.clientY };
    }
    function onMove(e: PointerEvent) {
      if (!dragging) return;
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      worldGroup.rotation.y += dx * 0.008;
      worldGroup.rotation.x += dy * 0.008;
    }
    function onUp() {
      dragging = false;
    }

    const dom = renderer.domElement;
    dom.addEventListener("wheel", onWheel, { passive: false });
    dom.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);

    let frameId = 0;
    function animate() {
      const w = container!.clientWidth;
      const h = container!.clientHeight;
      const halfW = Math.floor(w / 2);

      const { entities, boundaryColor } = getEntities();
      ensurePool(entities.length);

      for (let i = 0; i < entityPool.length; i++) {
        const g = entityPool[i];
        if (i >= entities.length) {
          g.visible = false;
          continue;
        }
        const e = entities[i];
        g.visible = true;
        g.position.set(
          e.x * scaleRef.current,
          e.y * scaleRef.current,
          e.z * scaleRef.current
        );
        g.scale.setScalar(e.scale);

        const isTiny = e.scale < 0.02;
        g.children[0].visible = !isTiny; // inner
        g.children[1].visible = !isTiny; // skin
        g.children[2].visible = isTiny;  // dot
      }

      // Highlight boundary color when touched
      if (boundaryColor) {
        boundaryMat.color.set(boundaryColor);
        boundaryMat.opacity = 0.65;
      } else {
        boundaryMat.color.setHex(0x1a1a1a);
        boundaryMat.opacity = 0.22;
      }

      // LEFT: MetaView (shows boundary sphere + UserScreenView camera frustum)
      boundaryMesh.visible = true;
      cameraHelper.visible = true;
      renderer.setViewport(0, 0, halfW, h);
      renderer.setScissor(0, 0, halfW, h);
      renderer.render(scene, metaCamera);

      // RIGHT: UserScreenView (genuine perspective of the camera frustum)
      boundaryMesh.visible = false;
      cameraHelper.visible = false;
      renderer.setViewport(halfW, 0, w - halfW, h);
      renderer.setScissor(halfW, 0, w - halfW, h);
      renderer.render(scene, userCamera);

      frameId = requestAnimationFrame(animate);
    }

    animate();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", resize);
      dom.removeEventListener("wheel", onWheel);
      dom.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      renderer.dispose();
      container.removeChild(dom);
    };
  }, [scaleRef, getEntities, boundaryScale, skinGapRatio]);

  return (
    <div
      ref={containerRef}
      className="relative h-screen w-screen overflow-hidden bg-[#f7f7f5] cursor-grab active:cursor-grabbing touch-none select-none"
    >
      {/* Subtle center divider matching the two views */}
      <div className="pointer-events-none absolute top-0 bottom-0 left-1/2 w-px bg-[#1a1a1a]/15" />
    </div>
  );
}