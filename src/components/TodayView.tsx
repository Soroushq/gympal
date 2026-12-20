import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  MessageSquarePlus,
  Minus,
  Play,
  Plus,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { GuidedSetLogger } from './GuidedSetLogger';
import { formatNum, localizeMuscle, localizeUnit, t } from '../lib/i18n';
import {
  computeSessionStats,
  computeSetOutcome,
  formatWeight,
  fromDisplayWeight,
  localizePlanName,
  localizeRoutineTitle,
  localizeSessionDate,
  makeSafeId,
  MUSCLE_GROUPS,
  pickText,
  slugifyExerciseKey,
  toDisplayWeight,
  type AppLanguage,
  type ExerciseLog,
  type LoadType,
  type LoggedSet,
  type Routine,
  type SessionExercise,
  type SetGroupType,
  type SetTag,
  type WeightUnit,
  type WorkoutFeeling,
  type WorkoutSession,
} from '../types/workout';

interface TodayViewProps {
  routines: Routine[];
  sessions: WorkoutSession[];
  exerciseLogs: ExerciseLog[];
  activeDraft: WorkoutSession | null;
  unit: WeightUnit;
  language: AppLanguage;
  defaultRestSec: number;
  editingExistingId: string | null;
  onStartRoutine: (routine: Routine) => void;
  onStartEmpty: () => void;
  onUpdateDraft: (draft: WorkoutSession) => void;
  onFinishDraft: (draft: WorkoutSession) => Promise<void>;
  onDiscardDraft: () => void;
}

const SET_TAG_CYCLE: SetTag[] = ['normal', 'heavy', 'light', 'drop', 'warmup'];

function formatElapsed(sec: number, lang: AppLanguage): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return formatNum(`${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`, lang);
}

