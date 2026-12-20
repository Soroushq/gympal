import { useEffect, useMemo, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { formatNum, localizeMuscle, localizeUnit, t } from '../lib/i18n';
import { buildRecommendedRoutinesForGoal } from '../lib/muscleSuggestions';
import {
  formatWeight,
  pickText,
  type AppLanguage,
  type BiologicalSex,
  type BodyProfile,
  type FitnessGoal,
  type Routine,
  type WeightUnit,
  type WorkoutSession,
} from '../types/workout';

interface BodyGoalsSectionProps {
  profile: BodyProfile;
  sessions: WorkoutSession[];
  undertrainedMuscles: string[];
  unit: WeightUnit;
  language: AppLanguage;
  userId: string;
  onSaveProfile: (next: BodyProfile) => Promise<void>;
  onAddRecommendedPlan: (routines: Routine[]) => Promise<void>;
}

export function BodyGoalsSection({
  profile,
  sessions,
  undertrainedMuscles,
  unit,
  language,
  userId,
  onSaveProfile,
  onAddRecommendedPlan,
}: BodyGoalsSectionProps) {
  const copy = t(language);
  const unitLabel = localizeUnit(unit, language);

  const [draft, setDraft] = useState<BodyProfile>(profile);
  const [saving, setSaving] = useState(false);
  const [addingPlan, setAddingPlan] = useState(false);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  const stats = useMemo(() => {
    const heightM = Math.max(1, draft.heightCm) / 100;
    const weight = Math.max(30, draft.weightKg);
    const bmi = Math.round((weight / (heightM * heightM)) * 10) / 10;

    let bmiCategory = copy.bmiNormal;
    let bmiColor = 'text-emerald-600 dark:text-emerald-400';
    if (bmi < 18.5) {
      bmiCategory = copy.bmiUnderweight;
      bmiColor = 'text-sky-600 dark:text-sky-400';
    } else if (bmi >= 25 && bmi < 30) {
      bmiCategory = copy.bmiOverweight;
      bmiColor = 'text-amber-600 dark:text-amber-400';
    } else if (bmi >= 30) {
      bmiCategory = copy.bmiObese;
      bmiColor = 'text-rose-600 dark:text-rose-400';
    }

    // Clamp BMI marker on visual 15..36 scale
    const markerPct = Math.min(100, Math.max(0, ((bmi - 15) / (36 - 15)) * 100));

    const idealMinKg = Math.round(18.5 * heightM * heightM * 10) / 10;
    const idealMaxKg = Math.round(24.9 * heightM * heightM * 10) / 10;
    const idealMidKg = Math.round(((idealMinKg + idealMaxKg) / 2) * 10) / 10;

    // Estimate calories burned from real logged workouts (MET ~ 5.0 moderate lifting, 6.0 hard/max)
    let totalWorkoutCalories = 0;
    for (const s of sessions) {
      const estMinutes =
        s.durationSec >= 300
          ? s.durationSec / 60
          : Math.max(20, Math.min(90, s.completedSets * 2.2));
      const met = s.feeling === 'max' ? 6.2 : s.feeling === 'hard' ? 5.6 : s.feeling === 'easy' ? 4.2 : 5.0;
      totalWorkoutCalories += (met * 3.5 * weight) / 200 * estMinutes;
    }
    totalWorkoutCalories = Math.round(totalWorkoutCalories);
    const avgSessionCalories = sessions.length > 0 ? Math.round(totalWorkoutCalories / sessions.length) : 0;

    // Mifflin-St Jeor BMR + activity multiplier adjusted by workouts/week
    const bmr =
      draft.sex === 'male'
        ? 10 * weight + 6.25 * draft.heightCm - 5 * draft.age + 5
        : 10 * weight + 6.25 * draft.heightCm - 5 * draft.age - 161;
    const activityFactor = 1.2 + Math.min(0.65, draft.weeklyDays * 0.095);
    const maintenance = Math.round(bmr * activityFactor);

    const dailyAdjustment = draft.goal === 'lose' ? -400 : draft.goal === 'gain' ? 280 : 0;
    const dailyTarget = Math.max(1200, maintenance + dailyAdjustment);

    // Estimated timeline to reach targetWeightKg (~7700 kcal per kg tissue)
    const diffKg = Math.abs(draft.targetWeightKg - weight);
    let estWeeks = 0;
    if (diffKg >= 0.5) {
      const weeklyRateKg = draft.goal === 'lose' ? 0.45 : draft.goal === 'gain' ? 0.25 : 0.2;
      estWeeks = Math.max(1, Math.round(diffKg / weeklyRateKg));
    }

    return {
      bmi,
      bmiCategory,
      bmiColor,
      markerPct,
      idealMinKg,
      idealMaxKg,
      idealMidKg,
      totalWorkoutCalories,
      avgSessionCalories,
      maintenance,
      dailyTarget,
      estWeeks,
    };
  }, [draft, sessions, copy]);

  const recommendedPlan = useMemo(
    () =>
      buildRecommendedRoutinesForGoal(
        userId,
        draft.goal,
        draft.weeklyDays,
        undertrainedMuscles,
        language
      ),
    [userId, draft.goal, draft.weeklyDays, undertrainedMuscles, language]
  );

  const handleSaveProfile = async () => {
    setSaving(true);
    try {
      await onSaveProfile({ ...draft, userId, updatedAtMs: Date.now() });
    } finally {
      setSaving(false);
    }
  };

  const handleAddPlan = async () => {
    setAddingPlan(true);
    try {
      await onAddRecommendedPlan(recommendedPlan);
    } finally {
      setAddingPlan(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Inputs Card */}
        <div className="lg:col-span-5 bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {copy.goalsTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{copy.goalsSubtitle}</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {copy.heightLabel}
              </span>
              <input
                type="number"
                min={100}
                max={250}
                value={draft.heightCm}
                onChange={(e) =>
                  setDraft({ ...draft, heightCm: Math.max(100, Math.min(250, Number(e.target.value) || 175)) })
                }
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-mono tabular-nums min-h-[44px]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {copy.bodyWeightLabel}
              </span>
              <input
                type="number"
                min={30}
                max={300}
                step="0.5"
                value={draft.weightKg}
                onChange={(e) =>
                  setDraft({ ...draft, weightKg: Math.max(30, Math.min(300, Number(e.target.value) || 75)) })
                }
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-mono tabular-nums min-h-[44px]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">{copy.ageLabel}</span>
              <input
                type="number"
                min={12}
                max={100}
                value={draft.age}
                onChange={(e) =>
                  setDraft({ ...draft, age: Math.max(12, Math.min(100, Math.round(Number(e.target.value) || 26))) })
                }
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-mono tabular-nums min-h-[44px]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {copy.targetWeightLabel}
              </span>
              <input
                type="number"
                min={30}
                max={300}
                step="0.5"
                value={draft.targetWeightKg}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    targetWeightKg: Math.max(30, Math.min(300, Number(e.target.value) || 73)),
                  })
                }
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-mono tabular-nums min-h-[44px]"
              />
            </label>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
              {copy.sexLabel}
            </span>
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              {(['male', 'female'] as BiologicalSex[]).map((sx) => (
                <button
                  key={sx}
                  type="button"
                  onClick={() => setDraft({ ...draft, sex: sx })}
                  className={`py-2 rounded-lg text-xs font-medium transition-colors min-h-[38px] ${
                    draft.sex === sx
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {sx === 'male' ? copy.sexMale : copy.sexFemale}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
              {copy.goalLabel}
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              {(['lose', 'maintain', 'gain'] as FitnessGoal[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setDraft({ ...draft, goal: g })}
                  className={`py-2 px-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors min-h-[38px] whitespace-nowrap ${
                    draft.goal === g
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {g === 'lose' ? copy.goalLose : g === 'gain' ? copy.goalGain : copy.goalMaintain}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {copy.weeklyDaysLabel}
              </span>
              <span className="font-mono font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                {formatNum(draft.weeklyDays, language)}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={6}
              value={draft.weeklyDays}
              onChange={(e) => setDraft({ ...draft, weeklyDays: Number(e.target.value) })}
              className="w-full accent-teal-600"
            />
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveProfile()}
            className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 min-h-[44px]"
          >
            <Check className="w-4 h-4" />
            {saving ? copy.saving : copy.saveBodyProfile}
          </button>
        </div>

        {/* Live Calculations Dashboard */}
        <div className="lg:col-span-7 bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-5">
          {/* BMI Visual Meter */}
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{copy.bmiLabel}</p>
                <p className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatNum(stats.bmi, language)}
                </p>
              </div>
              <p className={`text-sm font-semibold ${stats.bmiColor}`}>{stats.bmiCategory}</p>
            </div>

            <div className="space-y-1.5">
              <div className="relative h-3 rounded-full overflow-hidden flex">
                <div className="w-[16.6%] bg-sky-400/75" />
                <div className="w-[30.5%] bg-emerald-500/80" />
                <div className="w-[23.8%] bg-amber-400/80" />
                <div className="w-[29.1%] bg-rose-500/75" />
                <div
                  className="absolute top-0 bottom-0 w-1 bg-slate-950 dark:bg-white shadow"
                  style={{ left: `calc(${stats.markerPct}% - 2px)` }}
                />
              </div>
              <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400">
                <span>{formatNum(15, language)}</span>
                <span>{formatNum(18.5, language)}</span>
                <span>{formatNum(25, language)}</span>
                <span>{formatNum(30, language)}</span>
                <span>{formatNum(36, language)}</span>
              </div>
            </div>
          </div>

          {/* Key Calculated Metrics */}
          <div className="grid grid-cols-2 gap-4 py-4 border-y border-slate-100 dark:border-slate-800/80">
            <div className="space-y-0.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">{copy.idealWeightLabel}</p>
              <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatNum(formatWeight(stats.idealMinKg, unit), language)}–
                {formatNum(formatWeight(stats.idealMaxKg, unit), language)}{' '}
                <span className="text-xs font-normal text-slate-500">{unitLabel}</span>
              </p>
              <p className="text-[11px] text-slate-500">
                {copy.idealMidpointLabel}: {formatNum(formatWeight(stats.idealMidKg, unit), language)} {unitLabel}
              </p>
            </div>

            <div className="space-y-0.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">{copy.dailyCaloriesLabel}</p>
              <p className="text-lg font-semibold font-mono tabular-nums text-teal-700 dark:text-teal-400">
                {formatNum(stats.dailyTarget, language)}{' '}
                <span className="text-xs font-normal text-slate-500">kcal</span>
              </p>
              <p className="text-[11px] text-slate-500">
                {copy.maintenanceLabel}: {formatNum(stats.maintenance, language)} kcal
              </p>
            </div>

            <div className="space-y-0.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">{copy.workoutBurnLabel}</p>
              <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatNum(stats.totalWorkoutCalories, language)}{' '}
                <span className="text-xs font-normal text-slate-500">kcal</span>
              </p>
              <p className="text-[11px] text-slate-500">
                {copy.avgSessionBurnLabel}: {formatNum(stats.avgSessionCalories, language)} kcal
              </p>
            </div>

            <div className="space-y-0.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">{copy.estTimelineLabel}</p>
              <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {stats.estWeeks > 0
                  ? `${formatNum(stats.estWeeks, language)} ${copy.weeksLabel}`
                  : copy.atTargetAlready}
              </p>
              <p className="text-[11px] text-slate-500">
                {formatNum(formatWeight(draft.weightKg, unit), language)} →{' '}
                {formatNum(formatWeight(draft.targetWeightKg, unit), language)} {unitLabel}
              </p>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {copy.guideDisclaimer}
          </p>
        </div>
      </section>

      {/* Recommended Routine Built Around Goal & Untrained Muscles */}
      <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {copy.recommendedRoutineTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {copy.recommendedRoutineHint}
            </p>
          </div>
          <button
            type="button"
            disabled={addingPlan}
            onClick={() => void handleAddPlan()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold min-h-[42px] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {addingPlan ? copy.saving : copy.saveAsNewPlan}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {recommendedPlan.map((day) => (
            <div
              key={day.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2"
            >
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {pickText(language, day.title, day.titleFa)}
              </p>
              <p className="text-[11px] text-teal-700 dark:text-teal-400">
                {day.exercises
                  .map((e) => localizeMuscle(e.muscleGroup, language))
                  .filter((v, i, a) => a.indexOf(v) === i)
                  .join(' · ')}
              </p>
              <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                {day.exercises.slice(0, 4).map((ex) => (
                  <li key={ex.id} className="flex justify-between gap-2">
                    <span className="truncate">{pickText(language, ex.name, ex.nameFa)}</span>
                    <span className="font-mono tabular-nums shrink-0">
                      {formatNum(ex.targetSets, language)}×{formatNum(ex.targetReps, language)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
