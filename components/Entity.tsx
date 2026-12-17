"use client";

export default function Entity({
  name,
  className = "",
  style,
}: {
  name: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      style={style}
      className={`flex items-center justify-center overflow-hidden border border-[#1a1a1a] ${className}`}
    >
      <span className="px-3 text-center text-[14px] leading-tight text-[#1a1a1a] break-words">
        {name}
      </span>
    </div>
  );
}
