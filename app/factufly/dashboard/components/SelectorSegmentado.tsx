"use client";
import React from "react";
import { cn } from "@/app/utils/cn";

/** Selector de periodo compacto (Hoy / 7 días / 30 días…), en la cabecera de cada tarjeta. */
export function SelectorSegmentado<T extends string>({
  value,
  onChange,
  opciones,
}: {
  value: T;
  onChange: (v: T) => void;
  opciones: readonly { value: T; label: string }[];
}) {
  return (
    <div className="flex bg-slate-100 rounded-lg p-0.5 gap-0.5 shrink-0" role="tablist">
      {opciones.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap",
            value === o.value ? "bg-white text-brand-blue shadow-sm" : "text-slate-500 hover:text-slate-700",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
