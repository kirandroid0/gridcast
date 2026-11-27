"use client";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { ChartCard, ErrorBox, gridProps, Loading, Notice, PageHeader, Section, tooltipStyle } from "@/components/ui";
import { Eda, fmt, fmtDate, useJson } from "@/lib/data";

const SEASON_COLORS: Record<string, string> = {
  Winter: "#7dd3fc",
  Spring: "#34d399",
  Summer: "#f97316",
  Monsoon: "#a78bfa",
  "Post-monsoon": "#facc15",
};

const VARIABLES = [
  ["load_mw", "BRPL hourly load (mean of 5-min SLDC readings)", "MW", "Delhi SLDC"],
  ["temp_c", "Air temperature at 2 m", "°C", "Open-Meteo (ERA5-based reanalysis)"],
  ["rh_pct", "Relative humidity at 2 m", "%", "Open-Meteo"],
  ["precip_mm", "Precipitation (rain) in the hour", "mm", "Open-Meteo"],
  ["wind_kmh", "Wind speed at 10 m", "km/h", "Open-Meteo"],
  ["radiation_wm2", "Shortwave (solar) radiation", "W/m²", "Open-Meteo"],
  ["cloud_pct", "Total cloud cover", "%", "Open-Meteo"],
  ["cdh / hdh", "Cooling (T−24 °C) / heating (18 °C−T) degree-hours", "°C·h", "Derived"],
  ["hour, weekday, day-of-year", "Calendar features, sine/cosine encoded", "—", "Derived"],
  ["is_weekend / is_holiday", "Weekend flag; Delhi public holiday flag", "0/1", "Derived (python-holidays, IN-DL)"],
];

