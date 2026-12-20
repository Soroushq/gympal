import { ArrowLeft, ArrowRight, Check, Minus, Plus, Timer } from 'lucide-react';
import { formatNum, t } from '../lib/i18n';
import type { AppLanguage, NavTab } from '../types/workout';

interface GuideViewProps {
  language: AppLanguage;
  onNavigate: (tab: NavTab, progressSubTab?: 'map' | 'goals' | 'charts') => void;
}

export function GuideView({ language, onNavigate }: GuideViewProps) {
  const copy = t(language);
  const isRtl = language === 'fa';
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {copy.guideTitle}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
          {copy.guideSubtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
        {/* Step 1: Pick plan & start */}
        <article className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            {/* Mini Visual Diagram */}
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-100 dark:border-slate-800 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>{copy.activePlan}</span>
                <span className="font-mono">{formatNum(6, language)} {copy.dayLabel}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-[11px] font-medium">
                <div className="py-2 rounded-lg bg-teal-600 text-white text-center">
                  {copy.dayLabel} {formatNum(1, language)}
                </div>
                <div className="py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-center">
                  {copy.dayLabel} {formatNum(2, language)}
                </div>
                <div className="py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-center">
                  {copy.dayLabel} {formatNum(3, language)}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {copy.guideStep1Title}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {copy.guideStep1Body}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('today')}
            className="inline-flex items-center justify-between w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-teal-500 min-h-[42px]"
          >
            {copy.guideStep1Cta}
            <ArrowIcon className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </button>
        </article>

        {/* Step 2: Prev / Current / Next Set Stepper */}
        <article className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            {/* Mini Visual Diagram */}
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-100 dark:border-slate-800 p-3 space-y-1.5">
              <div className="flex justify-between items-center px-2.5 py-1 rounded-lg bg-white/70 dark:bg-slate-800/50 text-[10px] text-slate-400 font-mono">
                <span>{copy.guideExamplePrev}</span>
                <span>{formatNum(40, language)}×{formatNum(10, language)}</span>
              </div>
              <div className="rounded-xl border-2 border-teal-500/70 bg-white dark:bg-[#0B0F17] p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-800">
                    <Minus className="w-3 h-3" />
                  </span>
                  <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                    {formatNum(45, language)} × {formatNum(10, language)}
                  </span>
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-800">
                    <Plus className="w-3 h-3" />
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1 text-[10px] font-semibold text-center">
                  <span className="py-1 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                    {copy.guideExampleEasy}
                  </span>
                  <span className="py-1 rounded-md bg-teal-600 text-white">
                    {copy.guideExampleOk}
                  </span>
                  <span className="py-1 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                    {copy.guideExampleHard}
                  </span>
                </div>
              </div>
              <div className="flex justify-between items-center px-2.5 py-1 rounded-lg bg-white/70 dark:bg-slate-800/50 text-[10px] text-slate-400 font-mono">
                <span>{copy.guideExampleNext}</span>
                <span>{formatNum(50, language)}×{formatNum(10, language)}</span>
              </div>
            </div>

            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {copy.guideStep2Title}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {copy.guideStep2Body}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('today')}
            className="inline-flex items-center justify-between w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-teal-500 min-h-[42px]"
          >
            {copy.guideStep2Cta}
            <ArrowIcon className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </button>
        </article>

        {/* Step 3: Rest Timer & Quick Cues */}
        <article className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-100 dark:border-slate-800 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-white dark:bg-[#0B0F17] border border-teal-500/40 text-xs font-mono">
                <span className="inline-flex items-center gap-1.5 text-teal-700 dark:text-teal-400 font-semibold">
                  <Timer className="w-3.5 h-3.5" />
                  {formatNum('01:30', language)}
                </span>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              </div>
              <div className="flex flex-wrap gap-1.5 text-[10px]">
                <span className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                  + {copy.quickCuePause}
                </span>
                <span className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                  + {copy.quickCueGrip}
                </span>
                <span className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                  + {copy.quickCueForm}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {copy.guideStep3Title}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {copy.guideStep3Body}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('routines')}
            className="inline-flex items-center justify-between w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-teal-500 min-h-[42px]"
          >
            {copy.guideStep3Cta}
            <ArrowIcon className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </button>
        </article>

        {/* Step 4: 3D Body Map & Untrained Muscles */}
        <article className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-100 dark:border-slate-800 p-3.5 space-y-3">
              <div className="flex items-center justify-center">
                <svg viewBox="0 0 120 76" className="w-32 h-20" aria-hidden="true">
                  <circle cx="60" cy="14" r="9" className="fill-slate-300 dark:fill-slate-600" />
                  <rect x="44" y="26" width="32" height="22" rx="6" className="fill-teal-600" />
                  <rect x="33" y="27" width="9" height="22" rx="4" className="fill-teal-300 dark:fill-teal-400" />
                  <rect x="78" y="27" width="9" height="22" rx="4" className="fill-teal-300 dark:fill-teal-400" />
                  <rect x="46" y="50" width="12" height="22" rx="4" className="fill-amber-500" />
                  <rect x="62" y="50" width="12" height="22" rx="4" className="fill-amber-500" />
                </svg>
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-500">
                <span>{copy.legendRest}</span>
                <span>{copy.legendLight}</span>
                <span>{copy.legendActive}</span>
                <span>{copy.legendHigh}</span>
              </div>
            </div>

            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {copy.guideStep4Title}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {copy.guideStep4Body}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('progress', 'map')}
            className="inline-flex items-center justify-between w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-teal-500 min-h-[42px]"
          >
            {copy.guideStep4Cta}
            <ArrowIcon className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </button>
        </article>

        {/* Step 5: BMI, Ideal Weight & Goal Plan */}
        <article className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-100 dark:border-slate-800 p-3.5 space-y-2.5">
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-slate-500">{copy.bmiLabel}</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {formatNum('22.4', language)}
                </span>
              </div>
              <div className="relative h-2.5 rounded-full overflow-hidden flex">
                <div className="w-[18%] bg-sky-400/80" />
                <div className="w-[32%] bg-emerald-500/85" />
                <div className="w-[24%] bg-amber-400/85" />
                <div className="w-[26%] bg-rose-500/80" />
                <div className="absolute top-0 bottom-0 left-[38%] w-1 bg-slate-950 dark:bg-white" />
              </div>
              <div className="flex justify-between text-[10px] font-mono text-slate-500">
                <span>{copy.bmiNormal}</span>
                <span>{formatNum(2100, language)} kcal</span>
              </div>
            </div>

            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {copy.guideStep5Title}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {copy.guideStep5Body}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('progress', 'goals')}
            className="inline-flex items-center justify-between w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-teal-500 min-h-[42px]"
          >
            {copy.guideStep5Cta}
            <ArrowIcon className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </button>
        </article>

        {/* Step 6: Linear Charts & Language Switch */}
        <article className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-100 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3">
              <svg viewBox="0 0 120 48" className="w-full h-14" aria-hidden="true">
                <line x1="8" y1="38" x2="112" y2="38" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth="1" />
                <polyline
                  fill="none"
                  className="stroke-teal-600 dark:stroke-teal-400"
                  strokeWidth="2.5"
                  points="10,34 38,28 66,22 94,14 110,10"
                />
                <circle cx="10" cy="34" r="3" className="fill-teal-600 dark:fill-teal-400" />
                <circle cx="38" cy="28" r="3" className="fill-teal-600 dark:fill-teal-400" />
                <circle cx="66" cy="22" r="3" className="fill-teal-600 dark:fill-teal-400" />
                <circle cx="94" cy="14" r="3" className="fill-teal-600 dark:fill-teal-400" />
                <circle cx="110" cy="10" r="3" className="fill-teal-600 dark:fill-teal-400" />
              </svg>
            </div>

            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {copy.guideStep6Title}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {copy.guideStep6Body}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('progress', 'charts')}
            className="inline-flex items-center justify-between w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-teal-500 min-h-[42px]"
          >
            {copy.guideStep6Cta}
            <ArrowIcon className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </button>
        </article>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
        {copy.guideDisclaimer}
      </p>
    </div>
  );
}
