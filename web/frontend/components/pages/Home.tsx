"use client";
import { motion } from "framer-motion";
import { Activity, ArrowRight, BarChart3, Brain, CloudSun, Database, FileText, Info } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";
import { ErrorBox, Loading, Notice, Section, Stat } from "@/components/ui";
import { Eda, fmt, fmtDate, Metrics, MODEL_ORDER, useJson } from "@/lib/data";

export default function Home() {
  const m = useJson<Metrics>("metrics");
  const e = useJson<Eda>("eda");

  return (
    <>
      <header className="relative overflow-hidden border-b border-ink-700">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(14,165,233,0.18),transparent_60%)]" />
        <div className="relative mx-auto max-w-6xl px-5 py-20 md:py-28">
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="label text-volt-400">
            LSTM · Short-term load forecasting · BSES Rajdhani (BRPL), Delhi
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="mt-4 max-w-4xl text-4xl font-semibold leading-tight md:text-6xl"
          >
            Predicting Tomorrow&apos;s Energy Demand, Today.
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="mt-5 max-w-3xl text-lg text-slate-300"
          >
            An LSTM-powered short-term electricity demand forecasting system designed to explore smarter and more efficient grid
            management for BSES Rajdhani.
          </motion.p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/dashboard" className="inline-flex items-center gap-2 rounded-lg bg-volt-500 px-4 py-2.5 font-medium text-white hover:bg-volt-400">
              Open the forecasting dashboard <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/performance" className="inline-flex items-center gap-2 rounded-lg border border-ink-600 px-4 py-2.5 text-slate-200 hover:border-volt-400">
              See model performance
            </Link>
          </div>
        </div>
      </header>

      <Section title="What this project does">
        <div className="grid gap-6 md:grid-cols-2">
          <div className="prose-body">
            <p>
              Distribution utilities like BRPL buy power a day ahead and balance supply every 15 minutes. Better short-term demand
              forecasts mean less expensive last-minute procurement, fewer deviation penalties, and better planning of feeders and
              substations.
            </p>
            <p>
              We trained a <strong>multivariate LSTM</strong> on BRPL&apos;s own published hourly load (from the Delhi State Load
              Despatch Centre) together with Delhi weather, and forecast the next <strong>1, 6 and 24 hours</strong>. Every model is
              tested on a held-out period it never saw, and compared against five standard baselines.
            </p>
          </div>
          <Notice>
            <span className="flex gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <strong>Data provenance.</strong> The load series is the BRPL discom-level demand that Delhi SLDC publishes publicly at
                5-minute resolution. We did <strong>not</strong> use any confidential BSES data (smart-meter, feeder or consumer
                records). This is an academic prototype, not an operational BRPL system.
              </span>
            </span>
          </Notice>
        </div>
      </Section>

      <Section title="Dataset at a glance">
        {e.loading ? (
          <Loading what="dataset summary" />
        ) : e.error ? (
          <ErrorBox message={e.error} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Coverage" value={`${fmtDate(e.data.summary.start)}`} sub={`to ${fmtDate(e.data.summary.end)}`} />
            <Stat label="Hourly observations" value={fmt(e.data.summary.hours)} sub="after cleaning and aggregation" />
            <Stat label="Mean BRPL load" value={fmt(e.data.summary.mean_mw)} unit="MW" sub={`range ${fmt(e.data.summary.min_mw)}–${fmt(e.data.summary.max_mw)} MW`} />
            <Stat label="Highest hourly load" value={fmt(e.data.summary.max_mw)} unit="MW" sub={new Date(e.data.summary.max_time).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", hour12: false })} />
          </div>
        )}
      </Section>

      <Section title="Test-set performance" intro="Measured on the held-out test period only. Lower MAE and MAPE are better; the best model for each horizon is highlighted.">
        {m.loading ? (
          <Loading what="evaluation results" />
        ) : m.error ? (
          <ErrorBox message={m.error} />
        ) : (
          <SummaryTable m={m.data!} />
        )}
      </Section>

      <Section title="Explore">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { href: "/data", icon: Database, t: "Data & research", d: "Sources, cleaning, and what the data shows." },
            { href: "/methodology", icon: Brain, t: "Methodology", d: "Pipeline, LSTM architecture and training setup." },
            { href: "/dashboard", icon: Activity, t: "Forecasting dashboard", d: "Interactive history, test forecasts and a 24-hour forecast." },
            { href: "/performance", icon: BarChart3, t: "Model performance", d: "Metrics, baselines, error analysis, training curves." },
            { href: "/findings", icon: CloudSun, t: "Findings", d: "Demand patterns, weather effects, limitations, next steps." },
            { href: "/about", icon: FileText, t: "About", d: "Objectives, stack, team and references." },
          ].map(({ href, icon: Icon, t, d }) => (
            <Link key={href} href={href} className="card group transition hover:border-volt-500/60">
              <Icon className="h-5 w-5 text-volt-400" />
              <p className="mt-3 font-medium text-white group-hover:text-volt-300">{t}</p>
              <p className="mt-1 text-sm text-slate-400">{d}</p>
            </Link>
          ))}
        </div>
      </Section>
    </>
  );
}

export function SummaryTable({ m }: { m: Metrics }) {
  const hs = Object.keys(m.horizons);
  return (
    <div className="card overflow-x-auto p-0">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-ink-700 text-left text-slate-400">
            <th className="px-4 py-3 font-medium">Model</th>
            {hs.map((h) => (
              <th key={h} className="px-4 py-3 font-medium" colSpan={2}>
                {h} h ahead <span className="font-normal text-slate-500">MAE (MW) · MAPE</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {MODEL_ORDER.map((k) => (
            <tr key={k} className={`border-b border-ink-800 ${k === "lstm" ? "bg-sky-950/20" : ""}`}>
              <td className="px-4 py-2.5 font-medium text-white">{m.model_names[k]}</td>
              {hs.map((h) => {
                const best = MODEL_ORDER.reduce((a, b) => (m.horizons[h][b].all.MAE < m.horizons[h][a].all.MAE ? b : a));
                const v = m.horizons[h][k].all;
                return (
                  <Fragment key={h}>
                    <td className={`px-4 py-2.5 tabular-nums ${best === k ? "font-semibold text-volt-300" : ""}`}>{fmt(v.MAE, 1)}</td>
                    <td className={`px-4 py-2.5 tabular-nums text-slate-400 ${best === k ? "text-volt-300" : ""}`}>{fmt(v.MAPE, 2)}%</td>
                  </Fragment>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