export default function DataPage() {
  const e = useJson<Eda>("eda");
  const [range, setRange] = useState<"all" | "365" | "90">("all");
  const daily = useMemo(() => {
    if (!e.data) return [];
    const d = e.data.daily as { date: string; mean: number; max: number; min: number }[];
    return range === "all" ? d : d.slice(-Number(range));
  }, [e.data, range]);

  return (
    <>
      <PageHeader kicker="Data & research" title="Where the data comes from, and what it shows">
        Two public sources, aligned hour by hour in Indian Standard Time.
      </PageHeader>

      <Section title="Sources">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="card">
            <p className="label text-volt-400">Electricity demand — actual BRPL data (public)</p>
            <h3 className="mt-2 text-lg font-medium">Delhi SLDC load data</h3>
            <ul className="mt-3 space-y-1 text-sm text-slate-300">
              <li>Publisher: State Load Despatch Centre, Delhi (Delhi Transco Ltd.)</li>
              <li>Coverage: BRPL discom-level total demand (South & West Delhi), plus all-Delhi and other discoms</li>
              <li>Resolution: 5-minute SCADA readings, MW → aggregated to hourly means</li>
              <li>Access: public daily pages, scraped with <code className="font-mono text-volt-300">src/data_collection.py</code></li>
            </ul>
            <a className="link mt-3 inline-block text-sm" href="https://www.delhisldc.org/Loaddata.aspx?mode=01/11/2025" target="_blank" rel="noreferrer">
              delhisldc.org load data page
            </a>
          </div>
          <div className="card">
            <p className="label text-amber-400">Weather — external data</p>
            <h3 className="mt-2 text-lg font-medium">Open-Meteo Historical Weather API</h3>
            <ul className="mt-3 space-y-1 text-sm text-slate-300">
              <li>Point: 28.56° N, 77.12° E (approximate centre of BRPL&apos;s service area)</li>
              <li>Resolution: hourly, reanalysis-based (not a single physical weather station)</li>
              <li>Variables: temperature, humidity, dew point, rain, wind, solar radiation, cloud</li>
              <li>Licence: CC BY 4.0</li>
            </ul>
            <a className="link mt-3 inline-block text-sm" href="https://open-meteo.com/en/docs/historical-weather-api" target="_blank" rel="noreferrer">
              open-meteo.com historical API
            </a>
          </div>
        </div>
        <div className="mt-4">
          <Notice>
            The load series is BRPL&apos;s aggregate demand as metered by SLDC at the transmission–distribution interface. It is{" "}
            <strong>not</strong> household smart-meter data and not feeder-level data, which BSES does not publish. No data in this
            project was obtained from BSES directly. We also reviewed the UCI household power dataset (one house in France), but did not use it:
            discom-level Delhi data is a far better match for this problem.
          </Notice>
        </div>
      </Section>

      {e.loading ? (
        <Section title="Dataset summary"><Loading /></Section>
      ) : e.error ? (
        <Section title="Dataset summary"><ErrorBox message={e.error} /></Section>
      ) : (
        <>
          <Section title="Dataset summary">
            <div className="card overflow-x-auto p-0">
              <table className="w-full text-sm">
                <tbody>
                  {[
                    ["Period", `${fmtDate(e.data.summary.start)} – ${fmtDate(e.data.summary.end)}`],
                    ["Raw 5-minute rows downloaded", fmt(e.data.quality.raw_rows)],
                    ["Hourly observations after cleaning", fmt(e.data.summary.hours)],
                    ["Missing 5-min slots (site gaps)", fmt(e.data.quality.missing_5min_slots)],
                    ["Readings removed as outliers (zero / spike / frozen)", `${fmt(e.data.quality.outliers_zero_or_negative)} / ${fmt(e.data.quality.outliers_spike)} / ${fmt(e.data.quality.outliers_frozen)}`],
                    ["Hours interpolated (gap ≤ 3 h)", fmt(e.data.quality.hours_interpolated_short_gap)],
                    ["Hours filled from previous week (longer gaps)", fmt(e.data.quality.hours_filled_weekly_seasonal)],
                    ["Delhi public holiday days in period", fmt(e.data.summary.holiday_days)],
                  ].map(([k, v]) => (
                    <tr key={k} className="border-b border-ink-800">
                      <td className="px-4 py-2.5 text-slate-400">{k}</td>
                      <td className="px-4 py-2.5 tabular-nums text-white">{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-sm text-slate-400">
              Filled hours are used only as model inputs; they are never used as training targets or to score a forecast.
            </p>
          </Section>

          <Section title="Variables">
            <div className="card overflow-x-auto p-0">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-ink-700 text-left text-slate-400">
                    <th className="px-4 py-3 font-medium">Variable</th>
                    <th className="px-4 py-3 font-medium">Description</th>
                    <th className="px-4 py-3 font-medium">Unit</th>
                    <th className="px-4 py-3 font-medium">Source</th>
                  </tr>
                </thead>
                <tbody>
                  {VARIABLES.map((r) => (
                    <tr key={r[0]} className="border-b border-ink-800">
                      <td className="px-4 py-2 font-mono text-volt-300">{r[0]}</td>
                      <td className="px-4 py-2">{r[1]}</td>
                      <td className="px-4 py-2 text-slate-400">{r[2]}</td>
                      <td className="px-4 py-2 text-slate-400">{r[3]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section title="Patterns in the data">
            <div className="grid gap-5">
              <ChartCard
                title="Daily BRPL load and temperature-driven seasonality"
                caption={
                  <span className="flex flex-wrap items-center gap-2">
                    Daily mean, max and min of hourly load.
                    {(["all", "365", "90"] as const).map((r) => (
                      <button
                        key={r}
                        onClick={() => setRange(r)}
                        className={`rounded px-2 py-0.5 text-xs ${range === r ? "bg-volt-500 text-white" : "bg-ink-700 text-slate-300"}`}
                      >
                        {r === "all" ? "All" : `Last ${r} days`}
                      </button>
                    ))}
                  </span>
                }
              >
                <ResponsiveContainer>
                  <LineChart data={daily}>
                    <CartesianGrid {...gridProps} />
                    <XAxis dataKey="date" tickFormatter={(d) => fmtDate(d)} minTickGap={50} />
                    <YAxis unit=" MW" width={70} />
                    <Tooltip {...tooltipStyle} labelFormatter={(d) => fmtDate(String(d))} formatter={(v: number) => `${fmt(v)} MW`} />
                    <Legend />
                    <Line isAnimationActive={false} dataKey="max" name="Daily max" stroke="#f97316" dot={false} strokeWidth={1} />
                    <Line isAnimationActive={false} dataKey="mean" name="Daily mean" stroke="#38bdf8" dot={false} strokeWidth={1.6} />
                    <Line isAnimationActive={false} dataKey="min" name="Daily min" stroke="#64748b" dot={false} strokeWidth={1} />
                  </LineChart>
                </ResponsiveContainer>
              </ChartCard>

              <div className="grid gap-5 lg:grid-cols-2">
                <ChartCard title="Average daily profile by season" caption="Mean load at each hour of the day (IST).">
                  <ResponsiveContainer>
                    <LineChart data={e.data.hourly_profile}>
                      <CartesianGrid {...gridProps} />
                      <XAxis dataKey="hour" tickFormatter={(h) => `${h}:00`} />
                      <YAxis unit=" MW" width={70} />
                      <Tooltip {...tooltipStyle} labelFormatter={(h) => `${h}:00`} formatter={(v: number) => `${fmt(v)} MW`} />
                      <Legend />
                      {Object.keys(SEASON_COLORS)
                        .filter((s) => e.data.hourly_profile[0]?.[s] !== undefined)
                        .map((s) => (
                          <Line isAnimationActive={false} key={s} dataKey={s} stroke={SEASON_COLORS[s]} dot={false} strokeWidth={1.6} />
                        ))}
                    </LineChart>
                  </ResponsiveContainer>
                </ChartCard>
                <ChartCard title="Load rises sharply with temperature" caption="Mean load in 2 °C temperature bins (bars show hours in each bin).">
                  <ResponsiveContainer>
                    <ComposedChart data={e.data.temp_bins}>
                      <CartesianGrid {...gridProps} />
                      <XAxis dataKey="temp" />
                      <YAxis yAxisId="l" unit=" MW" width={70} />
                      <YAxis yAxisId="c" orientation="right" width={50} />
                      <Tooltip {...tooltipStyle} />
                      <Legend />
                      <Bar isAnimationActive={false} yAxisId="c" dataKey="count" name="Hours" fill="#263354" />
                      <Line isAnimationActive={false} yAxisId="l" dataKey="mean" name="Mean load (MW)" stroke="#38bdf8" strokeWidth={2} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </ChartCard>
                <ChartCard title="Temperature vs load (sampled hours)" caption="Each dot is one sampled hour; orange = relative humidity below 50%, blue = 50% or above.">
                  <ResponsiveContainer>
                    <ScatterChart>
                      <CartesianGrid {...gridProps} />
                      <XAxis dataKey="temp" type="number" unit="°C" domain={["dataMin", "dataMax"]} />
                      <YAxis dataKey="load" type="number" unit=" MW" width={70} domain={["auto", "auto"]} />
                      <ZAxis range={[10, 10]} />
                      <Tooltip {...tooltipStyle} cursor={{ strokeDasharray: "3 3" }} />
                      <Scatter isAnimationActive={false} data={e.data.temp_scatter.filter((p: { rh: number }) => p.rh < 50)} name="RH < 50%" fill="#f97316" fillOpacity={0.5} />
                      <Scatter isAnimationActive={false} data={e.data.temp_scatter.filter((p: { rh: number }) => p.rh >= 50)} name="RH ≥ 50%" fill="#38bdf8" fillOpacity={0.5} />
                      <Legend />
                    </ScatterChart>
                  </ResponsiveContainer>
                </ChartCard>
                <ChartCard title="Weekly pattern" caption="Mean load by day of week.">
                  <ResponsiveContainer>
                    <BarChart data={e.data.weekly}>
                      <CartesianGrid {...gridProps} />
                      <XAxis dataKey="day" />
                      <YAxis unit=" MW" width={70} domain={[0, "auto"]} />
                      <Tooltip {...tooltipStyle} formatter={(v: number) => `${fmt(v)} MW`} />
                      <Bar isAnimationActive={false} dataKey="mean" fill="#38bdf8" />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
                <ChartCard title="Monthly mean and peak" caption="Averaged over all years in the dataset.">
                  <ResponsiveContainer>
                    <BarChart data={e.data.monthly}>
                      <CartesianGrid {...gridProps} />
                      <XAxis dataKey="month" />
                      <YAxis unit=" MW" width={70} />
                      <Tooltip {...tooltipStyle} formatter={(v: number) => `${fmt(v)} MW`} />
                      <Legend />
                      <Bar isAnimationActive={false} dataKey="mean" name="Mean" fill="#38bdf8" />
                      <Bar isAnimationActive={false} dataKey="max" name="Peak" fill="#f97316" />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
                <ChartCard title="Missing and imputed hours by month" caption="Share of hours without valid SLDC data, and share filled.">
                  <ResponsiveContainer>
                    <BarChart data={e.data.missing_by_month}>
                      <CartesianGrid {...gridProps} />
                      <XAxis dataKey="month" minTickGap={20} />
                      <YAxis unit="%" width={50} />
                      <Tooltip {...tooltipStyle} formatter={(v: number) => `${fmt(v, 2)}%`} />
                      <Legend />
                      <Bar isAnimationActive={false} dataKey="missing" name="Missing" fill="#ef4444" />
                      <Bar isAnimationActive={false} dataKey="imputed" name="Imputed" fill="#f59e0b" />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
              </div>
            </div>
          </Section>
        </>
      )}

      <Section title="Preprocessing">
        <ol className="prose-body list-decimal space-y-2 pl-5 text-slate-300">
          <li>Parse SLDC date + time slot as IST timestamps; drop duplicate timestamps; reindex to a complete 5-minute grid.</li>
          <li>Remove telemetry faults: zero/negative readings, spikes deviating &gt;20% from the 1-hour rolling median, and frozen values repeated for ≥1 hour.</li>
          <li>Aggregate to hourly means (= MWh per hour). An hour needs ≥6 valid 5-minute readings, otherwise it is marked missing.</li>
          <li>Fill gaps ≤3 h by time interpolation and longer gaps with the same hour one week earlier; every filled hour is flagged and excluded from training targets and evaluation.</li>
          <li>Join Open-Meteo hourly weather on the same IST hour (India has no daylight saving, so no clock shifts).</li>
          <li>Add calendar features (sine/cosine hour, weekday, day-of-year; weekend; Delhi holidays) and cooling/heating degree-hours.</li>
        </ol>
      </Section>

      <Section title="Limitations of the data">
        <ul className="prose-body">
          <li>SLDC real-time data is published &ldquo;for monitoring purpose&rdquo;; it is SCADA telemetry, not the final settlement meter data.</li>
          <li>Weather is a single reanalysis grid point, not station observations, and BRPL covers ~690 km² with local variation.</li>
          <li>Two years of data cover each season only twice, so rare extremes (record heatwaves) are thin in the training set.</li>
          <li>Aggregate discom load hides feeder-level behaviour, rooftop-solar netting and load-shedding events.</li>
        </ul>
      </Section>
    </>
  );
}
