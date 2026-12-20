import { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Edit3,
  Minus,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { AddMovementModal } from './AddMovementModal';
import { BodyGoalsSection } from './BodyGoalsSection';
import { MuscleBody3D, type MuscleIntensityMap } from './MuscleBody3D';
import { formatNum, localizeMuscle, localizeUnit, t } from '../lib/i18n';
import { MUSCLE_LIBRARY } from '../lib/muscleSuggestions';
import {
  formatWeight,
  localizeRoutineTitle,
  localizeSessionDate,
  pickText,
  toDisplayWeight,
  type AppLanguage,
  type BodyProfile,
  type CustomExercise,
  type ExerciseLog,
  type LoadType,
  type LoggedSet,
  type Routine,
  type WeightUnit,
  type WorkoutSession,
} from '../types/workout';

interface ProgressViewProps {
  routines: Routine[];
  sessions: WorkoutSession[];
  exerciseLogs: ExerciseLog[];
  customExercises: CustomExercise[];
  bodyProfile: BodyProfile;
  userId: string;
  initialSubTab?: 'map' | 'goals' | 'charts';
  unit: WeightUnit;
  language: AppLanguage;
  darkMode: boolean;
  onEditSession: (session: WorkoutSession) => void;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onSaveBodyProfile: (next: BodyProfile) => Promise<void>;
  onAddRecommendedPlan: (routines: Routine[]) => Promise<void>;
  onStartTargetedWorkout: (muscles: string[]) => void;
  onSaveCustomExercise: (ex: CustomExercise, targetRoutineId?: string) => Promise<void>;
  onDeleteCustomExercise: (exerciseId: string) => Promise<void>;
}

type ChartMetric = 'bestWeight' | 'estimated1RM' | 'totalVolume';
type TrendFilter = 'all' | 'up' | 'steady' | 'down';
type TimeRange = '7d' | '30d' | 'all';

const BODY_MUSCLES = [
  'Legs',
  'Back',
  'Chest',
  'Shoulders',
  'Arms',
  'Glutes',
  'Calves',
  'Core',
] as const;

interface MovementSummary {
  key: string;
  name: string;
  nameFa: string;
  muscleGroup: string;
  loadType: LoadType;
  logs: ExerciseLog[];
  firstWeight: number;
  latestWeight: number;
  bestEver: number;
  latest1RM: number;
  delta: number;
  avgRir: number | null;
}

interface MuscleDetailEntry {
  id: string;
  sessionId: string;
  dateStr: string;
  dateLabel: string;
  exerciseName: string;
  exerciseNameFa: string;
  loadType: LoadType;
  sets: LoggedSet[];
  note: string;
  noteFa?: string;
}

function normalizeMuscleGroup(raw: string): string {
  const lower = (raw || '').trim().toLowerCase();
  if (lower.includes('leg') || lower.includes('quad') || lower.includes('ham')) return 'Legs';
  if (lower.includes('back') || lower.includes('lat') || lower.includes('trap')) return 'Back';
  if (lower.includes('chest') || lower.includes('pec')) return 'Chest';
  if (lower.includes('shoulder') || lower.includes('delt')) return 'Shoulders';
  if (lower.includes('arm') || lower.includes('bicep') || lower.includes('tricep')) return 'Arms';
  if (lower.includes('glute') || lower.includes('hip')) return 'Glutes';
  if (lower.includes('calv') || lower.includes('calf')) return 'Calves';
  if (lower.includes('core') || lower.includes('ab')) return 'Core';
  return BODY_MUSCLES.includes(raw as (typeof BODY_MUSCLES)[number]) ? raw : 'Other';
}

function daysAgoIso(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function ProgressView({
  routines,
  sessions,
  exerciseLogs,
  customExercises,
  bodyProfile,
  userId,
  initialSubTab = 'map',
  unit,
  language,
  darkMode,
  onEditSession,
  onDeleteSession,
  onSaveBodyProfile,
  onAddRecommendedPlan,
  onStartTargetedWorkout,
  onSaveCustomExercise,
  onDeleteCustomExercise,
}: ProgressViewProps) {
  const copy = t(language);
  const unitLabel = localizeUnit(unit, language);
  const [subTab, setSubTab] = useState<'map' | 'goals' | 'charts'>(initialSubTab);
  const [timeRange, setTimeRange] = useState<TimeRange>('all');
  const [selectedMuscle, setSelectedMuscle] = useState<string>('');
  const [showAddMovementModal, setShowAddMovementModal] = useState<boolean>(false);
  const [confirmDeleteMovementId, setConfirmDeleteMovementId] = useState<string | null>(null);
  const [compareRoutineId, setCompareRoutineId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [trendFilter, setTrendFilter] = useState<TrendFilter>('all');
  const [metric, setMetric] = useState<ChartMetric>('bestWeight');
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const savedForSelectedMuscle = useMemo(() => {
    if (!selectedMuscle) return [];
    return customExercises.filter((ex) => ex.muscleGroups.includes(selectedMuscle));
  }, [customExercises, selectedMuscle]);

  const rangeSessions = useMemo(() => {
    const sorted = [...sessions].sort((a, b) => b.dateStr.localeCompare(a.dateStr));
    if (timeRange === 'all') return sorted;
    const cutoff = daysAgoIso(timeRange === '7d' ? 7 : 30);
    return sorted.filter((s) => s.dateStr >= cutoff);
  }, [sessions, timeRange]);

  const muscleIntensities = useMemo<MuscleIntensityMap>(() => {
    const map: Record<string, { sets: number; volume: number }> = {};
    let maxSets = 0;

    for (const sess of rangeSessions) {
      for (const ex of sess.exercises) {
        const key = normalizeMuscleGroup(ex.muscleGroup);
        if (!map[key]) map[key] = { sets: 0, volume: 0 };
        const mult = ex.loadType === 'per_side' ? 2 : 1;
        for (const s of ex.sets) {
          if (!s.completed) continue;
          map[key].sets += 1;
          map[key].volume += Math.max(0, s.weight) * Math.max(0, s.reps) * mult;
        }
        if (map[key].sets > maxSets) maxSets = map[key].sets;
      }
    }

    const out: MuscleIntensityMap = {};
    for (const [key, val] of Object.entries(map)) {
      out[key] = {
        sets: val.sets,
        volume: Math.round(val.volume),
        ratio: maxSets > 0 ? val.sets / maxSets : 0,
      };
    }
    return out;
  }, [rangeSessions]);

  const undertrainedMuscles = useMemo(() => {
    return BODY_MUSCLES.map((m) => ({
      muscle: m,
      sets: muscleIntensities[m]?.sets || 0,
      volume: muscleIntensities[m]?.volume || 0,
    }))
      .filter((item) => item.sets <= 6)
      .sort((a, b) => a.sets - b.sets);
  }, [muscleIntensities]);

  const muscleDetails = useMemo(() => {
    if (!selectedMuscle) return null;
    const entries: MuscleDetailEntry[] = [];
    const byDate = new Map<string, { dateStr: string; dateLabel: string; volume: number; sets: number }>();
    let totalSets = 0;
    let totalVolume = 0;
    let missedSets = 0;
    let rirSum = 0;
    let rirCount = 0;

    for (const sess of rangeSessions) {
      for (const ex of sess.exercises) {
        if (normalizeMuscleGroup(ex.muscleGroup) !== selectedMuscle) continue;
        const completed = ex.sets.filter((s) => s.completed);
        if (completed.length === 0) continue;

        const mult = ex.loadType === 'per_side' ? 2 : 1;
        let exVol = 0;
        for (const s of completed) {
          totalSets += 1;
          const v = Math.max(0, s.weight) * Math.max(0, s.reps) * mult;
          totalVolume += v;
          exVol += v;
          if (s.rir === -1) {
            missedSets += 1;
          } else if (s.rir !== null) {
            rirSum += s.rir;
            rirCount += 1;
          }
        }

        const existingDate = byDate.get(sess.dateStr) || {
          dateStr: sess.dateStr,
          dateLabel: sess.dateLabel,
          volume: 0,
          sets: 0,
        };
        existingDate.volume += exVol;
        existingDate.sets += completed.length;
        byDate.set(sess.dateStr, existingDate);

        entries.push({
          id: `${sess.id}_${ex.id}`,
          sessionId: sess.id,
          dateStr: sess.dateStr,
          dateLabel: sess.dateLabel,
          exerciseName: ex.name,
          exerciseNameFa: ex.nameFa,
          loadType: ex.loadType,
          sets: completed,
          note: ex.notes,
          noteFa: ex.notesFa,
        });
      }
    }

    const chart = [...byDate.values()]
      .sort((a, b) => a.dateStr.localeCompare(b.dateStr))
      .map((row) => ({
        label: localizeSessionDate(row.dateStr, row.dateLabel, language),
        dateStr: row.dateStr,
        volume: Math.round(toDisplayWeight(row.volume, unit)),
        sets: row.sets,
      }));

    return {
      totalSets,
      totalVolume: Math.round(totalVolume),
      successRate: totalSets > 0 ? Math.round(((totalSets - missedSets) / totalSets) * 100) : 0,
      avgRir: rirCount > 0 ? Math.round((rirSum / rirCount) * 10) / 10 : null,
      lastTrained: entries[0] ? localizeSessionDate(entries[0].dateStr, entries[0].dateLabel, language) : '—',
      entries,
      chart,
    };
  }, [selectedMuscle, rangeSessions, language, unit]);

  const movements = useMemo<MovementSummary[]>(() => {
    const grouped = new Map<string, ExerciseLog[]>();
    for (const log of exerciseLogs) {
      const list = grouped.get(log.exerciseKey) || [];
      list.push(log);
      grouped.set(log.exerciseKey, list);
    }

    const result: MovementSummary[] = [];
    for (const [key, list] of grouped.entries()) {
      const asc = [...list].sort((a, b) => a.dateStr.localeCompare(b.dateStr));
      const first = asc[0];
      const latest = asc[asc.length - 1];
      const bestEver = asc.reduce((m, l) => Math.max(m, l.bestWeight), 0);
      const rirEntries = asc.filter((l) => l.avgRir >= 0);
      const avgRir =
        rirEntries.length > 0
          ? Math.round((rirEntries.reduce((s, l) => s + l.avgRir, 0) / rirEntries.length) * 10) / 10
          : null;

      result.push({
        key,
        name: latest.exerciseName,
        nameFa: latest.exerciseNameFa,
        muscleGroup: normalizeMuscleGroup(latest.muscleGroup),
        loadType: latest.loadType,
        logs: asc,
        firstWeight: first.bestWeight,
        latestWeight: latest.bestWeight,
        bestEver,
        latest1RM: latest.estimated1RM,
        delta: Math.round((latest.bestWeight - first.bestWeight) * 100) / 100,
        avgRir,
      });
    }

    return result.sort((a, b) => {
      if (b.logs.length !== a.logs.length) return b.logs.length - a.logs.length;
      return b.delta - a.delta;
    });
  }, [exerciseLogs]);

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movements.filter((m) => {
      if (selectedMuscle && m.muscleGroup !== selectedMuscle) return false;
      if (trendFilter === 'up' && m.delta <= 0) return false;
      if (trendFilter === 'down' && m.delta >= 0) return false;
      if (trendFilter === 'steady' && m.delta !== 0) return false;
      if (!q) return true;
      const localizedName = pickText(language, m.name, m.nameFa).toLowerCase();
      const localizedMuscle = localizeMuscle(m.muscleGroup, language).toLowerCase();
      return (
        localizedName.includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.nameFa.toLowerCase().includes(q) ||
        localizedMuscle.includes(q)
      );
    });
  }, [movements, selectedMuscle, search, trendFilter, language]);

  const activeMovement = useMemo(() => {
    if (selectedKey) {
      const matchInFiltered = filteredMovements.find((m) => m.key === selectedKey);
      if (matchInFiltered) return matchInFiltered;
    }
    return filteredMovements[0] || null;
  }, [filteredMovements, selectedKey]);

  const chartData = useMemo(() => {
    if (!activeMovement) return [];
    return activeMovement.logs.map((l) => ({
      label: localizeSessionDate(l.dateStr, l.dateLabel, language),
      dateStr: l.dateStr,
      bestWeight: toDisplayWeight(l.bestWeight, unit),
      estimated1RM: toDisplayWeight(l.estimated1RM, unit),
      totalVolume: Math.round(toDisplayWeight(l.totalVolume, unit)),
      bestReps: l.bestReps,
      avgRir: l.avgRir,
      note: pickText(language, l.note, l.noteFa),
    }));
  }, [activeMovement, unit, language]);

  // Same-workout comparison options
  const routineOptions = useMemo(() => {
    const sorted = [...routines].sort((a, b) => a.dayNumber - b.dayNumber);
    return sorted.map((r) => {
      const count = sessions.filter((s) => s.routineId === r.id).length;
      return {
        id: r.id,
        title: localizeRoutineTitle(r, language),
        count,
      };
    });
  }, [routines, sessions, language]);

  const activeCompareRoutineId = useMemo(() => {
    if (compareRoutineId && routineOptions.some((o) => o.id === compareRoutineId)) {
      return compareRoutineId;
    }
    const firstWithTwo = routineOptions.find((o) => o.count >= 2);
    return firstWithTwo?.id || routineOptions[0]?.id || '';
  }, [compareRoutineId, routineOptions]);

  const comparison = useMemo(() => {
    if (!activeCompareRoutineId) return null;
    const matching = sessions
      .filter((s) => s.routineId === activeCompareRoutineId)
      .sort((a, b) => b.dateStr.localeCompare(a.dateStr) || b.createdAtMs - a.createdAtMs);
    if (matching.length < 2) {
      return { hasPair: false as const, count: matching.length, latest: matching[0] || null };
    }
    const latest = matching[0];
    const previous = matching[1];

    const rows = latest.exercises.map((ex) => {
      const prevEx = previous.exercises.find((p) => p.key === ex.key);
      const calcBest = (sets: LoggedSet[]) => {
        const done = sets.filter((s) => s.completed);
        let bestW = 0;
        let bestR = 0;
        let vol = 0;
        const mult = ex.loadType === 'per_side' ? 2 : 1;
        for (const s of done) {
          vol += Math.max(0, s.weight) * Math.max(0, s.reps) * mult;
          if (s.weight > bestW || (s.weight === bestW && s.reps > bestR)) {
            bestW = s.weight;
            bestR = s.reps;
          }
        }
        return { bestW, bestR, vol: Math.round(vol), count: done.length };
      };
      const curStats = calcBest(ex.sets);
      const prevStats = prevEx ? calcBest(prevEx.sets) : null;
      return {
        key: ex.key,
        name: pickText(language, ex.name, ex.nameFa),
        loadType: ex.loadType,
        cur: curStats,
        prev: prevStats,
        weightDelta: prevStats ? Math.round((curStats.bestW - prevStats.bestW) * 100) / 100 : null,
        volDelta: prevStats ? Math.round(curStats.vol - prevStats.vol) : null,
      };
    });

    return {
      hasPair: true as const,
      latest,
      previous,
      volumeDelta: Math.round(latest.totalVolume - previous.totalVolume),
      setsDelta: latest.completedSets - previous.completedSets,
      rows,
    };
  }, [activeCompareRoutineId, sessions, language]);

  const sortedSessions = useMemo(
    () => [...sessions].sort((a, b) => b.dateStr.localeCompare(a.dateStr) || b.createdAtMs - a.createdAtMs),
    [sessions]
  );

  const handleSelectMuscle = (muscle: string) => {
    setSelectedMuscle((prev) => (prev === muscle ? '' : muscle));
    setSelectedKey('');
  };

  const formatSignedNum = (val: number) =>
    `${val > 0 ? '+' : ''}${formatNum(formatWeight(val, unit), language)}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {copy.progressTitle}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{copy.progressSubtitle}</p>
        </div>

        {/* Time Range Switch (visible for 3D Map) */}
        {subTab === 'map' && (
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl self-start sm:self-auto">
            {(
              [
                ['7d', copy.range7d],
                ['30d', copy.range30d],
                ['all', copy.rangeAll],
              ] as Array<[TimeRange, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTimeRange(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap min-h-[34px] ${
                  timeRange === id
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 3-Tab Sub-Navigation (Phone-Friendly Segmented Switch) */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800/90 rounded-2xl max-w-xl">
        {(
          [
            ['map', copy.tabBodyMap],
            ['goals', copy.tabGoalsBmi],
            ['charts', copy.tabCharts],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`py-2.5 px-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap truncate min-h-[42px] ${
              subTab === id
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'goals' && (
        <BodyGoalsSection
          profile={bodyProfile}
          sessions={sessions}
          undertrainedMuscles={undertrainedMuscles.map((u) => u.muscle)}
          unit={unit}
          language={language}
          userId={userId}
          onSaveProfile={onSaveBodyProfile}
          onAddRecommendedPlan={onAddRecommendedPlan}
        />
      )}

      {subTab === 'map' && (
      <>
      {/* Interactive 3D Whole-Body Muscle Map + Detail Rail */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-6 bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {copy.bodyMapTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{copy.bodyMapHint}</p>
            </div>
          </div>

          <MuscleBody3D
            intensities={muscleIntensities}
            selectedMuscle={selectedMuscle}
            onSelectMuscle={handleSelectMuscle}
            darkMode={darkMode}
            language={language}
          />

          {/* Compact Legend */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                {copy.legendRest}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-300 dark:bg-teal-400" />
                {copy.legendLight}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-600 dark:bg-teal-500" />
                {copy.legendActive}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-600 dark:bg-amber-500" />
                {copy.legendHigh}
              </span>
            </div>
          </div>
        </div>

        {/* Selected Muscle Group Details */}
        <div className="lg:col-span-6 bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {selectedMuscle
                  ? `${copy.selectedMuscleTitle}: ${localizeMuscle(selectedMuscle, language)}`
                  : copy.selectedMuscleTitle}
              </h2>
              <div className="flex items-center gap-2">
                {selectedMuscle && (
                  <button
                    type="button"
                    onClick={() => setShowAddMovementModal(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold min-h-[34px] whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {copy.addMovementForMuscle}
                  </button>
                )}
                {selectedMuscle && (
                  <button
                    type="button"
                    onClick={() => setSelectedMuscle('')}
                    className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline whitespace-nowrap"
                  >
                    {copy.all}
                  </button>
                )}
              </div>
            </div>

            {/* Muscle Group Filter Buttons */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedMuscle('')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors min-h-[34px] ${
                  !selectedMuscle
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {copy.all}
              </button>
              {BODY_MUSCLES.map((m) => {
                const count = muscleIntensities[m]?.sets || 0;
                const active = selectedMuscle === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleSelectMuscle(m)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors min-h-[34px] ${
                      active
                        ? 'bg-teal-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {localizeMuscle(m, language)}{' '}
                    {count > 0 && (
                      <span className={`font-mono tabular-nums ${active ? 'text-teal-100' : 'text-slate-400'}`}>
                        {formatNum(count, language)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {muscleDetails ? (
            <>
              {/* Inline Stats Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-y border-slate-100 dark:border-slate-800/80">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{copy.sets}</p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatNum(muscleDetails.totalSets, language)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{copy.volume}</p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatNum(Math.round(toDisplayWeight(muscleDetails.totalVolume, unit)), language)}{' '}
                    <span className="text-xs font-normal text-slate-500">{unitLabel}</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{copy.successRate}</p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-teal-700 dark:text-teal-400">
                    {formatNum(muscleDetails.successRate, language)}%
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{copy.lastTrained}</p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {muscleDetails.lastTrained}
                  </p>
                </div>
              </div>

              {/* Mini Linear Chart for Muscle Group Volume */}
              {muscleDetails.chart.length >= 2 && (
                <div className="h-[135px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={muscleDetails.chart} margin={{ top: 6, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.18} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 10, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 10, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload || payload.length === 0) return null;
                          const row = payload[0].payload;
                          return (
                            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs shadow-sm space-y-0.5">
                              <p className="font-semibold text-slate-900 dark:text-slate-100">{row.label}</p>
                              <p className="font-mono tabular-nums text-teal-700 dark:text-teal-400">
                                {copy.volume}: {formatNum(row.volume, language)} {unitLabel}
                              </p>
                              <p className="text-slate-500 font-mono tabular-nums">
                                {formatNum(row.sets, language)} {copy.sets}
                              </p>
                            </div>
                          );
                        }}
                      />
                      <Line
                        type="linear"
                        dataKey="volume"
                        stroke="#0D9488"
                        strokeWidth={2.2}
                        dot={{ r: 3.5, fill: '#0D9488', strokeWidth: 0 }}
                        activeDot={{ r: 5, fill: '#0D9488' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}

              {/* Logged Sets Breakdown */}
              <div className="overflow-y-auto max-h-[220px] divide-y divide-slate-100 dark:divide-slate-800/80 -mx-1 px-1">
                {muscleDetails.entries.length === 0 ? (
                  <p className="py-5 text-center text-xs text-slate-500">{copy.noMatchingMovements}</p>
                ) : (
                  muscleDetails.entries.map((entry) => (
                    <div key={entry.id} className="py-2.5 space-y-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {pickText(language, entry.exerciseName, entry.exerciseNameFa)}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {localizeSessionDate(entry.dateStr, entry.dateLabel, language)}
                        </span>
                      </div>
                      <p className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {entry.sets
                          .map((s) => {
                            const w = formatNum(formatWeight(s.weight, unit), language);
                            const r = formatNum(s.reps, language);
                            const rir =
                              s.rir === -1
                                ? ` (${copy.outcomeMissed})`
                                : s.rir !== null
                                  ? ` (${formatNum(s.rir, language)} ${copy.leftShort})`
                                  : '';
                            return `${w}×${r}${rir}`;
                          })
                          .join('  ·  ')}
                      </p>
                      {pickText(language, entry.note, entry.noteFa) && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                          {pickText(language, entry.note, entry.noteFa)}
                        </p>
                      )}
                      {entry.sets
                        .filter((s) => s.note && s.note.trim())
                        .map((s, idx) => (
                          <p key={s.id} className="text-[11px] text-teal-700 dark:text-teal-400">
                            {copy.setLabel} {formatNum(idx + 1, language)}: {s.note}
                          </p>
                        ))}
                    </div>
                  ))
                )}
              </div>

              {/* Saved Multi-Muscle Trainer Movements for Selected Muscle */}
              <div className="border-t border-slate-100 dark:border-slate-800/80 pt-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {copy.savedMovementsTitle} ({formatNum(savedForSelectedMuscle.length, language)})
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowAddMovementModal(true)}
                    className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {copy.addMovementForMuscle}
                  </button>
                </div>

                {savedForSelectedMuscle.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {copy.noSavedMovementsForMuscle}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {savedForSelectedMuscle.map((ex) => (
                      <div key={ex.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {pickText(language, ex.name, ex.nameFa)}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {ex.muscleGroups.map((m) => localizeMuscle(m, language)).join(' · ')} ·{' '}
                            <span className="font-mono tabular-nums">
                              {formatNum(ex.targetSets, language)}×{formatNum(ex.targetReps, language)}
                              {ex.loadType !== 'bodyweight' && ex.defaultWeight > 0
                                ? ` · ${formatNum(formatWeight(ex.defaultWeight, unit), language)} ${unitLabel}`
                                : ''}
                            </span>
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {confirmDeleteMovementId === ex.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteMovementId(null);
                                void onDeleteCustomExercise(ex.id);
                              }}
                              className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                            >
                              {copy.confirm}
                            </button>
                          ) : (
                            <button
                              type="button"
                              aria-label={copy.deleteRoutine}
                              onClick={() => {
                                setConfirmDeleteMovementId(ex.id);
                                window.setTimeout(
                                  () =>
                                    setConfirmDeleteMovementId((cur) =>
                                      cur === ex.id ? null : cur
                                    ),
                                  3000
                                );
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 gap-3">
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-sm leading-relaxed">
                {copy.allMusclesHint}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full pt-2 border-t border-slate-100 dark:border-slate-800">
                {BODY_MUSCLES.map((m) => {
                  const stats = muscleIntensities[m];
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleSelectMuscle(m)}
                      className="text-start py-2 px-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {localizeMuscle(m, language)}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {formatNum(stats?.sets || 0, language)} {copy.sets}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Untrained & Low-Volume Muscle Suggestions */}
      <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {copy.untrainedTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{copy.untrainedSubtitle}</p>
          </div>
          {undertrainedMuscles.length > 0 && (
            <button
              type="button"
              onClick={() => onStartTargetedWorkout(undertrainedMuscles.slice(0, 3).map((u) => u.muscle))}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold min-h-[42px] whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {copy.startTargetedWorkout}
            </button>
          )}
        </div>

        {undertrainedMuscles.length === 0 ? (
          <p className="text-sm text-emerald-700 dark:text-emerald-400 py-2">
            {copy.allMusclesBalanced}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {undertrainedMuscles.map((item) => {
              const suggestions = (MUSCLE_LIBRARY[item.muscle] || []).slice(0, 2);
              const isZero = item.sets === 0;
              return (
                <div
                  key={item.muscle}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedMuscle(item.muscle)}
                        className="text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-teal-600 dark:hover:text-teal-400"
                      >
                        {localizeMuscle(item.muscle, language)}
                      </button>
                      <span
                        className={`text-[11px] font-medium ${
                          isZero
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {isZero ? copy.untrainedTag : copy.lowVolumeTag}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500">
                      {formatNum(item.sets, language)} {copy.sets}
                    </p>
                  </div>

                  <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {copy.suggestedExercises}
                    </p>
                    <ul className="space-y-0.5 text-xs text-slate-700 dark:text-slate-300">
                      {suggestions.map((ex) => (
                        <li key={ex.name} className="truncate">
                          · {pickText(language, ex.name, ex.nameFa)}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      </>
      )}

      {subTab === 'charts' && (
      <>
      {/* Same-Workout Session Comparison */}
      <section className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {copy.sameWorkoutCompare}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{copy.compareSubtitle}</p>
          </div>
          {routineOptions.length > 0 && (
            <select
              value={activeCompareRoutineId}
              onChange={(e) => setCompareRoutineId(e.target.value)}
              aria-label={copy.selectWorkoutToCompare}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-xs font-medium text-slate-900 dark:text-slate-100 min-h-[40px]"
            >
              {routineOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.title} ({formatNum(o.count, language)})
                </option>
              ))}
            </select>
          )}
        </div>

        {!comparison || !comparison.hasPair ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 border-t border-slate-100 dark:border-slate-800">
            {copy.needTwoSessions}
          </p>
        ) : (
          <div className="space-y-4 border-t border-slate-100 dark:border-slate-800 pt-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{copy.previousLabel}</p>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {localizeSessionDate(comparison.previous.dateStr, comparison.previous.dateLabel, language)}
                </p>
                <p className="text-xs font-mono tabular-nums text-slate-500">
                  {formatNum(Math.round(toDisplayWeight(comparison.previous.totalVolume, unit)), language)} {unitLabel} ·{' '}
                  {formatNum(comparison.previous.completedSets, language)} {copy.sets}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{copy.latestLabel}</p>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {localizeSessionDate(comparison.latest.dateStr, comparison.latest.dateLabel, language)}
                </p>
                <p className="text-xs font-mono tabular-nums text-slate-500">
                  {formatNum(Math.round(toDisplayWeight(comparison.latest.totalVolume, unit)), language)} {unitLabel} ·{' '}
                  {formatNum(comparison.latest.completedSets, language)} {copy.sets}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{copy.changeLabel}</p>
                <p
                  className={`text-sm font-semibold font-mono tabular-nums inline-flex items-center gap-1 ${
                    comparison.volumeDelta > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : comparison.volumeDelta < 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {comparison.volumeDelta > 0 ? (
                    <ArrowUpRight className="w-4 h-4" />
                  ) : comparison.volumeDelta < 0 ? (
                    <ArrowDownRight className="w-4 h-4" />
                  ) : (
                    <Minus className="w-4 h-4" />
                  )}
                  {comparison.volumeDelta > 0 ? '+' : ''}
                  {formatNum(Math.round(toDisplayWeight(comparison.volumeDelta, unit)), language)} {unitLabel}
                </p>
                <p className="text-xs font-mono tabular-nums text-slate-500">
                  {comparison.setsDelta > 0 ? '+' : ''}
                  {formatNum(comparison.setsDelta, language)} {copy.sets}
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-slate-100 dark:border-slate-800/80">
              {comparison.rows.map((row) => (
                <div
                  key={row.key}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                >
                  <span className="font-medium text-slate-900 dark:text-slate-100">{row.name}</span>
                  <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                    <span className="text-slate-500">
                      {row.prev
                        ? `${formatNum(formatWeight(row.prev.bestW, unit), language)}×${formatNum(row.prev.bestR, language)}`
                        : '—'}
                    </span>
                    <span className="text-slate-400">→</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {formatNum(formatWeight(row.cur.bestW, unit), language)}×{formatNum(row.cur.bestR, language)}{' '}
                      {unitLabel}
                    </span>
                    {row.weightDelta !== null && (
                      <span
                        className={
                          row.weightDelta > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : row.weightDelta < 0
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-400'
                        }
                      >
                        ({formatSignedNum(row.weightDelta)})
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Main Split: Movement Picker + Linear Progress Chart */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Movement List */}
        <div className="lg:col-span-5 bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={copy.searchExercise}
              className="w-full ps-9 pe-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm focus:border-teal-500 focus:outline-none min-h-[42px]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            {(
              [
                ['all', copy.all],
                ['up', copy.heavier],
                ['steady', copy.steady],
                ['down', copy.lighter],
              ] as Array<[TrendFilter, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTrendFilter(id)}
                className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  trendFilter === id
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="overflow-y-auto max-h-[380px] divide-y divide-slate-100 dark:divide-slate-800/80 -mx-1 px-1">
            {filteredMovements.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">{copy.noMatchingMovements}</p>
            ) : (
              filteredMovements.map((m) => {
                const isSelected = activeMovement?.key === m.key;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setSelectedKey(m.key)}
                    className={`w-full py-3 px-2.5 rounded-xl text-start flex items-center justify-between gap-3 transition-colors ${
                      isSelected
                        ? 'bg-teal-50 dark:bg-teal-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {pickText(language, m.name, m.nameFa)}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {localizeMuscle(m.muscleGroup, language)} · {formatNum(m.logs.length, language)}×
                      </p>
                    </div>
                    <div className="text-end shrink-0 font-mono tabular-nums">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {formatNum(formatWeight(m.latestWeight, unit), language)} {unitLabel}
                        {m.loadType === 'per_side' ? copy.perSideShort : ''}
                      </p>
                      <p
                        className={`text-[11px] inline-flex items-center gap-0.5 ${
                          m.delta > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : m.delta < 0
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {m.delta > 0 ? (
                          <ArrowUpRight className="w-3 h-3" />
                        ) : m.delta < 0 ? (
                          <ArrowDownRight className="w-3 h-3" />
                        ) : (
                          <Minus className="w-3 h-3" />
                        )}
                        {formatSignedNum(m.delta)}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Linear Chart & Exercise Stats */}
        <div className="lg:col-span-7 bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col gap-5">
          {activeMovement ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {pickText(language, activeMovement.name, activeMovement.nameFa)}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {localizeMuscle(activeMovement.muscleGroup, language)} ·{' '}
                    {activeMovement.loadType === 'per_side'
                      ? copy.perSide
                      : activeMovement.loadType === 'bodyweight'
                        ? copy.bodyweight
                        : copy.total}
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl shrink-0">
                  {(
                    [
                      ['bestWeight', copy.topWeight],
                      ['estimated1RM', copy.est1RM],
                      ['totalVolume', copy.totalVolume],
                    ] as Array<[ChartMetric, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setMetric(id)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        metric === id
                          ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 4 inline stat figures */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-y border-slate-100 dark:border-slate-800/80 py-3.5">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{copy.latestBest}</p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatNum(formatWeight(activeMovement.latestWeight, unit), language)}{' '}
                    <span className="text-xs font-normal text-slate-500">{unitLabel}</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{copy.changeLabel}</p>
                  <p
                    className={`text-lg font-semibold font-mono tabular-nums ${
                      activeMovement.delta > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : activeMovement.delta < 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {formatSignedNum(activeMovement.delta)}{' '}
                    <span className="text-xs font-normal">{unitLabel}</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{copy.est1RM}</p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatNum(formatWeight(activeMovement.latest1RM, unit), language)}{' '}
                    <span className="text-xs font-normal text-slate-500">{unitLabel}</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{copy.avgRepsLeft}</p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {activeMovement.avgRir !== null ? formatNum(activeMovement.avgRir, language) : '—'}
                  </p>
                </div>
              </div>

              {/* Strictly Linear Recharts LineChart */}
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 14, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.18} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const row = payload[0].payload;
                        return (
                          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs shadow-sm max-w-[240px] space-y-1">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">{row.label}</p>
                            <p className="font-mono tabular-nums text-teal-700 dark:text-teal-400">
                              {metric === 'bestWeight'
                                ? `${formatNum(row.bestWeight, language)} ${unitLabel} × ${formatNum(row.bestReps, language)} ${copy.repsShort}`
                                : metric === 'estimated1RM'
                                  ? `${copy.est1RM}: ${formatNum(row.estimated1RM, language)} ${unitLabel}`
                                  : `${copy.volume}: ${formatNum(row.totalVolume, language)} ${unitLabel}`}
                            </p>
                            {row.avgRir >= 0 && (
                              <p className="text-slate-500 font-mono tabular-nums">
                                {copy.avgRepsLeft}: {formatNum(row.avgRir, language)}
                              </p>
                            )}
                            {row.note && (
                              <p className="text-slate-600 dark:text-slate-300 leading-snug">{row.note}</p>
                            )}
                          </div>
                        );
                      }}
                    />
                    <Line
                      type="linear"
                      dataKey={metric}
                      stroke="#0D9488"
                      strokeWidth={2.5}
                      dot={{ r: 4.5, fill: '#0D9488', strokeWidth: 0 }}
                      activeDot={{ r: 6.5, fill: '#0D9488' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              {/* Entry Notes Log for this exercise */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-slate-100 dark:border-slate-800/80">
                {[...activeMovement.logs]
                  .reverse()
                  .slice(0, 6)
                  .map((l) => {
                    const entryNote = pickText(language, l.note, l.noteFa);
                    return (
                      <div
                        key={l.id}
                        className="py-2.5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 text-xs"
                      >
                        <div className="flex items-baseline gap-2 min-w-0">
                          <span className="text-slate-500 dark:text-slate-400 shrink-0">
                            {localizeSessionDate(l.dateStr, l.dateLabel, language)}
                          </span>
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                            {formatNum(formatWeight(l.bestWeight, unit), language)} {unitLabel} ×{' '}
                            {formatNum(l.bestReps, language)}
                          </span>
                          {l.avgRir >= 0 && (
                            <span className="text-slate-400 font-mono tabular-nums shrink-0">
                              · {formatNum(l.avgRir, language)} {copy.leftShort}
                            </span>
                          )}
                        </div>
                        {entryNote && (
                          <p className="text-slate-600 dark:text-slate-400 truncate sm:max-w-[55%]">
                            {entryNote}
                          </p>
                        )}
                      </div>
                    );
                  })}
              </div>
            </>
          ) : (
            <div className="py-16 text-center text-sm text-slate-500">{copy.completeFirstHint}</div>
          )}
        </div>
      </section>

      {/* Chronological Session History */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {copy.recentHistory} ({formatNum(sortedSessions.length, language)})
        </h2>

        {sortedSessions.length === 0 ? (
          <div className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500">
            {copy.noSessionsYet}
          </div>
        ) : (
          <div className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
            {sortedSessions.map((sess) => {
              const isOpen = expandedSessionId === sess.id;
              const sessTitle = pickText(language, sess.routineTitle, sess.routineTitleFa);
              const sessNote = pickText(language, sess.notes, sess.notesFa);
              return (
                <div key={sess.id} className="p-4 sm:p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedSessionId(isOpen ? null : sess.id)}
                      className="text-start flex-1 min-w-0 space-y-0.5"
                    >
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {sessTitle}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {localizeSessionDate(sess.dateStr, sess.dateLabel, language)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {formatNum(sess.completedSets, language)} {copy.sets} ·{' '}
                        {formatNum(Math.round(toDisplayWeight(sess.totalVolume, unit)), language)} {unitLabel} ·{' '}
                        <span className="font-sans">{copy[sess.feeling]}</span>
                      </p>
                      {sessNote && !isOpen && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                          {sessNote}
                        </p>
                      )}
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditSession(sess)}
                        className="px-2.5 py-2 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 min-h-[36px]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        {copy.editRoutine}
                      </button>
                      {confirmDeleteId === sess.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            void onDeleteSession(sess.id);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold min-h-[36px] whitespace-nowrap"
                        >
                          {copy.confirm}
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={copy.deleteRoutine}
                          onClick={() => {
                            setConfirmDeleteId(sess.id);
                            window.setTimeout(
                              () => setConfirmDeleteId((cur) => (cur === sess.id ? null : cur)),
                              3000
                            );
                          }}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-600 min-h-[36px]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={copy.recentHistory}
                        onClick={() => setExpandedSessionId(isOpen ? null : sess.id)}
                        className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 min-h-[36px]"
                      >
                        {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                      {sessNote && (
                        <p className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 rounded-xl p-3 leading-relaxed">
                          {sessNote}
                        </p>
                      )}
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {sess.exercises.map((ex) => {
                          const exNote = pickText(language, ex.notes, ex.notesFa);
                          const completedSets = ex.sets.filter((s) => s.completed);
                          return (
                            <div key={ex.id} className="py-2.5 space-y-1">
                              <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                  {pickText(language, ex.name, ex.nameFa)}
                                  <span className="font-normal text-slate-500">
                                    {' '}
                                    · {localizeMuscle(ex.muscleGroup, language)}
                                  </span>
                                </span>
                                <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                                  {completedSets
                                    .map((s) => {
                                      const w = formatNum(formatWeight(s.weight, unit), language);
                                      const r = formatNum(s.reps, language);
                                      const rir =
                                        s.rir === -1
                                          ? ` (${copy.outcomeMissed})`
                                          : s.rir !== null
                                            ? ` (${formatNum(s.rir, language)} ${copy.leftShort})`
                                            : '';
                                      return `${w}×${r}${rir}`;
                                    })
                                    .join('  ·  ')}
                                </span>
                              </div>
                              {exNote && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">{exNote}</p>
                              )}
                              {completedSets
                                .filter((s) => s.note && s.note.trim())
                                .map((s, idx) => (
                                  <p key={s.id} className="text-[11px] text-teal-700 dark:text-teal-400">
                                    {copy.setLabel} {formatNum(idx + 1, language)}: {s.note}
                                  </p>
                                ))}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
      </>
      )}
      {showAddMovementModal && (
        <AddMovementModal
          initialMuscle={selectedMuscle || 'Legs'}
          routines={routines}
          userId={userId}
          unit={unit}
          language={language}
          onClose={() => setShowAddMovementModal(false)}
          onSave={onSaveCustomExercise}
        />
      )}
    </div>
  );
}
