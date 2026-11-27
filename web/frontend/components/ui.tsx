"use client";
import { motion } from "framer-motion";
import { AlertTriangle, Loader2 } from "lucide-react";
import type { ReactNode } from "react";

export function PageHeader({ kicker, title, children }: { kicker: string; title: string; children?: ReactNode }) {
  return (
    <header className="border-b border-ink-700 bg-gradient-to-b from-ink-900 to-ink-950">
      <div className="mx-auto max-w-6xl px-5 py-14 md:py-20">
        <p className="label text-volt-400">{kicker}</p>
        <h1 className="mt-3 text-3xl font-semibold md:text-5xl">{title}</h1>
        {children && <div className="mt-4 max-w-3xl text-lg text-slate-300">{children}</div>}
      </div>
    </header>
  );
}

export function Section({ title, id, children, intro }: { title: string; id?: string; children: ReactNode; intro?: ReactNode }) {
  return (
    <motion.section
      id={id}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.45 }}
      className="mx-auto max-w-6xl px-5 py-10"
    >
      <h2 className="text-2xl font-semibold md:text-3xl">{title}</h2>
      {intro && <div className="mt-2 max-w-3xl text-slate-400">{intro}</div>}
      <div className="mt-6">{children}</div>
    </motion.section>
  );
}

export function Stat({ label, value, unit, sub }: { label: string; value: string; unit?: string; sub?: ReactNode }) {
  return (
    <div className="card">
      <p className="label">{label}</p>
      <p className="mt-2 text-3xl font-semibold text-white">
        {value}
        {unit && <span className="ml-1 text-base font-normal text-slate-400">{unit}</span>}
      </p>
      {sub && <p className="mt-1 text-sm text-slate-400">{sub}</p>}
    </div>
  );
}

export function ChartCard({ title, caption, children, height = 320 }: { title: string; caption?: ReactNode; children: ReactNode; height?: number }) {
  return (
    <figure className="card">
      <figcaption className="mb-3">
        <p className="font-medium text-white">{title}</p>
        {caption && <p className="mt-1 text-sm text-slate-400">{caption}</p>}
      </figcaption>
      <div style={{ height }}>{children}</div>
    </figure>
  );
}

export function Loading({ what = "data" }: { what?: string }) {
  return (
    <div className="flex items-center gap-2 py-10 text-slate-400" role="status">
      <Loader2 className="h-4 w-4 animate-spin" /> Loading {what}…
    </div>
  );
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-950/40 p-4 text-red-200" role="alert">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" }) {
  const c = tone === "warn" ? "border-amber-500/40 bg-amber-950/30 text-amber-100" : "border-volt-500/40 bg-sky-950/30 text-sky-100";
  return <div className={`rounded-lg border p-4 text-sm leading-relaxed ${c}`}>{children}</div>;
}

export const tooltipStyle = {
  contentStyle: { background: "#0b1220", border: "1px solid #263354", borderRadius: 8, fontSize: 12 },
  labelStyle: { color: "#e2e8f0" },
  itemStyle: { padding: 0 },
};
export const gridProps = { stroke: "#1a2540", strokeDasharray: "3 3" };
