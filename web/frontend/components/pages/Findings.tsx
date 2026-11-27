"use client";
import { CheckCircle2, CircleDashed } from "lucide-react";
import { ErrorBox, Loading, Notice, PageHeader, Section } from "@/components/ui";
import { Metrics, useJson } from "@/lib/data";
import { SummaryTable } from "./Home";

function Point({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card">
      <p className="font-medium text-white">{title}</p>
      <div className="mt-2 text-sm leading-relaxed text-slate-300">{children}</div>
    </div>
  );
}

export default function Findings() {
  const m = useJson<Metrics>("metrics");
  return (
    <>
      <PageHeader kicker="Findings & conclusion" title="What we learned">
        Patterns in two years of BRPL demand, how well the models forecast it, and what it would take to make this operational.
      </PageHeader>

      <Section title="Consumption patterns">
        <div className="grid gap-4 md:grid-cols-2">
          <Point title="Monsoon and summer dominate">
            Average load is highest in the monsoon (Jul–Sep, ≈2,480 MW) and summer (Apr–Jun, ≈2,310 MW) and lowest in spring (≈1,390 MW)
            and winter (≈1,450 MW). July averages ≈2,600 MW at ≈30 °C and 78% humidity, while April averages ≈1,900 MW at a similar
            ≈30 °C but 32% humidity — suggesting humid heat drives much more cooling demand than dry heat.
          </Point>
          <Point title="Two daily peak regimes">
            In hot months the daily peak comes late at night — 10 pm to midnight on about 320 of 730 days — as homes cool down for
            sleep. In winter and spring the peak moves to around 10 am (186 days); on about 95 days it falls at 6–7 pm.
          </Point>
          <Point title="Record peak during the 2025 heatwave">
            The highest hourly load in the dataset is 3,912 MW at 11 pm on 12 June 2025. Summer 2026 reached 3,839 MW (29 June, 3 pm).
          </Point>
          <Point title="Year-on-year growth">
            Mean load from May to August rose from ≈2,400 MW in 2025 to ≈2,640 MW in 2026 (+10%). Forecasting models must handle this
            growth — it is the main reason the LSTM predicts change from the current load rather than absolute load.
          </Point>
          <Point title="Weekly and holiday effects are small">
            Weekend load averages ≈1,890 MW vs ≈1,960 MW on weekdays (−3.6%), and Delhi public holidays ≈1,870 MW. BRPL&apos;s largely
            residential load makes weather a much stronger driver than the working week.
          </Point>
          <Point title="Temperature is the key weather driver">
            Hourly load correlates at r = 0.70 with temperature, but only −0.11 with relative humidity on its own (humidity matters in
            combination with heat, see above). Load is fairly flat between ~8 °C and 22 °C (≈1,300–1,450 MW), rises steeply from about
            24 °C, and reaches ≈3,100 MW above 42 °C. The coldest hours (&lt;6 °C) show a small heating uptick.
          </Point>
        </div>
      </Section>

      <Section title="Model results" intro="Test period: 14 Jul – 31 Oct 2026 (monsoon and post-monsoon), never seen during training or model selection.">
        {m.loading ? <Loading /> : m.error ? <ErrorBox message={m.error} /> : <SummaryTable m={m.data!} />}
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <Point title="1 hour ahead: LSTM ≈ linear regression">
            The LSTM has the lowest MAE (42.8 MW, 1.76% MAPE), but linear regression is essentially tied (43.1 MW) and has a slightly
            lower RMSE. Both roughly halve the error of persistence (75.9 MW).
          </Point>
          <Point title="6 hours ahead: LSTM is best">
            LSTM MAE 106.3 MW vs 108.9 MW (linear regression), 117.4 MW (XGBoost) and 134.9 MW (same hour yesterday). The LSTM also
            has the lowest peak-hour error at this horizon (126 MW).
          </Point>
          <Point title="24 hours ahead: the LSTM does not win">
            Linear regression (128.8 MW) and &ldquo;same hour yesterday&rdquo; (130.4 MW) beat the LSTM (134.4 MW). On peak hours the
            LSTM under-forecasts by ≈170 MW on average. Without weather forecasts for tomorrow, yesterday&apos;s load remains a strong
            day-ahead benchmark.
          </Point>
        </div>
        <div className="mt-4">
          <Notice tone="warn">
            <strong>XGBoost at 24 h:</strong> MAE 196.8 MW, with a systematic under-forecast of ≈300 MW in July 2026. Tree models
            cannot extrapolate the 2025→2026 growth: they predict levels learned from last year. Models that work relative to the current
            load (seasonal naive, the LSTM, linear regression on lags) cope better.
          </Notice>
        </div>
      </Section>

      <Section title="Applications for distribution grid management">
        <ul className="prose-body">
          <li><strong>Intra-day scheduling:</strong> 1–6 hour forecasts with ≈2–5% error support real-time power purchase and
            deviation-settlement decisions on the exchange.</li>
          <li><strong>Peak alerts:</strong> flagging likely late-night summer peaks a few hours ahead for load management and
            demand-response programmes.</li>
          <li><strong>Planning:</strong> the seasonal and growth patterns found here inform substation loading and procurement for the
            next summer.</li>
        </ul>
      </Section>

      <Section title="Implemented vs proposed">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="card">
            <p className="flex items-center gap-2 font-medium text-white"><CheckCircle2 className="h-4 w-4 text-emerald-400" /> Implemented and measured</p>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-300">
              <li>Reproducible collection of 2 years of public BRPL load and Delhi weather</li>
              <li>Cleaning with documented fault removal and flagged gap filling</li>
              <li>Multivariate LSTM (1–24 h), small hyper-parameter search</li>
              <li>Five baselines on an identical held-out test set</li>
              <li>Static, demonstration dashboard with a forecast from the latest available data</li>
            </ul>
          </div>
          <div className="card">
            <p className="flex items-center gap-2 font-medium text-white"><CircleDashed className="h-4 w-4 text-amber-400" /> Proposed, not done</p>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-300">
              <li>Validation against BRPL&apos;s own metered data and existing forecasts</li>
              <li>Numerical weather forecasts as inputs for the 24-hour horizon</li>
              <li>Live data ingestion and an inference API</li>
              <li>Probabilistic (interval) forecasts</li>
              <li>Rolling-origin evaluation across all seasons</li>
            </ul>
          </div>
        </div>
      </Section>

      <Section title="Extending this with real BRPL data">
        <div className="prose-body">
          <p>
            With access to BRPL&apos;s internal systems, the same pipeline could be extended in three directions:
          </p>
          <ul>
            <li><strong>Feeder- and division-level forecasting:</strong> one model per division (or a shared model with location
              embeddings) using SCADA feeder data, to anticipate local overloads rather than only the total.</li>
            <li><strong>Smart-meter data:</strong> household and commercial consumption profiles to model customer mix, rooftop-solar
              netting and EV charging — which aggregate data hides.</li>
            <li><strong>Weather forecasts:</strong> IMD or ECMWF day-ahead forecasts for each division as inputs for future hours,
              which is the most likely way to close the 24-hour gap identified here.</li>
          </ul>
          <p>Any such system would need a period of shadow running alongside BRPL&apos;s current forecasts before operational use.</p>
        </div>
      </Section>

      <Section title="Limitations">
        <ul className="prose-body">
          <li>SLDC real-time telemetry is published for monitoring only and is not settlement-grade data.</li>
          <li>Only two years of history; the test period covers monsoon and post-monsoon only, not winter or peak summer.</li>
          <li>Weather is reanalysis at a single grid point, and no weather forecasts were used.</li>
          <li>The hyper-parameter search was small (6 LSTM configurations) because of time constraints.</li>
          <li>This prototype has not been validated against BRPL operational data and is not claimed to be ready for operational use.</li>
        </ul>
      </Section>

      <Section title="Future improvements">
        <ul className="prose-body">
          <li>Add day-ahead weather forecasts and test their effect at 6–24 h.</li>
          <li>Try sequence-to-sequence / attention models and LightGBM with growth-aware (differenced) targets.</li>
          <li>Train on more years and evaluate with rolling origins across all seasons.</li>
          <li>Quantile or ensemble forecasts for uncertainty bands.</li>
          <li>Automate daily SLDC and weather ingestion for a live forecast.</li>
        </ul>
      </Section>
    </>
  );
}
