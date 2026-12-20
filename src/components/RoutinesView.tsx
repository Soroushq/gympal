import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Download,
  Edit3,
  FolderOpen,
  Library,
  Link2,
  Play,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { formatNum, localizeMuscle, localizeUnit, t } from '../lib/i18n';
import { MUSCLE_LIBRARY } from '../lib/muscleSuggestions';
import { parseRawWorkoutNote } from '../lib/noteParser';
import {
  buildPlanBundle,
  downloadPlanJson,
  encodePlanToShareLink,
  parseAndSanitizePlanImport,
  type ImportedPlanResult,
} from '../lib/planShare';
import {
  formatWeight,
  localizePlanName,
  localizeRoutineTitle,
  makeSafeId,
  MUSCLE_GROUPS,
  pickText,
  slugifyExerciseKey,
  type AppLanguage,
  type CustomExercise,
  type LoadType,
  type Routine,
  type RoutineExercise,
  type SetGroupType,
  type WeightUnit,
} from '../types/workout';

interface RoutinesViewProps {
  routines: Routine[];
  customExercises: CustomExercise[];
  userId: string;
  unit: WeightUnit;
  language: AppLanguage;
  onStartRoutine: (routine: Routine) => void;
  onSaveRoutine: (routine: Routine, isNew: boolean) => Promise<void>;
  onDeleteRoutine: (routineId: string) => Promise<void>;
  onImportPlanBundle: (bundle: ImportedPlanResult) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function RoutinesView({
  routines,
  customExercises,
  userId,
  unit,
  language,
  onStartRoutine,
  onSaveRoutine,
  onDeleteRoutine,
  onImportPlanBundle,
  onNotify,
}: RoutinesViewProps) {
  const copy = t(language);
  const unitLabel = localizeUnit(unit, language);
  const [selectedPlan, setSelectedPlan] = useState<string>('all');
  const [editing, setEditing] = useState<{ routine: Routine; isNew: boolean } | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [showPlanImport, setShowPlanImport] = useState(false);
  const [planImportText, setPlanImportText] = useState('');
  const [planImportError, setPlanImportError] = useState('');
  const [showLibraryPicker, setShowLibraryPicker] = useState(false);
  const [libraryMuscleFilter, setLibraryMuscleFilter] = useState<string>('all');
  const [rawText, setRawText] = useState('');
  const [parsedPreview, setParsedPreview] = useState<Routine | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const sorted = useMemo(
    () => [...routines].sort((a, b) => a.dayNumber - b.dayNumber),
    [routines]
  );

  // Group routines by workout plan/category
  const plans = useMemo(() => {
    const map = new Map<string, { key: string; label: string; routines: Routine[] }>();
    for (const r of sorted) {
      const key = (r.planName || 'My Plan').trim();
      const existing = map.get(key);
      if (existing) existing.routines.push(r);
      else map.set(key, { key, label: localizePlanName(r, language), routines: [r] });
    }
    return Array.from(map.values());
  }, [sorted, language]);

  const visibleRoutines = useMemo(() => {
    if (selectedPlan === 'all') return sorted;
    return sorted.filter((r) => (r.planName || 'My Plan').trim() === selectedPlan);
  }, [sorted, selectedPlan]);

  const openNewRoutine = (planKey?: string) => {
    const planDays = planKey
      ? sorted.filter((r) => (r.planName || 'My Plan') === planKey)
      : sorted;
    const nextDay = planDays.length > 0 ? Math.max(...planDays.map((r) => r.dayNumber)) + 1 : 1;
    const refPlan = planKey ? routines.find((r) => r.planName === planKey) : routines[0];
    const now = Date.now();
    setEditing({
      isNew: true,
      routine: {
        id: makeSafeId('routine'),
        userId,
        dayNumber: nextDay,
        planName: refPlan?.planName || 'My 6-Day Split',
        planNameFa: refPlan?.planNameFa || 'برنامه ۶ روزه من',
        title: language === 'fa' ? `روز ${nextDay}` : `Day ${nextDay}`,
        titleFa: language === 'fa' ? `روز ${nextDay}` : '',
        focus: '',
        focusFa: '',
        originalDateLabel: '',
        notes: '',
        notesFa: '',
        exerciseCount: 0,
        exercises: [],
        createdAtMs: now,
        updatedAtMs: now,
      },
    });
  };

  const handleSaveEditor = async () => {
    if (!editing || !editing.routine.title.trim()) return;
    setSaving(true);
    try {
      const cleaned: Routine = {
        ...editing.routine,
        titleFa: editing.routine.titleFa || editing.routine.title,
        planNameFa: editing.routine.planNameFa || editing.routine.planName,
        exerciseCount: editing.routine.exercises.length,
        exercises: editing.routine.exercises.map((ex) => ({
          ...ex,
          key: ex.key || slugifyExerciseKey(ex.name),
          nameFa: ex.nameFa || ex.name,
        })),
        updatedAtMs: Date.now(),
      };
      await onSaveRoutine(cleaned, editing.isNew);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const updateExercise = (idx: number, patch: Partial<RoutineExercise>) => {
    if (!editing) return;
    const next = editing.routine.exercises.map((ex, i) =>
      i === idx ? { ...ex, ...patch } : ex
    );
    setEditing({ ...editing, routine: { ...editing.routine, exercises: next } });
  };

  const moveExercise = (idx: number, dir: -1 | 1) => {
    if (!editing) return;
    const target = idx + dir;
    if (target < 0 || target >= editing.routine.exercises.length) return;
    const next = [...editing.routine.exercises];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setEditing({ ...editing, routine: { ...editing.routine, exercises: next } });
  };

  const addExercise = () => {
    if (!editing) return;
    const ex: RoutineExercise = {
      id: makeSafeId('ex'),
      key: '',
      name: '',
      nameFa: '',
      muscleGroup: 'Legs',
      loadType: 'per_side',
      groupType: 'straight',
      targetSets: 4,
      targetReps: '10–12',
      defaultWeights: [10, 10, 10, 10],
      notes: '',
      notesFa: '',
    };
    setEditing({
      ...editing,
      routine: { ...editing.routine, exercises: [...editing.routine.exercises, ex] },
    });
  };

  const removeExercise = (idx: number) => {
    if (!editing) return;
    setEditing({
      ...editing,
      routine: {
        ...editing.routine,
        exercises: editing.routine.exercises.filter((_, i) => i !== idx),
      },
    });
  };

  const handleParsePreview = () => {
    if (!rawText.trim()) return;
    const nextDay = sorted.length > 0 ? Math.max(...sorted.map((r) => r.dayNumber)) + 1 : 1;
    setParsedPreview(parseRawWorkoutNote(rawText, nextDay, userId));
  };

  const handleConfirmImport = async () => {
    if (!parsedPreview) return;
    setSaving(true);
    try {
      await onSaveRoutine(parsedPreview, true);
      setRawText('');
      setParsedPreview(null);
      setShowImport(false);
    } finally {
      setSaving(false);
    }
  };

  const activePlanObj = plans.find((p) => p.key === selectedPlan) || null;

  const handleExportSelectedPlan = () => {
    if (!activePlanObj || activePlanObj.routines.length === 0) return;
    const first = activePlanObj.routines[0];
    const bundle = buildPlanBundle(
      first.planName || activePlanObj.key,
      first.planNameFa || activePlanObj.label,
      activePlanObj.routines,
      customExercises
    );
    downloadPlanJson(bundle);
    onNotify(copy.toastBackupDownloaded);
  };

  const handleCopyShareLink = async () => {
    if (!activePlanObj || activePlanObj.routines.length === 0) return;
    const first = activePlanObj.routines[0];
    const bundle = buildPlanBundle(
      first.planName || activePlanObj.key,
      first.planNameFa || activePlanObj.label,
      activePlanObj.routines,
      customExercises
    );
    const link = encodePlanToShareLink(bundle);
    try {
      await navigator.clipboard.writeText(link);
      onNotify(copy.shareLinkCopied);
    } catch {
      setPlanImportText(link);
      setShowPlanImport(true);
      onNotify(copy.shareLinkCopyFailed);
    }
  };

  const handlePlanFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      setPlanImportText(content);
      setPlanImportError('');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSubmitPlanImport = async () => {
    setPlanImportError('');
    const parsed = parseAndSanitizePlanImport(planImportText, userId);
    if (!parsed) {
      setPlanImportError(copy.invalidPlanError);
      return;
    }
    setSaving(true);
    try {
      await onImportPlanBundle(parsed);
      setPlanImportText('');
      setShowPlanImport(false);
    } finally {
      setSaving(false);
    }
  };

  const toggleExerciseMuscle = (idx: number, muscle: string) => {
    if (!editing) return;
    const ex = editing.routine.exercises[idx];
    const curGroups =
      ex.muscleGroups && ex.muscleGroups.length > 0 ? ex.muscleGroups : [ex.muscleGroup || 'Other'];
    let nextGroups: string[];
    if (curGroups.includes(muscle)) {
      if (curGroups.length === 1) return;
      nextGroups = curGroups.filter((m) => m !== muscle);
    } else {
      nextGroups = [...curGroups, muscle];
    }
    updateExercise(idx, { muscleGroup: nextGroups[0], muscleGroups: nextGroups });
  };

  const addFromLibrary = (item: {
    key: string;
    name: string;
    nameFa: string;
    muscleGroups: string[];
    loadType: LoadType;
    groupType: SetGroupType;
    targetSets: number;
    targetReps: string;
    defaultWeight: number;
    notes?: string;
  }) => {
    if (!editing) return;
    const ex: RoutineExercise = {
      id: makeSafeId('ex'),
      key: item.key || slugifyExerciseKey(item.name),
      name: item.name,
      nameFa: item.nameFa || item.name,
      muscleGroup: item.muscleGroups[0] || 'Other',
      muscleGroups: item.muscleGroups,
      loadType: item.loadType,
      groupType: item.groupType,
      targetSets: item.targetSets,
      targetReps: item.targetReps,
      defaultWeights: Array.from({ length: item.targetSets }, () => item.defaultWeight),
      notes: item.notes || '',
      notesFa: item.notes || '',
    };
    setEditing({
      ...editing,
      routine: { ...editing.routine, exercises: [...editing.routine.exercises, ex] },
    });
  };

  const combinedLibrary = useMemo(() => {
    const customItems = customExercises.map((ex) => ({
      id: ex.id,
      source: 'custom' as const,
      key: ex.key,
      name: ex.name,
      nameFa: ex.nameFa || ex.name,
      muscleGroups: ex.muscleGroups,
      loadType: ex.loadType,
      groupType: ex.groupType,
      targetSets: ex.targetSets,
      targetReps: ex.targetReps,
      defaultWeight: ex.defaultWeight,
      notes: ex.notes,
    }));
    const builtInItems = Object.entries(MUSCLE_LIBRARY).flatMap(([muscle, list]) =>
      list.map((m) => ({
        id: `builtin_${muscle}_${slugifyExerciseKey(m.name)}`,
        source: 'builtin' as const,
        key: slugifyExerciseKey(m.name),
        name: m.name,
        nameFa: m.nameFa,
        muscleGroups: [m.muscleGroup],
        loadType: m.loadType,
        groupType: 'straight' as SetGroupType,
        targetSets: m.sets,
        targetReps: m.reps,
        defaultWeight: m.defaultWeight,
        notes: '',
      }))
    );
    const all = [...customItems, ...builtInItems];
    if (libraryMuscleFilter === 'all') return all;
    return all.filter((item) => item.muscleGroups.includes(libraryMuscleFilter));
  }, [customExercises, libraryMuscleFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {copy.routinesTitle}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{copy.routinesSubtitle}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setPlanImportError('');
              setShowPlanImport(true);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px] whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            {copy.importPlan}
          </button>
          <button
            type="button"
            onClick={() => setShowImport(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px] whitespace-nowrap"
          >
            <ClipboardPaste className="w-4 h-4" />
            {copy.importNotes}
          </button>
          <button
            type="button"
            onClick={() => openNewRoutine(selectedPlan === 'all' ? undefined : selectedPlan)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold min-h-[44px] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {copy.newRoutine}
          </button>
        </div>
      </div>

      {/* Workout Plans / Categories Bar */}
      {plans.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedPlan('all')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors min-h-[40px] ${
                selectedPlan === 'all'
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
              }`}
            >
              {copy.allPlans} ({formatNum(sorted.length, language)})
            </button>
            {plans.map((p) => {
              const totalEx = p.routines.reduce((sum, r) => sum + r.exercises.length, 0);
              const active = selectedPlan === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setSelectedPlan(p.key)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors min-h-[40px] ${
                    active
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800'
                  }`}
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>{p.label}</span>
                  <span className="opacity-75 tabular-nums">
                    · {formatNum(p.routines.length, language)} / {formatNum(totalEx, language)}{' '}
                    {copy.exercises}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Selected Plan Trainer Export / Share Bar */}
          {activePlanObj && (
            <div className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {activePlanObj.label}
                </span>{' '}
                · {copy.exportPlanHint}
              </p>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => void handleCopyShareLink()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold min-h-[38px] whitespace-nowrap"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  {copy.copyShareLink}
                </button>
                <button
                  type="button"
                  onClick={handleExportSelectedPlan}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium min-h-[38px] whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  {copy.exportPlan}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {visibleRoutines.length === 0 ? (
        <div className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-400">{copy.noMatchingDays}</p>
          <button
            type="button"
            onClick={() => openNewRoutine()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-medium min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            {copy.newRoutine}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {visibleRoutines.map((r) => (
            <article
              key={r.id}
              className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-teal-700 dark:text-teal-400 tabular-nums">
                      {copy.dayLabel} {formatNum(r.dayNumber, language)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{localizePlanName(r, language)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {formatNum(r.exercises.length, language)} {copy.exercises}
                    </span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {localizeRoutineTitle(r, language)}
                  </h2>
                  {pickText(language, r.focus, r.focusFa) && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {pickText(language, r.focus, r.focusFa)}
                    </p>
                  )}
                </div>

                <ul className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-slate-100 dark:border-slate-800/80 pt-1">
                  {r.exercises.map((ex, i) => (
                    <li key={ex.id} className="py-2 flex items-baseline justify-between gap-2 text-xs">
                      <div className="min-w-0 truncate">
                        <span className="font-mono text-slate-400 tabular-nums me-1.5">
                          {formatNum(i + 1, language)}.
                        </span>
                        <span className="text-slate-800 dark:text-slate-200 font-medium">
                          {pickText(language, ex.name, ex.nameFa)}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                        {formatNum(ex.targetSets, language)}×{formatNum(ex.targetReps, language)}
                        {ex.loadType !== 'bodyweight' && ex.defaultWeights.length > 0
                          ? ` · ${formatNum(formatWeight(Math.max(...ex.defaultWeights), unit), language)} ${unitLabel}`
                          : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                <button
                  type="button"
                  onClick={() => onStartRoutine(r)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold min-h-[42px] whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {copy.startWorkout}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing({ routine: structuredClone(r), isNew: false })}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium min-h-[42px] inline-flex items-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  {copy.editRoutine}
                </button>
                {confirmDeleteId === r.id ? (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteId(null);
                      void onDeleteRoutine(r.id);
                    }}
                    className="px-3 h-[42px] rounded-xl bg-rose-600 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    {copy.confirm}
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label={copy.deleteRoutine}
                    onClick={() => {
                      setConfirmDeleteId(r.id);
                      window.setTimeout(
                        () => setConfirmDeleteId((cur) => (cur === r.id ? null : cur)),
                        3000
                      );
                    }}
                    className="w-[42px] h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 hover:border-rose-300 dark:hover:border-rose-800 inline-flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Routine Editor Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-2xl bg-white dark:bg-[#121826] rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editing.isNew
                  ? copy.newRoutine
                  : `${copy.editRoutine}: ${localizeRoutineTitle(editing.routine, language)}`}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-5 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    {copy.planNameLabel}
                  </label>
                  <input
                    type="text"
                    value={
                      language === 'fa' ? editing.routine.planNameFa : editing.routine.planName
                    }
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        routine: {
                          ...editing.routine,
                          ...(language === 'fa'
                            ? { planNameFa: e.target.value, planName: editing.routine.planName || e.target.value }
                            : { planName: e.target.value, planNameFa: editing.routine.planNameFa || e.target.value }),
                        },
                      })
                    }
                    placeholder={copy.planPlaceholder}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    {copy.dayLabel}
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={editing.routine.dayNumber}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        routine: {
                          ...editing.routine,
                          dayNumber: Math.max(1, Number(e.target.value) || 1),
                        },
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm tabular-nums min-h-[42px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    {copy.titleLabel}
                  </label>
                  <input
                    type="text"
                    value={language === 'fa' ? editing.routine.titleFa : editing.routine.title}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        routine: {
                          ...editing.routine,
                          ...(language === 'fa'
                            ? { titleFa: e.target.value, title: editing.routine.title || e.target.value }
                            : { title: e.target.value, titleFa: editing.routine.titleFa || e.target.value }),
                        },
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    {copy.focusLabel}
                  </label>
                  <input
                    type="text"
                    value={
                      language === 'fa'
                        ? editing.routine.focusFa || editing.routine.focus
                        : editing.routine.focus
                    }
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        routine: {
                          ...editing.routine,
                          ...(language === 'fa'
                            ? { focusFa: e.target.value }
                            : { focus: e.target.value }),
                        },
                      })
                    }
                    placeholder={copy.focusPlaceholder}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm min-h-[42px]"
                  />
                </div>
              </div>

              <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {copy.exercises} ({formatNum(editing.routine.exercises.length, language)})
                  </p>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setShowLibraryPicker((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                    >
                      <Library className="w-3.5 h-3.5" />
                      {copy.pickFromSavedLibrary}
                    </button>
                    <button
                      type="button"
                      onClick={addExercise}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-teal-600"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {copy.addExercise}
                    </button>
                  </div>
                </div>

                {showLibraryPicker && (
                  <div className="bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {copy.libraryPickerTitle}
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowLibraryPicker(false)}
                        className="text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => setLibraryMuscleFilter('all')}
                        className={`px-2 py-1 rounded-lg text-[11px] font-medium ${
                          libraryMuscleFilter === 'all'
                            ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {copy.all}
                      </button>
                      {MUSCLE_GROUPS.filter((m) => m !== 'Other').map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setLibraryMuscleFilter(m)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-medium ${
                            libraryMuscleFilter === m
                              ? 'bg-teal-600 text-white'
                              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {localizeMuscle(m, language)}
                        </button>
                      ))}
                    </div>
                    <div className="max-h-48 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800">
                      {combinedLibrary.length === 0 ? (
                        <p className="py-3 text-center text-xs text-slate-500">
                          {copy.noLibraryMatch}
                        </p>
                      ) : (
                        combinedLibrary.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => addFromLibrary(item)}
                            className="w-full py-2 px-2 text-start flex items-center justify-between gap-2 hover:bg-white dark:hover:bg-slate-800/70 rounded-lg text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                                {pickText(language, item.name, item.nameFa)}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate">
                                {item.muscleGroups.map((m) => localizeMuscle(m, language)).join(' · ')}{' '}
                                · {item.source === 'custom' ? copy.libraryCustom : copy.libraryBuiltIn}
                              </p>
                            </div>
                            <span className="shrink-0 inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 font-semibold">
                              <Plus className="w-3.5 h-3.5" />
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  {editing.routine.exercises.map((ex, idx) => (
                    <div
                      key={ex.id}
                      className="bg-slate-50 dark:bg-slate-900/60 rounded-xl p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs text-slate-400 tabular-nums">
                          {formatNum(idx + 1, language)}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveExercise(idx, -1)}
                            disabled={idx === 0}
                            className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                          >
                            <ChevronUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveExercise(idx, 1)}
                            disabled={idx === editing.routine.exercises.length - 1}
                            className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                          >
                            <ChevronDown className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeExercise(idx)}
                            className="p-1.5 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <input
                        type="text"
                        value={language === 'fa' ? ex.nameFa || ex.name : ex.name}
                        onChange={(e) =>
                          updateExercise(
                            idx,
                            language === 'fa'
                              ? { nameFa: e.target.value, name: ex.name || e.target.value }
                              : { name: e.target.value, nameFa: ex.nameFa || e.target.value }
                          )
                        }
                        placeholder={copy.exerciseNameEn}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-xs min-h-[38px]"
                      />

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <select
                          value={ex.muscleGroup}
                          onChange={(e) => updateExercise(idx, { muscleGroup: e.target.value })}
                          className="px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-xs min-h-[36px]"
                        >
                          {MUSCLE_GROUPS.map((m) => (
                            <option key={m} value={m}>
                              {localizeMuscle(m, language)}
                            </option>
                          ))}
                        </select>
                        <select
                          value={ex.loadType}
                          onChange={(e) =>
                            updateExercise(idx, { loadType: e.target.value as LoadType })
                          }
                          className="px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-xs min-h-[36px]"
                        >
                          <option value="total">{copy.total}</option>
                          <option value="per_side">{copy.perSide}</option>
                          <option value="bodyweight">{copy.bodyweight}</option>
                        </select>
                        <select
                          value={ex.groupType}
                          onChange={(e) =>
                            updateExercise(idx, { groupType: e.target.value as SetGroupType })
                          }
                          className="px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-xs min-h-[36px]"
                        >
                          <option value="straight">{copy.straight}</option>
                          <option value="superset">{copy.superset}</option>
                          <option value="drop">{copy.dropSet}</option>
                          <option value="triset">{copy.triset}</option>
                        </select>
                        <input
                          type="number"
                          min="1"
                          max="15"
                          value={ex.targetSets}
                          onChange={(e) =>
                            updateExercise(idx, {
                              targetSets: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          placeholder={copy.targetSetsLabel}
                          className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-xs font-mono tabular-nums min-h-[36px]"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={ex.targetReps}
                          onChange={(e) => updateExercise(idx, { targetReps: e.target.value })}
                          placeholder={copy.targetRepsPlaceholder}
                          className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-xs font-mono min-h-[36px]"
                        />
                        <input
                          type="text"
                          defaultValue={ex.defaultWeights.join(', ')}
                          onBlur={(e) => {
                            const nums = e.target.value
                              .split(/[,\s-]+/)
                              .map((p) => Number(p.trim()))
                              .filter((n) => Number.isFinite(n) && n >= 0);
                            updateExercise(idx, { defaultWeights: nums.length > 0 ? nums : [0] });
                          }}
                          placeholder={copy.weightsPlaceholder}
                          className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-xs font-mono min-h-[36px]"
                        />
                      </div>

                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {MUSCLE_GROUPS.filter((m) => m !== 'Other').map((m) => {
                          const groups =
                            ex.muscleGroups && ex.muscleGroups.length > 0
                              ? ex.muscleGroups
                              : [ex.muscleGroup || 'Other'];
                          const active = groups.includes(m);
                          return (
                            <button
                              key={m}
                              type="button"
                              onClick={() => toggleExerciseMuscle(idx, m)}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-medium border transition-colors ${
                                active
                                  ? 'bg-teal-600 border-teal-600 text-white'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-teal-400'
                              }`}
                            >
                              {localizeMuscle(m, language)}
                            </button>
                          );
                        })}
                      </div>

                      <input
                        type="text"
                        value={language === 'fa' ? ex.notesFa || ex.notes : ex.notes}
                        onChange={(e) =>
                          updateExercise(
                            idx,
                            language === 'fa'
                              ? { notesFa: e.target.value }
                              : { notes: e.target.value }
                          )
                        }
                        placeholder={copy.exerciseNotePlaceholder}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-xs min-h-[36px]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[44px]"
              >
                {copy.cancel}
              </button>
              <button
                type="button"
                disabled={saving || !editing.routine.title.trim()}
                onClick={handleSaveEditor}
                className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold min-h-[44px]"
              >
                {saving ? copy.saving : copy.save}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Raw Note Importer */}
      {showImport && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-xl bg-white dark:bg-[#121826] rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {copy.parseTitle}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowImport(false);
                  setParsedPreview(null);
                }}
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4">
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {copy.parseHint}
              </p>

              <textarea
                rows={7}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={copy.parsePlaceholder}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-sm focus:border-teal-500 focus:outline-none leading-relaxed"
              />

              <button
                type="button"
                onClick={handleParsePreview}
                disabled={!rawText.trim()}
                className="w-full py-2.5 rounded-xl border border-teal-600 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 disabled:opacity-40 text-sm font-medium min-h-[44px]"
              >
                {copy.previewParsed}
              </button>

              {parsedPreview && (
                <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {localizeRoutineTitle(parsedPreview, language)} (
                    {formatNum(parsedPreview.exercises.length, language)} {copy.exercises})
                  </p>
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {parsedPreview.exercises.map((ex, i) => (
                      <li key={ex.id} className="py-2 text-xs flex justify-between gap-2">
                        <span className="text-slate-800 dark:text-slate-200">
                          {formatNum(i + 1, language)}. {pickText(language, ex.name, ex.nameFa)}
                        </span>
                        <span className="text-slate-500 tabular-nums shrink-0">
                          {formatNum(ex.targetSets, language)} {copy.sets} ·{' '}
                          {ex.defaultWeights.map((w) => formatNum(w, language)).join('/')} {unitLabel}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    disabled={saving || parsedPreview.exercises.length === 0}
                    onClick={handleConfirmImport}
                    className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white text-sm font-semibold min-h-[46px] mt-2"
                  >
                    {saving ? copy.saving : copy.saveRoutineDay}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Designated Plan Import Modal (File Upload or Share Link / JSON) */}
      {showPlanImport && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-white dark:bg-[#121826] rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {copy.importPlanTitle}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowPlanImport(false);
                  setPlanImportError('');
                }}
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4">
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {copy.importPlanHint}
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handlePlanFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-500 inline-flex items-center justify-center gap-2 min-h-[44px]"
              >
                <Upload className="w-4 h-4" />
                {copy.uploadJsonFile}
              </button>

              <textarea
                rows={5}
                value={planImportText}
                onChange={(e) => {
                  setPlanImportText(e.target.value);
                  setPlanImportError('');
                }}
                placeholder={copy.importPlanPlaceholder}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-xs font-mono focus:border-teal-500 focus:outline-none leading-relaxed"
              />

              {planImportError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {planImportError}
                </p>
              )}

              <button
                type="button"
                disabled={saving || !planImportText.trim()}
                onClick={() => void handleSubmitPlanImport()}
                className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white text-sm font-semibold min-h-[46px]"
              >
                {saving ? copy.saving : copy.importPlanBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