export function TodayView({
  routines,
  sessions,
  exerciseLogs,
  activeDraft,
  unit,
  language,
  defaultRestSec,
  editingExistingId,
  onStartRoutine,
  onStartEmpty,
  onUpdateDraft,
  onFinishDraft,
  onDiscardDraft,
}: TodayViewProps) {
  const copy = t(language);
  const unitLabel = localizeUnit(unit, language);
  const isRtl = language === 'fa';

  const [selectedPlanKey, setSelectedPlanKey] = useState<string>('');
  const [selectedRoutineId, setSelectedRoutineId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [restRemaining, setRestRemaining] = useState<number | null>(null);
  const [restEnabled, setRestEnabled] = useState(true);
  const [showAddEx, setShowAddEx] = useState(false);
  const [loggerMode, setLoggerMode] = useState<'guided' | 'list'>('guided');
  const [focusMode, setFocusMode] = useState(false);
  const [focusedExIdx, setFocusedExIdx] = useState(0);
  const [openSetNoteId, setOpenSetNoteId] = useState<string | null>(null);
  const [customExName, setCustomExName] = useState('');
  const [customExMuscle, setCustomExMuscle] = useState<string>('Back');
  const [customExLoad, setCustomExLoad] = useState<LoadType>('per_side');
  const [customExGroup, setCustomExGroup] = useState<SetGroupType>('straight');

  const tagCode = (tag: SetTag) => {
    if (tag === 'heavy') return copy.tagCodeHeavy;
    if (tag === 'light') return copy.tagCodeLight;
    if (tag === 'drop') return copy.tagCodeDrop;
    if (tag === 'warmup') return copy.tagCodeWarmup;
    return copy.tagCodeNormal;
  };
  const tagTitle = (tag: SetTag) => {
    if (tag === 'heavy') return copy.tagHeavy;
    if (tag === 'light') return copy.tagLight;
    if (tag === 'drop') return copy.tagDrop;
    if (tag === 'warmup') return copy.tagWarmup;
    return copy.tagNormal;
  };

  const rirOptions = [
    { val: 3, label: formatNum('3+', language), title: copy.rir3Title },
    { val: 2, label: formatNum('2', language), title: copy.rir2Title },
    { val: 1, label: formatNum('1', language), title: copy.rir1Title },
    { val: 0, label: formatNum('0', language), title: copy.rir0Title },
    { val: -1, label: language === 'fa' ? 'ن' : 'F', title: copy.rirFTitle },
  ];

  // Extract distinct workout plans/categories
  const plans = useMemo(() => {
    const map = new Map<string, { key: string; label: string; days: Routine[] }>();
    for (const r of routines) {
      const key = (r.planName || 'Main Plan').trim();
      const existing = map.get(key);
      if (existing) {
        existing.days.push(r);
      } else {
        map.set(key, { key, label: localizePlanName(r, language), days: [r] });
      }
    }
    return Array.from(map.values()).map((p) => ({
      ...p,
      days: p.days.sort((a, b) => a.dayNumber - b.dayNumber),
    }));
  }, [routines, language]);

  const activePlan = useMemo(() => {
    if (selectedPlanKey) return plans.find((p) => p.key === selectedPlanKey) || plans[0] || null;
    return plans[0] || null;
  }, [plans, selectedPlanKey]);

  const planRoutines = activePlan ? activePlan.days : [];

  const suggestedRoutine = useMemo(() => {
    if (planRoutines.length === 0) return null;
    const last = sessions[0];
    if (!last || !last.routineId) return planRoutines[0];
    const idx = planRoutines.findIndex((r) => r.id === last.routineId);
    if (idx === -1) return planRoutines[0];
    return planRoutines[(idx + 1) % planRoutines.length];
  }, [planRoutines, sessions]);

  const previewRoutine = useMemo(() => {
    if (selectedRoutineId) {
      const found = planRoutines.find((r) => r.id === selectedRoutineId);
      if (found) return found;
    }
    return suggestedRoutine;
  }, [planRoutines, selectedRoutineId, suggestedRoutine]);

  // Previous session lookup per exercise key
  const prevByExerciseKey = useMemo(() => {
    const map = new Map<
      string,
      { session: WorkoutSession; exercise: SessionExercise; bestWeight: number; bestReps: number }
    >();
    const sorted = [...sessions].sort((a, b) => b.dateStr.localeCompare(a.dateStr));
    for (const sess of sorted) {
      if (editingExistingId && sess.id === editingExistingId) continue;
      for (const ex of sess.exercises) {
        if (map.has(ex.key)) continue;
        const done = ex.sets.filter((s) => s.completed);
        if (done.length === 0) continue;
        let bw = 0;
        let br = 0;
        for (const s of done) {
          if (s.weight > bw || (s.weight === bw && s.reps > br)) {
            bw = s.weight;
            br = s.reps;
          }
        }
        map.set(ex.key, { session: sess, exercise: ex, bestWeight: bw, bestReps: br });
      }
    }
    return map;
  }, [sessions, editingExistingId]);

  useEffect(() => {
    if (!activeDraft || editingExistingId) {
      setElapsedSec(activeDraft?.durationSec || 0);
      return;
    }
    const base = activeDraft.durationSec || 0;
    const startTs = Date.now();
    const id = window.setInterval(() => {
      setElapsedSec(base + Math.floor((Date.now() - startTs) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeDraft?.id, editingExistingId]);

  useEffect(() => {
    if (restRemaining === null || restRemaining <= 0) return;
    const id = window.setInterval(() => {
      setRestRemaining((prev) => (prev === null || prev <= 1 ? null : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [restRemaining !== null]);

  useEffect(() => {
    if (activeDraft && focusedExIdx >= activeDraft.exercises.length) {
      setFocusedExIdx(Math.max(0, activeDraft.exercises.length - 1));
    }
  }, [activeDraft?.exercises.length, focusedExIdx]);

  const weightHighlights = useMemo(() => {
    const grouped = new Map<string, ExerciseLog[]>();
    for (const l of exerciseLogs) {
      const list = grouped.get(l.exerciseKey) || [];
      list.push(l);
      grouped.set(l.exerciseKey, list);
    }
    const items: Array<{ name: string; delta: number; loadType: LoadType }> = [];
    for (const [, logs] of grouped.entries()) {
      if (logs.length < 2) continue;
      const asc = [...logs].sort((a, b) => a.dateStr.localeCompare(b.dateStr));
      const first = asc[0];
      const last = asc[asc.length - 1];
      const delta = Math.round((last.bestWeight - first.bestWeight) * 100) / 100;
      if (delta !== 0) {
        items.push({
          name: pickText(language, last.exerciseName, last.exerciseNameFa),
          delta,
          loadType: last.loadType,
        });
      }
    }
    return items.slice(0, 4);
  }, [exerciseLogs, language]);

  const knownExercises = useMemo(() => {
    const map = new Map<string, { name: string; nameFa: string; muscleGroup: string; loadType: LoadType }>();
    for (const r of routines) {
      for (const ex of r.exercises) {
        if (!map.has(ex.key)) {
          map.set(ex.key, {
            name: ex.name,
            nameFa: ex.nameFa,
            muscleGroup: ex.muscleGroup,
            loadType: ex.loadType,
          });
        }
      }
    }
    return Array.from(map.entries()).map(([key, v]) => ({ key, ...v }));
  }, [routines]);

  const stepKg = unit === 'lb' ? fromDisplayWeight(5, 'lb') : 2.5;

  const outcomeLabel = (outcome: ReturnType<typeof computeSetOutcome>) => {
    switch (outcome) {
      case 'heavier':
        return { text: copy.outcomeHeavier, cls: 'text-emerald-600 dark:text-emerald-400' };
      case 'more_reps':
        return { text: copy.outcomeMoreReps, cls: 'text-emerald-600 dark:text-emerald-400' };
      case 'matched':
        return { text: copy.outcomeMatched, cls: 'text-slate-500 dark:text-slate-400' };
      case 'lighter':
        return { text: copy.outcomeLighter, cls: 'text-amber-600 dark:text-amber-400' };
      case 'missed':
        return { text: copy.outcomeMissed, cls: 'text-rose-600 dark:text-rose-400' };
      default:
        return null;
    }
  };

  // ------------------------------------------------------------------
  // IDLE VIEW: PLAN SELECTOR + NEXT WORKOUT
  // ------------------------------------------------------------------
  if (!activeDraft) {
    const lastSession = sessions[0] || null;
    const recentHardNote = sessions.find((s) => s.feeling === 'max' || s.feeling === 'hard') || null;

    return (
      <div className="space-y-6">
        {/* Plan Category Selector (only when plans exist) */}
        {plans.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 me-1">
                {copy.activePlan}:
              </span>
              {plans.map((p) => {
                const active = activePlan?.key === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => {
                      setSelectedPlanKey(p.key);
                      setSelectedRoutineId('');
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors min-h-[38px] ${
                      active
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                    }`}
                  >
                    {p.label} · {formatNum(p.days.length, language)} {copy.dayLabel}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-8 bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                  {suggestedRoutine?.id === previewRoutine?.id ? copy.nextUp : copy.switchDay}
                </p>
                {previewRoutine && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {localizePlanName(previewRoutine, language)}
                  </p>
                )}
              </div>

              {previewRoutine ? (
                <>
                  <div className="space-y-1.5">
                    <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
                      {localizeRoutineTitle(previewRoutine, language)}
                    </h1>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
                      <span>{pickText(language, previewRoutine.focus, previewRoutine.focusFa)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {formatNum(previewRoutine.exercises.length, language)} {copy.exercises}
                      </span>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-slate-100 dark:border-slate-800/80 pt-1">
                    {previewRoutine.exercises.map((ex, i) => {
                      const prev = prevByExerciseKey.get(ex.key);
                      const weightPreview = prev
                        ? prev.exercise.sets
                            .filter((s) => s.completed)
                            .slice(0, 6)
                            .map((s) => formatNum(formatWeight(s.weight, unit), language))
                            .join(' · ')
                        : ex.defaultWeights
                            .slice(0, 6)
                            .map((w) => formatNum(formatWeight(w, unit), language))
                            .join(' · ');

                      return (
                        <div
                          key={ex.id}
                          className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                        >
                          <div className="min-w-0 flex items-baseline gap-2.5">
                            <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0">
                              {formatNum(String(i + 1).padStart(2, '0'), language)}
                            </span>
                            <div className="min-w-0">
                              <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate block">
                                {pickText(language, ex.name, ex.nameFa)}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                {localizeMuscle(ex.muscleGroup, language)}
                                {ex.groupType !== 'straight'
                                  ? ` · ${
                                      ex.groupType === 'superset'
                                        ? copy.superset
                                        : ex.groupType === 'drop'
                                          ? copy.dropSet
                                          : copy.triset
                                    }`
                                  : ''}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 ps-7 sm:ps-0 shrink-0 tabular-nums">
                            <span>
                              {formatNum(ex.targetSets, language)}×{formatNum(ex.targetReps, language)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {ex.loadType === 'bodyweight'
                                ? copy.bodyweight
                                : `${weightPreview || formatNum(0, language)} ${unitLabel}${
                                    ex.loadType === 'per_side' ? copy.perSideShort : ''
                                  }`}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="py-8 text-center">
                  <p className="text-slate-600 dark:text-slate-400 text-sm">{copy.noRoutinesHint}</p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {previewRoutine && (
                <button
                  type="button"
                  onClick={() => onStartRoutine(previewRoutine)}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors min-h-[48px] flex-1 sm:flex-none whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {copy.startWorkout}
                </button>
              )}
              <button
                type="button"
                onClick={onStartEmpty}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors min-h-[48px] whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                {copy.blankSession}
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col gap-6">
            <div className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 flex-1">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {copy.switchDay}
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2">
                {planRoutines.map((r) => {
                  const active = previewRoutine?.id === r.id;
                  const shortTitle = localizeRoutineTitle(r, language)
                    .replace(/^Day\s+\d+\s*[—-]\s*/i, '')
                    .replace(/^روز\s+\S+\s*[:：]\s*/, '');
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedRoutineId(r.id)}
                      className={`text-start px-3 py-2.5 rounded-xl border transition-colors min-h-[54px] ${
                        active
                          ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-500 text-teal-900 dark:text-teal-200'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-medium tabular-nums">
                          {copy.dayLabel} {formatNum(r.dayNumber, language)}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatNum(r.exercises.length, language)}
                        </span>
                      </div>
                      <p className="text-xs font-medium truncate mt-0.5">{shortTitle}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {lastSession && (
              <div className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2.5">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {copy.lastLoggedSession}
                </p>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {pickText(language, lastSession.routineTitle, lastSession.routineTitleFa)}
                  </p>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                    {localizeSessionDate(lastSession.dateStr, lastSession.dateLabel, language)}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  {formatNum(lastSession.completedSets, language)} {copy.sets} ·{' '}
                  {formatNum(
                    Math.round(toDisplayWeight(lastSession.totalVolume, unit)).toLocaleString('en-US'),
                    language
                  )}{' '}
                  {unitLabel}
                </p>
                {pickText(language, lastSession.notes, lastSession.notesFa) && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
                    {pickText(language, lastSession.notes, lastSession.notesFa)}
                  </p>
                )}
              </div>
            )}
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-1.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">{copy.sessionsLogged}</p>
            <p className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {formatNum(sessions.length, language)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {formatNum(routines.length, language)} {copy.daysInRotation} ·{' '}
              {formatNum(exerciseLogs.length, language)} {copy.loggedMovements}
            </p>
          </div>

          <div className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">{copy.weightChangesTracked}</p>
            {weightHighlights.length > 0 ? (
              <div className="space-y-1">
                {weightHighlights.slice(0, 2).map((h) => (
                  <div key={h.name} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-700 dark:text-slate-300 truncate">{h.name}</span>
                    <span
                      className={`tabular-nums shrink-0 inline-flex items-center gap-0.5 ${
                        h.delta > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {h.delta > 0 ? (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowDownRight className="w-3.5 h-3.5" />
                      )}
                      {h.delta > 0 ? '+' : ''}
                      {formatNum(formatWeight(h.delta, unit), language)} {unitLabel}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">{copy.logSecondSessionHint}</p>
            )}
          </div>

          <div className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-1.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">{copy.hardSessionReminder}</p>
            {recentHardNote ? (
              <>
                <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                  {pickText(language, recentHardNote.routineTitle, recentHardNote.routineTitleFa)} ·{' '}
                  {localizeSessionDate(recentHardNote.dateStr, recentHardNote.dateLabel, language)}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                  {pickText(language, recentHardNote.notes, recentHardNote.notesFa) ||
                    copy.noHardNoteFallback}
                </p>
              </>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">{copy.hardSetHint}</p>
            )}
          </div>
        </section>
      </div>
    );
  }

  // ------------------------------------------------------------------
  // ACTIVE WORKOUT LOGGER (Focus Mode + Fast Per-Set Notes + Delta)
  // ------------------------------------------------------------------
  const stats = computeSessionStats(activeDraft.exercises);

  const mutateExercises = (next: SessionExercise[]) => {
    const nextStats = computeSessionStats(next);
    onUpdateDraft({
      ...activeDraft,
      exercises: next,
      totalSets: nextStats.totalSets,
      completedSets: nextStats.completedSets,
      totalVolume: nextStats.totalVolume,
      durationSec: editingExistingId ? activeDraft.durationSec : elapsedSec,
      updatedAtMs: Date.now(),
    });
  };

  const updateSet = (exIdx: number, setIdx: number, patch: Partial<LoggedSet>) => {
    const next = activeDraft.exercises.map((ex, i) => {
      if (i !== exIdx) return ex;
      const sets = ex.sets.map((s, j) => (j === setIdx ? { ...s, ...patch } : s));
      return { ...ex, sets };
    });
    mutateExercises(next);
    if (patch.completed === true && restEnabled && defaultRestSec > 0) {
      setRestRemaining(defaultRestSec);
    }
  };

  const addSetToExercise = (exIdx: number) => {
    const ex = activeDraft.exercises[exIdx];
    const last = ex.sets[ex.sets.length - 1];
    const nextSet: LoggedSet = {
      id: makeSafeId('set'),
      weight: last ? last.weight : 0,
      reps: last ? last.reps : 10,
      rir: null,
      completed: false,
      tag: 'normal',
      note: '',
    };
    const next = activeDraft.exercises.map((item, i) =>
      i === exIdx ? { ...item, sets: [...item.sets, nextSet] } : item
    );
    mutateExercises(next);
  };

  const removeSetFromExercise = (exIdx: number, setIdx: number) => {
    const ex = activeDraft.exercises[exIdx];
    if (ex.sets.length <= 1) return;
    const next = activeDraft.exercises.map((item, i) =>
      i === exIdx ? { ...item, sets: item.sets.filter((_, j) => j !== setIdx) } : item
    );
    mutateExercises(next);
  };

  const copyPreviousToExercise = (exIdx: number) => {
    const ex = activeDraft.exercises[exIdx];
    const prev = prevByExerciseKey.get(ex.key);
    if (!prev) return;
    const clonedSets: LoggedSet[] = prev.exercise.sets.map((s) => ({
      id: makeSafeId('set'),
      weight: s.weight,
      reps: s.reps,
      rir: null,
      completed: false,
      tag: s.tag,
      note: '',
    }));
    const next = activeDraft.exercises.map((item, i) =>
      i === exIdx ? { ...item, sets: clonedSets } : item
    );
    mutateExercises(next);
  };

  const updateExerciseNote = (exIdx: number, value: string) => {
    const next = activeDraft.exercises.map((item, i) =>
      i === exIdx ? { ...item, ...(language === 'fa' ? { notesFa: value } : { notes: value }) } : item
    );
    mutateExercises(next);
  };

  const removeExercise = (exIdx: number) => {
    const next = activeDraft.exercises.filter((_, i) => i !== exIdx);
    mutateExercises(next);
  };

  const moveExercise = (exIdx: number, dir: -1 | 1) => {
    const target = exIdx + dir;
    if (target < 0 || target >= activeDraft.exercises.length) return;
    const next = [...activeDraft.exercises];
    const [moved] = next.splice(exIdx, 1);
    next.splice(target, 0, moved);
    mutateExercises(next);
  };

  const addExerciseToSession = (preset?: {
    key: string;
    name: string;
    nameFa: string;
    muscleGroup: string;
    loadType: LoadType;
  }) => {
    const name = (preset ? preset.name : customExName).trim();
    if (!name) return;
    const prev = prevByExerciseKey.get(preset ? preset.key : slugifyExerciseKey(name));
    const seedWeight = prev ? prev.bestWeight : 0;
    const newEx: SessionExercise = {
      id: makeSafeId('sex'),
      key: preset ? preset.key : slugifyExerciseKey(name),
      name,
      nameFa: preset ? preset.nameFa : name,
      muscleGroup: preset ? preset.muscleGroup : customExMuscle,
      loadType: preset ? preset.loadType : customExLoad,
      groupType: preset ? 'straight' : customExGroup,
      notes: '',
      notesFa: '',
      sets: [1, 2, 3].map(() => ({
        id: makeSafeId('set'),
        weight: seedWeight,
        reps: 10,
        rir: null,
        completed: false,
        tag: 'normal',
        note: '',
      })),
    };
    mutateExercises([...activeDraft.exercises, newEx]);
    setCustomExName('');
    setShowAddEx(false);
  };

  const handleFinish = async () => {
    setSaving(true);
    try {
      await onFinishDraft({
        ...activeDraft,
        isFinished: true,
        durationSec: editingExistingId ? activeDraft.durationSec : elapsedSec,
        totalSets: stats.totalSets,
        completedSets: stats.completedSets,
        totalVolume: stats.totalVolume,
        updatedAtMs: Date.now(),
      });
    } finally {
      setSaving(false);
    }
  };

  const progressPct = stats.totalSets > 0 ? Math.round((stats.completedSets / stats.totalSets) * 100) : 0;
  const visibleEntries = focusMode
    ? activeDraft.exercises
        .map((ex, idx) => ({ ex, exIdx: idx }))
        .filter((item) => item.exIdx === focusedExIdx)
    : activeDraft.exercises.map((ex, idx) => ({ ex, exIdx: idx }));

  return (
    <div className="space-y-5 pb-6">
      {/* Active Session Top Summary */}
      <div className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-teal-700 dark:text-teal-400 font-medium">
              {editingExistingId ? copy.editingSessionLabel : copy.activeWorkoutLabel}
            </p>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 truncate">
              {pickText(language, activeDraft.routineTitle, activeDraft.routineTitleFa)}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              {!editingExistingId && <span>{formatElapsed(elapsedSec, language)}</span>}
              {!editingExistingId && <span aria-hidden="true">·</span>}
              <span>
                {formatNum(stats.completedSets, language)}/{formatNum(stats.totalSets, language)}{' '}
                {copy.sets}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {formatNum(
                  Math.round(toDisplayWeight(stats.totalVolume, unit)).toLocaleString('en-US'),
                  language
                )}{' '}
                {unitLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {activeDraft.exercises.length > 0 && (
              <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => setLoggerMode('guided')}
                  className={`px-3 py-2 rounded-lg text-xs font-medium min-h-[38px] whitespace-nowrap transition-colors ${
                    loggerMode === 'guided'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {copy.stepMode}
                </button>
                <button
                  type="button"
                  onClick={() => setLoggerMode('list')}
                  className={`px-3 py-2 rounded-lg text-xs font-medium min-h-[38px] whitespace-nowrap transition-colors ${
                    loggerMode === 'list'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {copy.listMode}
                </button>
              </div>
            )}
            {loggerMode === 'list' && activeDraft.exercises.length > 1 && (
              <button
                type="button"
                onClick={() => setFocusMode((v) => !v)}
                className={`px-3 py-2.5 rounded-xl border text-xs font-medium min-h-[44px] whitespace-nowrap ${
                  focusMode
                    ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {focusMode ? copy.allExercisesMode : copy.focusMode}
              </button>
            )}
            <button
              type="button"
              onClick={onDiscardDraft}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[44px] whitespace-nowrap"
            >
              {copy.discardDraft}
            </button>
            <button
              type="button"
              disabled={saving || stats.completedSets === 0}
              onClick={handleFinish}
              className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors min-h-[44px] whitespace-nowrap inline-flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              {saving ? copy.saving : copy.finishWorkout}
            </button>
          </div>
        </div>

        <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
          <div
            className={`h-full bg-teal-600 dark:bg-teal-400 transition-transform duration-200 ${
              isRtl ? 'origin-right' : 'origin-left'
            }`}
            style={{ transform: `scaleX(${progressPct / 100})` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={activeDraft.dateStr}
              onChange={(e) => onUpdateDraft({ ...activeDraft, dateStr: e.target.value })}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs tabular-nums text-slate-700 dark:text-slate-200 min-h-[36px]"
            />
            <input
              type="text"
              value={activeDraft.dateLabel}
              onChange={(e) => onUpdateDraft({ ...activeDraft, dateLabel: e.target.value })}
              placeholder={copy.dateLabelPlaceholder}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-xs text-slate-700 dark:text-slate-200 w-36 min-h-[36px]"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (restRemaining !== null) setRestRemaining(null);
                else setRestEnabled((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium min-h-[36px] border transition-colors ${
                restRemaining !== null
                  ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200'
                  : restEnabled
                    ? 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    : 'border-slate-200 dark:border-slate-800 text-slate-400'
              }`}
            >
              <Timer className="w-3.5 h-3.5" />
              <span className="tabular-nums">
                {restRemaining !== null
                  ? `${copy.restTimer} ${formatElapsed(restRemaining, language)}`
                  : `${copy.autoRest} ${formatNum(defaultRestSec, language)}${copy.secSuffix} ${
                      restEnabled ? copy.on : copy.off
                    }`}
              </span>
            </button>
            {restRemaining !== null && (
              <>
                <button
                  type="button"
                  onClick={() => setRestRemaining((r) => (r || 0) + 15)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs tabular-nums min-h-[36px]"
                >
                  +{formatNum(15, language)}
                  {copy.secSuffix}
                </button>
                <button
                  type="button"
                  onClick={() => setRestRemaining(null)}
                  className="px-2.5 py-1.5 rounded-lg text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 min-h-[36px]"
                >
                  {copy.skipRest}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Focus Mode Stepper (only in full list view) */}
        {loggerMode === 'list' && focusMode && activeDraft.exercises.length > 0 && (
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              disabled={focusedExIdx === 0}
              onClick={() => setFocusedExIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium disabled:opacity-35 min-h-[40px]"
            >
              {isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              {copy.prevExercise}
            </button>
            <span className="text-xs font-medium tabular-nums text-slate-600 dark:text-slate-300">
              {formatNum(focusedExIdx + 1, language)} /{' '}
              {formatNum(activeDraft.exercises.length, language)}
            </span>
            <button
              type="button"
              disabled={focusedExIdx >= activeDraft.exercises.length - 1}
              onClick={() =>
                setFocusedExIdx((i) => Math.min(activeDraft.exercises.length - 1, i + 1))
              }
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium disabled:opacity-35 min-h-[40px]"
            >
              {copy.nextExercise}
              {isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        )}
      </div>

      {/* Guided Prev / Big Current / Next Set Stepper */}
      {loggerMode === 'guided' && activeDraft.exercises.length > 0 ? (
        <GuidedSetLogger
          exercises={activeDraft.exercises}
          prevByExerciseKey={prevByExerciseKey}
          unit={unit}
          language={language}
          onUpdateSet={updateSet}
          onAddSet={addSetToExercise}
        />
      ) : (
      /* Exercise Logging Cards (Full List View) */
      <div className="space-y-4">
        {visibleEntries.map(({ ex, exIdx }) => {
          const prev = prevByExerciseKey.get(ex.key);
          const curBest = ex.sets
            .filter((s) => s.completed)
            .reduce((acc, s) => Math.max(acc, s.weight), 0);
          const delta =
            prev && curBest > 0 ? Math.round((curBest - prev.bestWeight) * 100) / 100 : null;
          const prevNoteText = prev
            ? pickText(language, prev.exercise.notes, prev.exercise.notesFa)
            : '';

          return (
            <article
              key={ex.id}
              className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="font-mono text-xs text-slate-400 tabular-nums">
                      {formatNum(String(exIdx + 1).padStart(2, '0'), language)}
                    </span>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {pickText(language, ex.name, ex.nameFa)}
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                    <span>{localizeMuscle(ex.muscleGroup, language)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {ex.loadType === 'per_side'
                        ? copy.perSide
                        : ex.loadType === 'bodyweight'
                          ? copy.bodyweight
                          : copy.total}
                    </span>
                    {ex.groupType !== 'straight' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-teal-700 dark:text-teal-400 font-medium">
                          {ex.groupType === 'superset'
                            ? copy.superset
                            : ex.groupType === 'drop'
                              ? copy.dropSet
                              : copy.triset}
                        </span>
                      </>
                    )}
                    {delta !== null && delta !== 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`tabular-nums font-medium ${
                            delta > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {delta > 0 ? '↑ +' : '↓ '}
                          {formatNum(formatWeight(delta, unit), language)} {unitLabel} {copy.vsLast}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label="Move up"
                    onClick={() => moveExercise(exIdx, -1)}
                    disabled={exIdx === 0}
                    className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    onClick={() => moveExercise(exIdx, 1)}
                    disabled={exIdx === activeDraft.exercises.length - 1}
                    className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={copy.deleteRoutine}
                    onClick={() => removeExercise(exIdx)}
                    className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Previous session benchmark */}
              {prev && (
                <div className="bg-slate-50 dark:bg-slate-900/60 rounded-xl px-3.5 py-2.5 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">
                      {copy.prev} ({localizeSessionDate(prev.session.dateStr, prev.session.dateLabel, language)}):{' '}
                      <span className="tabular-nums">
                        {prev.exercise.sets
                          .filter((s) => s.completed)
                          .map(
                            (s) =>
                              `${formatNum(formatWeight(s.weight, unit), language)}×${formatNum(
                                s.reps,
                                language
                              )}`
                          )
                          .join(' · ')}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => copyPreviousToExercise(exIdx)}
                      className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 font-medium hover:underline whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copy.copyPrev}
                    </button>
                  </div>
                  {prevNoteText && (
                    <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                      {prevNoteText}
                    </p>
                  )}
                </div>
              )}

              {/* Column Header */}
              <div className="grid grid-cols-[44px_1fr_1fr_44px] sm:grid-cols-[48px_1fr_1fr_auto_44px_48px] gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400 px-1">
                <span>{copy.setLabel}</span>
                <span className="text-center">
                  {copy.weight} ({unitLabel})
                </span>
                <span className="text-center">{copy.reps}</span>
                <span className="hidden sm:block text-center">{copy.repsLeft}</span>
                <span className="hidden sm:block text-center">{copy.setNoteToggle}</span>
                <span className="text-center">{copy.done}</span>
              </div>

              {/* Set Rows */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {ex.sets.map((s, sIdx) => {
                  const displayW = toDisplayWeight(s.weight, unit);
                  const prevSet = prev?.exercise.sets.filter((ps) => ps.completed)[sIdx] || null;
                  const outcome = s.completed ? computeSetOutcome(s, prevSet) : null;
                  const outcomeInfo = outcome ? outcomeLabel(outcome) : null;
                  const noteOpen = openSetNoteId === s.id;

                  const cycleTag = () => {
                    const nextIdx = (SET_TAG_CYCLE.indexOf(s.tag) + 1) % SET_TAG_CYCLE.length;
                    updateSet(exIdx, sIdx, { tag: SET_TAG_CYCLE[nextIdx] });
                  };

                  return (
                    <div
                      key={s.id}
                      className={`py-2.5 transition-colors space-y-2 ${
                        s.completed ? 'bg-teal-50/40 dark:bg-teal-950/20 -mx-2 px-2 rounded-xl' : ''
                      }`}
                    >
                      <div className="grid grid-cols-[44px_1fr_1fr_44px] sm:grid-cols-[48px_1fr_1fr_auto_44px_48px] gap-2 items-center">
                        <button
                          type="button"
                          onClick={cycleTag}
                          title={tagTitle(s.tag)}
                          className="min-h-[44px] w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center tabular-nums text-xs text-slate-700 dark:text-slate-200 hover:border-teal-500"
                        >
                          <span className="font-semibold leading-none">
                            {formatNum(sIdx + 1, language)}
                          </span>
                          {s.tag !== 'normal' && (
                            <span
                              className={`text-[10px] leading-tight mt-0.5 font-semibold ${
                                s.tag === 'heavy'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : s.tag === 'drop'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-slate-500'
                              }`}
                            >
                              {tagCode(s.tag)}
                            </span>
                          )}
                        </button>

                        {/* Weight Stepper */}
                        <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] overflow-hidden min-h-[44px]">
                          <button
                            type="button"
                            aria-label="Decrease weight"
                            onClick={() =>
                              updateSet(exIdx, sIdx, {
                                weight: Math.max(0, Math.round((s.weight - stepKg) * 100) / 100),
                              })
                            }
                            className="w-9 h-[44px] flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            value={displayW === 0 ? '' : displayW}
                            placeholder="0"
                            onChange={(e) => {
                              const raw = e.target.value;
                              const kg = raw === '' ? 0 : fromDisplayWeight(Number(raw), unit);
                              updateSet(exIdx, sIdx, { weight: Math.max(0, kg) });
                            }}
                            className="w-full text-center font-mono text-sm font-semibold tabular-nums bg-transparent focus:outline-none text-slate-900 dark:text-slate-100 min-w-0"
                          />
                          <button
                            type="button"
                            aria-label="Increase weight"
                            onClick={() =>
                              updateSet(exIdx, sIdx, {
                                weight: Math.round((s.weight + stepKg) * 100) / 100,
                              })
                            }
                            className="w-9 h-[44px] flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Reps Stepper */}
                        <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] overflow-hidden min-h-[44px]">
                          <button
                            type="button"
                            aria-label="Decrease reps"
                            onClick={() =>
                              updateSet(exIdx, sIdx, { reps: Math.max(0, s.reps - 1) })
                            }
                            className="w-9 h-[44px] flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            min="0"
                            value={s.reps === 0 ? '' : s.reps}
                            placeholder="0"
                            onChange={(e) =>
                              updateSet(exIdx, sIdx, {
                                reps: Math.max(0, Math.round(Number(e.target.value) || 0)),
                              })
                            }
                            className="w-full text-center font-mono text-sm font-semibold tabular-nums bg-transparent focus:outline-none text-slate-900 dark:text-slate-100 min-w-0"
                          />
                          <button
                            type="button"
                            aria-label="Increase reps"
                            onClick={() => updateSet(exIdx, sIdx, { reps: s.reps + 1 })}
                            className="w-9 h-[44px] flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Desktop RIR */}
                        <div className="hidden sm:flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
                          {rirOptions.map((opt) => {
                            const active = s.rir === opt.val;
                            return (
                              <button
                                key={opt.val}
                                type="button"
                                title={opt.title}
                                onClick={() =>
                                  updateSet(exIdx, sIdx, { rir: active ? null : opt.val })
                                }
                                className={`w-7 h-8 rounded-lg text-[11px] font-semibold transition-colors ${
                                  active
                                    ? opt.val === -1
                                      ? 'bg-rose-600 text-white'
                                      : opt.val === 0
                                        ? 'bg-amber-600 text-white'
                                        : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>

                        {/* Desktop Per-Set Note Toggle */}
                        <button
                          type="button"
                          title={copy.setNoteToggle}
                          onClick={() => setOpenSetNoteId(noteOpen ? null : s.id)}
                          className={`hidden sm:inline-flex min-h-[40px] w-[40px] items-center justify-center rounded-xl border transition-colors ${
                            noteOpen || s.note
                              ? 'border-teal-500 text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/40'
                              : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-700'
                          }`}
                        >
                          <MessageSquarePlus className="w-4 h-4" />
                        </button>

                        {/* Complete Set */}
                        <button
                          type="button"
                          aria-label={copy.done}
                          onClick={() => updateSet(exIdx, sIdx, { completed: !s.completed })}
                          className={`min-h-[44px] w-[44px] rounded-xl flex items-center justify-center border transition-colors ${
                            s.completed
                              ? 'bg-teal-600 border-teal-600 text-white'
                              : 'border-slate-300 dark:border-slate-700 text-slate-400 hover:border-teal-500 hover:text-teal-600'
                          }`}
                        >
                          <Check className="w-5 h-5" />
                        </button>
                      </div>

                      {/* Outcome comparison & quick mobile controls */}
                      <div className="flex flex-wrap items-center justify-between gap-2 ps-[52px]">
                        <div className="flex sm:hidden items-center gap-1">
                          {rirOptions.map((opt) => {
                            const active = s.rir === opt.val;
                            return (
                              <button
                                key={opt.val}
                                type="button"
                                onClick={() =>
                                  updateSet(exIdx, sIdx, { rir: active ? null : opt.val })
                                }
                                className={`min-w-[30px] h-7 rounded-lg text-[11px] font-semibold border transition-colors ${
                                  active
                                    ? opt.val === -1
                                      ? 'bg-rose-600 border-rose-600 text-white'
                                      : opt.val === 0
                                        ? 'bg-amber-600 border-amber-600 text-white'
                                        : 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-900'
                                    : 'border-slate-200 dark:border-slate-700 text-slate-500'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-3 text-[11px]">
                          {outcomeInfo && (
                            <span className={`font-medium ${outcomeInfo.cls}`}>
                              {outcomeInfo.text}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setOpenSetNoteId(noteOpen ? null : s.id)}
                            className="sm:hidden inline-flex items-center gap-1 text-slate-500 hover:text-teal-600"
                          >
                            <MessageSquarePlus className="w-3.5 h-3.5" />
                            {copy.setNoteToggle}
                          </button>
                          {ex.sets.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeSetFromExercise(exIdx, sIdx)}
                              className="sm:hidden text-slate-400 hover:text-rose-600"
                              aria-label="Remove set"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Inline Per-Set Note Field */}
                      {(noteOpen || s.note) && (
                        <div className="ps-[52px]">
                          <input
                            type="text"
                            value={s.note || ''}
                            onChange={(e) => updateSet(exIdx, sIdx, { note: e.target.value })}
                            placeholder={copy.setNotePlaceholder}
                            className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 focus:border-teal-500 focus:outline-none text-xs text-slate-700 dark:text-slate-200"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="space-y-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => addSetToExercise(exIdx)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {copy.addSet}
                  </button>
                  {ex.sets.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeSetFromExercise(exIdx, ex.sets.length - 1)}
                      className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs text-slate-500 hover:text-rose-600 min-h-[40px]"
                    >
                      <Minus className="w-3.5 h-3.5" />
                      {copy.removeLastSet}
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  value={language === 'fa' ? (ex.notesFa ?? ex.notes) : ex.notes}
                  onChange={(e) => updateExerciseNote(exIdx, e.target.value)}
                  placeholder={copy.exerciseNotePlaceholder}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-transparent focus:border-teal-500 focus:outline-none text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
                />
              </div>
            </article>
          );
        })}
      </div>
      )}

      <button
        type="button"
        onClick={() => setShowAddEx(true)}
        className="w-full py-3.5 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300 hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-400 transition-colors inline-flex items-center justify-center gap-2 min-h-[52px]"
      >
        <Plus className="w-4 h-4" />
        {copy.addExercise}
      </button>

      {/* Session Reflection Footer */}
      <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {copy.sessionNoteLabel}
          </h2>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            {(['easy', 'moderate', 'hard', 'max'] as WorkoutFeeling[]).map((f) => {
              const active = activeDraft.feeling === f;
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => onUpdateDraft({ ...activeDraft, feeling: f })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {copy[f]}
                </button>
              );
            })}
          </div>
        </div>

        <textarea
          rows={3}
          value={language === 'fa' ? (activeDraft.notesFa ?? activeDraft.notes) : activeDraft.notes}
          onChange={(e) =>
            onUpdateDraft({
              ...activeDraft,
              ...(language === 'fa' ? { notesFa: e.target.value } : { notes: e.target.value }),
            })
          }
          placeholder={copy.sessionNotePlaceholder}
          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 focus:border-teal-500 focus:outline-none text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 leading-relaxed"
        />

        <button
          type="button"
          disabled={saving || stats.completedSets === 0}
          onClick={handleFinish}
          className="w-full py-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors min-h-[50px] inline-flex items-center justify-center gap-2"
        >
          <Check className="w-4 h-4" />
          {saving
            ? copy.saving
            : `${copy.finishWorkout} (${formatNum(stats.completedSets, language)} ${copy.sets} · ${formatNum(
                Math.round(toDisplayWeight(stats.totalVolume, unit)).toLocaleString('en-US'),
                language
              )} ${unitLabel})`}
        </button>
      </section>

      {/* Add Exercise Modal */}
      {showAddEx && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-white dark:bg-[#121826] rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {copy.addExercise}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddEx(false)}
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-5">
              <div className="space-y-3">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {copy.createCustomMovement}
                </p>
                <input
                  type="text"
                  value={customExName}
                  onChange={(e) => setCustomExName(e.target.value)}
                  placeholder={copy.exerciseNameEn}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm min-h-[44px]"
                />
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={customExMuscle}
                    onChange={(e) => setCustomExMuscle(e.target.value)}
                    className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-xs min-h-[40px]"
                  >
                    {MUSCLE_GROUPS.map((mg) => (
                      <option key={mg} value={mg}>
                        {localizeMuscle(mg, language)}
                      </option>
                    ))}
                  </select>
                  <select
                    value={customExLoad}
                    onChange={(e) => setCustomExLoad(e.target.value as LoadType)}
                    className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-xs min-h-[40px]"
                  >
                    <option value="per_side">{copy.perSide}</option>
                    <option value="total">{copy.total}</option>
                    <option value="bodyweight">{copy.bodyweight}</option>
                  </select>
                  <select
                    value={customExGroup}
                    onChange={(e) => setCustomExGroup(e.target.value as SetGroupType)}
                    className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-xs min-h-[40px]"
                  >
                    <option value="straight">{copy.straight}</option>
                    <option value="superset">{copy.superset}</option>
                    <option value="drop">{copy.dropSet}</option>
                    <option value="triset">{copy.triset}</option>
                  </select>
                </div>
                <button
                  type="button"
                  disabled={!customExName.trim()}
                  onClick={() => addExerciseToSession()}
                  className="w-full py-2.5 rounded-xl bg-teal-600 disabled:opacity-40 text-white text-sm font-medium min-h-[44px]"
                >
                  {copy.addMovement}
                </button>
              </div>

              {knownExercises.length > 0 && (
                <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-4">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {copy.pickFromLibrary}
                  </p>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {knownExercises.map((k) => (
                      <button
                        key={k.key}
                        type="button"
                        onClick={() => addExerciseToSession(k)}
                        className="w-full py-2.5 flex items-center justify-between gap-2 text-start hover:text-teal-700 dark:hover:text-teal-400 min-h-[44px]"
                      >
                        <p className="text-sm font-medium truncate">
                          {pickText(language, k.name, k.nameFa)}
                        </p>
                        <span className="text-xs text-slate-400 shrink-0">
                          {localizeMuscle(k.muscleGroup, language)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
