"use client";

import { Home, User, Users, Plane, Briefcase } from "lucide-react";
import { BRAND } from "@/lib/brand";

/** Minimal ledger/coin emblem for बही-खाता */
export function BrandMark({ size = 34, inverted = false }: { size?: number; inverted?: boolean }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-xl transition ${
        inverted ? "bg-white text-brand" : "bg-brand text-white"
      }`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        width={Math.round(size * 0.56)}
        height={Math.round(size * 0.56)}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="4.5" strokeDasharray="3 2.5" />
        <path d="M12 7.5V16.5" />
      </svg>
    </span>
  );
}

export function BrandLogo({ inverted = false }: { inverted?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <BrandMark size={34} inverted={inverted} />
      <span
        className={`text-[20px] font-extrabold leading-none tracking-[-0.01em] ${
          inverted ? "text-white" : "text-ink"
        }`}
      >
        {BRAND.name}
      </span>
    </span>
  );
}

export function MunimAvatar({ size = 36 }: { size?: number }) {
  return (
    <span className="relative inline-flex shrink-0">
      <span
        className="inline-flex items-center justify-center rounded-xl bg-brand font-bold text-white"
        style={{ width: size, height: size, fontSize: Math.round(size * 0.44) }}
        aria-hidden="true"
      >
        मु
      </span>
      <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#22a06b]" />
    </span>
  );
}

export function UserAvatar({
  name,
  color = "#0f4c3a",
  size = 32,
}: {
  name: string;
  color?: string;
  size?: number;
}) {
  const initial = (name || "?").slice(0, 1).toUpperCase();
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white"
      style={{
        width: size,
        height: size,
        backgroundColor: color,
        fontSize: Math.max(11, Math.round(size * 0.42)),
      }}
      title={name}
    >
      {initial}
    </span>
  );
}

export function SpaceIcon({ icon, className = "h-4 w-4" }: { icon: string; className?: string }) {
  switch (icon) {
    case "user":
      return <User className={className} />;
    case "users":
      return <Users className={className} />;
    case "plane":
      return <Plane className={className} />;
    case "briefcase":
      return <Briefcase className={className} />;
    default:
      return <Home className={className} />;
  }
}
