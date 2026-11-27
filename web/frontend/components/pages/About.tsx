"use client";
import { ExternalLink, Github } from "lucide-react";
import { PageHeader, Section } from "@/components/ui";
import { SITE } from "@/lib/data";

const TEAM = [
  ["Kiranpreet K Singh", "1025090083"],
  ["Mayank Chawla", "1025090085"],
  ["Parth Bindal", "1025090081"],
  ["Rayhan Ullah Khan", "1025090070"],
  ["Devashish Pandey", "1025090069"],
  ["Aarav Srivastava", "1025090058"],
];

const STACK = [
  ["Data & ML", "Python, pandas, NumPy, scikit-learn, TensorFlow/Keras, XGBoost, Matplotlib, Seaborn"],
  ["Website", "Next.js (TypeScript), Tailwind CSS, Recharts, Framer Motion, Lucide icons"],
  ["Hosting", "Vercel (static JSON results served with the site; no live inference server)"],
];

const REFS = [
  ["State Load Despatch Centre, Delhi — real-time / historical load data", "https://www.delhisldc.org/Loaddata.aspx?mode=01/11/2025"],
  ["Open-Meteo Historical Weather API (CC BY 4.0)", "https://open-meteo.com/en/docs/historical-weather-api"],
  ["python-holidays — India / Delhi public holiday calendar", "https://github.com/vacanza/holidays"],
  ["Hochreiter & Schmidhuber (1997), Long Short-Term Memory, Neural Computation 9(8)", "https://doi.org/10.1162/neco.1997.9.8.1735"],
  ["Hyndman & Athanasopoulos, Forecasting: Principles and Practice (3rd ed.)", "https://otexts.com/fpp3/"],
];

export default function About() {
  return (
    <>
      <PageHeader kicker="About the project" title="GridCast">
        An academic engineering project on short-term electricity demand forecasting for BSES Rajdhani Power Limited.
      </PageHeader>
      <Section title="Problem statement">
        <blockquote className="card border-l-4 border-l-volt-500 text-slate-200">
          BSES Rajdhani Power Ltd. requires accurate short-term electricity demand forecasting to ensure efficient grid management. An
          LSTM-based forecasting system should be developed to predict future energy demand, using household energy consumption and
          weather data.
        </blockquote>
        <p className="mt-4 max-w-3xl text-slate-300">
          Instead of household data, we used BRPL&apos;s own discom-level demand published by Delhi SLDC. It is public, measured in Delhi,
          and measures exactly the quantity BRPL has to forecast, so no proxy was needed. Household smart-meter data would be a natural
          addition if BRPL made it available.
        </p>
      </Section>
      <Section title="Objectives">
        <ul className="prose-body">
          <li>Collect and document a reproducible dataset of BRPL load and Delhi weather from public sources.</li>
          <li>Clean, explore and explain the drivers of BRPL demand.</li>
          <li>Build a multivariate LSTM forecasting 1, 6 and 24 hours ahead without data leakage.</li>
          <li>Benchmark honestly against persistence, seasonal naive, linear regression and XGBoost.</li>
          <li>Communicate the results, and what remains unvalidated, on a public website.</li>
        </ul>
      </Section>
      <Section title="Technology stack">
        <div className="grid gap-4 md:grid-cols-3">
          {STACK.map(([a, b]) => (
            <div key={a} className="card">
              <p className="label">{a}</p>
              <p className="mt-2 text-sm text-slate-300">{b}</p>
            </div>
          ))}
        </div>
      </Section>
      <Section title="Research methodology">
        <p className="max-w-3xl text-slate-300">
          Public data collection → cleaning with every transformation logged → exploratory analysis → chronological train / validation /
          test split → LSTM hyper-parameter search on validation data only → single final evaluation on the test period against five
          baselines. See the Methodology page for details.
        </p>
      </Section>
      <Section title="Team">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TEAM.map(([n, r]) => (
            <div key={r} className="card">
              <p className="font-medium text-white">{n}</p>
              <p className="text-sm text-slate-400">Roll no. {r}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm text-slate-500">Institution / course / supervisor: [to be added]</p>
      </Section>
      <Section title="Code & references">
        <a href={SITE.repo} target="_blank" rel="noreferrer" className="card mb-5 inline-flex items-center gap-2 hover:border-volt-500/60">
          <Github className="h-5 w-5" /> {SITE.repo.replace("https://", "")}
        </a>
        <ul className="space-y-2 text-sm">
          {REFS.map(([t, u]) => (
            <li key={u}>
              <a className="link inline-flex items-center gap-1" href={u} target="_blank" rel="noreferrer">
                {t} <ExternalLink className="h-3 w-3" />
              </a>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
