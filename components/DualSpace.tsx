"use client";

import { useRef } from "react";
import UniverseSkin, {
  Mat3,
  multiplyMat3,
  rotationAroundAxis,
} from "@/components/UniverseSkin";

export default function DualSpace() {
  // Shared interaction state — both views read and mutate the exact same refs
  const scaleRef = useRef(0.35);
  const matRef = useRef<Mat3>(
    multiplyMat3(
      rotationAroundAxis(1, 0, 0, 0.35),
      rotationAroundAxis(0, 1, 0, 0.4)
    )
  );

  return (
    <div className="grid h-screen w-screen grid-cols-2 overflow-hidden bg-[#f7f7f5]">
      {/* Left: MetaView */}
      <section className="relative h-full w-full overflow-hidden border-r border-[#1a1a1a]/15">
        <UniverseSkin scaleRef={scaleRef} matRef={matRef} />
      </section>

      {/* Right: UserScreenView */}
      <section className="relative h-full w-full overflow-hidden">
        <UniverseSkin scaleRef={scaleRef} matRef={matRef} />
      </section>
    </div>
  );
}