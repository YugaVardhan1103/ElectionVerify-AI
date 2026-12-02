"use client";

import React, { useState, useEffect } from "react";

const SAMPLE_SCENARIOS = [
  {
    id: "contradicted-sample",
    claim:
      "“The Government of India has announced a nationwide scheme providing free laptops to every college student starting December 2026.”",
    context: "Viral WhatsApp message",
    verdictLabel: "Contradicted by Evidence",
    verdictShort: "Contradicted",
    borderClass: "border-rose-500",
    textClass: "text-rose-600 dark:text-rose-400",
    badgeClass:
      "bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60",
    latency: "1.6s",
    sources: [
      {
        domain: "newsonair.gov.in",
        tag: "Official Press",
        tagClass:
          "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
      },
      {
        domain: "pib.gov.in",
        tag: "Fact-Check Unit",
        tagClass:
          "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
      },
      {
        domain: "buddy4study.com",
        tag: "Verified Guide",
        tagClass:
          "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
      },
    ],
  },
  {
    id: "supported-sample",
    claim:
      "“The Election Commission mandates physical verification of VVPAT paper slips for randomly selected polling stations in every constituency.”",
    context: "Statutory counting rules",
    verdictLabel: "Supported by Evidence",
    verdictShort: "Supported",
    borderClass: "border-emerald-500",
    textClass: "text-emerald-600 dark:text-emerald-400",
    badgeClass:
      "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
    latency: "1.4s",
    sources: [
      {
        domain: "eci.gov.in",
        tag: "Statutory Election Body",
        tagClass:
          "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
      },
      {
        domain: "egazette.gov.in",
        tag: "Official Gazette",
        tagClass:
          "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
      },
      {
        domain: "sci.gov.in",
        tag: "Judicial Directive",
        tagClass:
          "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300",
      },
    ],
  },
];

const STAGES = [
  { id: 0, label: "Claim Scan", status: "Analyzing Claim..." },
  { id: 1, label: "Source Retrieval", status: "Cross-checking Sources..." },
  { id: 2, label: "Verdict Reveal", status: "Verification Complete" },
];

export function HeroVerificationPreview() {
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [stage, setStage] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (isPaused) return undefined;
    const timer = setInterval(() => {
      setStage((prev) => {
        if (prev < 2) return prev + 1;
        setScenarioIdx((s) => (s + 1) % SAMPLE_SCENARIOS.length);
        return 0;
      });
    }, 2000);
    return () => clearInterval(timer);
  }, [isPaused]);

  const scenario = SAMPLE_SCENARIOS[scenarioIdx];
  const currentStage = STAGES[stage];

  return (
    <div className="relative w-full max-w-[480px] lg:ml-auto">
      {/* Ambient Color Glow Behind Card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-3 rounded-3xl bg-gradient-to-tr from-brand-600/25 via-indigo-500/15 to-emerald-500/20 opacity-80 blur-2xl dark:from-brand-500/25 dark:via-indigo-500/20 dark:to-emerald-500/20"
      />
      <div
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        className="relative rounded-2xl border border-brand-200/80 bg-gradient-to-br from-white via-blue-50/60 to-indigo-50/80 p-6 shadow-2xl backdrop-blur-sm transition-all duration-300 hover:border-brand-400 dark:border-slate-700/80 dark:from-[#162038] dark:via-[#1b2947] dark:to-[#131d33] dark:hover:border-brand-500/70"
      >
      {/* Top Progress Bar */}
      <div className="mb-4 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div
          className="h-full rounded-full bg-brand-600 transition-all duration-500 dark:bg-brand-500"
          style={{ width: `${((stage + 1) / 3) * 100}%` }}
        />
      </div>

      {/* Header Status */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              stage === 2
                ? "bg-emerald-500"
                : "animate-pulse bg-brand-500"
            }`}
          />
          <span className="text-xs font-semibold tracking-wide text-text-secondary uppercase">
            {currentStage.status}
          </span>
        </div>
        <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-medium text-text-secondary">
          Live Preview
        </span>
      </div>

      {/* Claim Quote Box */}
      <div className="relative mt-4 overflow-hidden rounded-xl border border-border bg-background p-4">
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-brand-500 to-transparent transition-opacity duration-500 ${
            stage === 0 ? "opacity-100 animate-pulse" : "opacity-0"
          }`}
        />
        <p className="text-xs font-semibold text-brand-600 dark:text-brand-400">
          SUBMITTED CLAIM &bull; {scenario.context}
        </p>
        <p className="mt-1.5 text-sm font-medium leading-relaxed text-text-primary">
          {scenario.claim}
        </p>
      </div>

      {/* Retrieved Sources */}
      <div className="mt-4 space-y-2">
        <p className="text-[11px] font-semibold tracking-wider text-text-secondary uppercase">
          Retrieved Provenance
        </p>
        {scenario.sources.map((src, idx) => {
          const visible = stage >= 1;
          return (
            <div
              key={src.domain}
              style={{ transitionDelay: `${idx * 120}ms` }}
              className={`flex items-center justify-between rounded-lg border border-border bg-background/70 px-3 py-2 text-xs transition-all duration-500 ${
                visible
                  ? "translate-y-0 opacity-100"
                  : "translate-y-2 opacity-30"
              }`}
            >
              <div className="flex items-center gap-2 font-medium text-text-primary">
                <span
                  className={`h-2 w-2 rounded-full transition-colors duration-300 ${
                    visible ? "bg-emerald-500" : "bg-slate-400"
                  }`}
                />
                <span>{src.domain}</span>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${src.tagClass}`}
              >
                {src.tag}
              </span>
            </div>
          );
        })}
      </div>

      {/* Verdict Reveal Banner */}
      <div
        className={`mt-4 rounded-xl border border-l-4 p-4 transition-all duration-500 ${
          stage === 2
            ? `${scenario.borderClass} bg-background opacity-100 translate-y-0`
            : "border-border bg-background/40 opacity-45 translate-y-1"
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold tracking-wider text-text-secondary uppercase">
              Canonical Verdict
            </p>
            <p
              className={`mt-0.5 text-base font-bold ${
                stage === 2 ? scenario.textClass : "text-text-secondary"
              }`}
            >
              {stage === 2 ? scenario.verdictLabel : "Evaluating evidence..."}
            </p>
          </div>
          {stage === 2 && (
            <span
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${scenario.badgeClass}`}
            >
              {scenario.verdictShort}
            </span>
          )}
        </div>
      </div>

      {/* Interactive Footer Controls */}
      <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-[11px] text-text-secondary">
        <span>Grounded AI + Human Audit &bull; {scenario.latency}</span>
        <div className="flex items-center gap-1.5">
          {STAGES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStage(s.id)}
              aria-label={`Show stage: ${s.label}`}
              title={s.label}
              className={`h-2 rounded-full transition-all ${
                stage === s.id
                  ? "w-5 bg-brand-600 dark:bg-brand-400"
                  : "w-2 bg-slate-300 hover:bg-slate-400 dark:bg-slate-700"
              }`}
            />
          ))}
        </div>
      </div>
      </div>
    </div>
  );
}

export default HeroVerificationPreview;
