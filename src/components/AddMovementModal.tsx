import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { localizeMuscle, localizeUnit, t } from '../lib/i18n';
import {
  fromDisplayWeight,
  localizeRoutineTitle,
  makeSafeId,
  MUSCLE_GROUPS,
  slugifyExerciseKey,
  type AppLanguage,
  type CustomExercise,
  type LoadType,
  type Routine,
  type SetGroupType,
  type WeightUnit,
} from '../types/workout';

interface AddMovementModalProps {
  initialMuscle?: string;
  routines: Routine[];
  userId: string;
  unit: WeightUnit;
  language: AppLanguage;
  onClose: () => void;
  onSave: (exercise: CustomExercise, targetRoutineId?: string) => Promise<void>;
}

const SELECTABLE_MUSCLES = MUSCLE_GROUPS.filter((m) => m !== 'Other');

export function AddMovementModal({
  initialMuscle,
  routines,
  userId,
  unit,
  language,
  onClose,
  onSave,
}: AddMovementModalProps) {
  const copy = t(language);
  const unitLabel = localizeUnit(unit, language);
  const [name, setName] = useState('');
  const [selectedMuscles, setSelectedMuscles] = useState<string[]>(
    initialMuscle && initialMuscle !== 'Other' ? [initialMuscle] : ['Legs']
  );
  const [loadType, setLoadType] = useState<LoadType>('per_side');
  const [groupType, setGroupType] = useState<SetGroupType>('straight');
  const [targetSets, setTargetSets] = useState(3);
  const [targetReps, setTargetReps] = useState('10–12');
  const [weightDisplay, setWeightDisplay] = useState('10');
  const [notes, setNotes] = useState('');
  const [targetRoutineId, setTargetRoutineId] = useState<string>('library_only');
  const [saving, setSaving] = useState(false);

  const toggleMuscle = (m: string) => {
    setSelectedMuscles((prev) => {
      if (prev.includes(m)) {
        if (prev.length === 1) return prev; // Keep at least one primary muscle
        return prev.filter((item) => item !== m);
      }
      return [...prev, m];
    });
  };

  const handleSubmit = async () => {
    const trimmed = name.trim();
    if (!trimmed || selectedMuscles.length === 0) return;
    setSaving(true);
    try {
      const now = Date.now();
      const weightKg =
        loadType === 'bodyweight'
          ? 0
          : fromDisplayWeight(Math.max(0, Number(weightDisplay) || 0), unit);
      const ex: CustomExercise = {
        id: makeSafeId('cex'),
        userId,
        key: slugifyExerciseKey(trimmed),
        name: trimmed,
        nameFa: trimmed,
        muscleGroups: selectedMuscles,
        loadType,
        groupType,
        targetSets: Math.min(20, Math.max(1, Math.round(targetSets) || 3)),
        targetReps: targetReps.trim() || '10',
        defaultWeight: Math.max(0, weightKg),
        notes: notes.trim(),
        notesFa: notes.trim(),
        createdAtMs: now,
        updatedAtMs: now,
      };
      await onSave(ex, targetRoutineId === 'library_only' ? undefined : targetRoutineId);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const sortedRoutines = [...routines].sort((a, b) => a.dayNumber - b.dayNumber);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg bg-white dark:bg-[#121826] rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {copy.saveToLibraryTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.cancel}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-4 flex-1">
          {/* Movement Name */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              {copy.movementNameLabel}
            </label>
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={copy.movementNamePlaceholder}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm focus:border-teal-500 focus:outline-none min-h-[44px]"
            />
          </div>

          {/* Multi-Muscle Selector */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {copy.selectMusclesLabel}
            </label>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {copy.multiMuscleHint}
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {SELECTABLE_MUSCLES.map((m) => {
                const active = selectedMuscles.includes(m);
                const isPrimary = selectedMuscles[0] === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleMuscle(m)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-colors min-h-[38px] ${
                      active
                        ? isPrimary
                          ? 'bg-teal-600 border-teal-600 text-white'
                          : 'bg-teal-50 dark:bg-teal-950/50 border-teal-500 text-teal-800 dark:text-teal-200'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5" />}
                    {localizeMuscle(m, language)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sets, Reps, Default Weight */}
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {copy.targetSetsLabel}
              </label>
              <input
                type="number"
                min="1"
                max="20"
                value={targetSets}
                onChange={(e) => setTargetSets(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-mono tabular-nums min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {copy.reps}
              </label>
              <input
                type="text"
                value={targetReps}
                onChange={(e) => setTargetReps(e.target.value)}
                placeholder="10–12"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-mono tabular-nums min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {copy.defaultWeightLabel} ({unitLabel})
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                disabled={loadType === 'bodyweight'}
                value={loadType === 'bodyweight' ? '0' : weightDisplay}
                onChange={(e) => setWeightDisplay(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm font-mono tabular-nums disabled:opacity-40 min-h-[42px]"
              />
            </div>
          </div>

          {/* Load Type & Set Style */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {copy.loadTypesTitle}
              </label>
              <select
                value={loadType}
                onChange={(e) => setLoadType(e.target.value as LoadType)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-xs min-h-[42px]"
              >
                <option value="total">{copy.total}</option>
                <option value="per_side">{copy.perSide}</option>
                <option value="bodyweight">{copy.bodyweight}</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {copy.groupTypeTitle}
              </label>
              <select
                value={groupType}
                onChange={(e) => setGroupType(e.target.value as SetGroupType)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-xs min-h-[42px]"
              >
                <option value="straight">{copy.straight}</option>
                <option value="superset">{copy.superset}</option>
                <option value="drop">{copy.dropSet}</option>
                <option value="triset">{copy.triset}</option>
              </select>
            </div>
          </div>

          {/* Also Add Directly to Plan Day */}
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              {copy.addToRoutineDayLabel}
            </label>
            <select
              value={targetRoutineId}
              onChange={(e) => setTargetRoutineId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-xs min-h-[42px]"
            >
              <option value="library_only">{copy.libraryOnly}</option>
              <option value="__new_day__">{copy.createNewDayInPlan}</option>
              {sortedRoutines.map((r) => (
                <option key={r.id} value={r.id}>
                  {localizeRoutineTitle(r, language)}
                </option>
              ))}
            </select>
          </div>

          {/* Notes */}
          <div>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={copy.exerciseNotePlaceholder}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs focus:border-teal-500 focus:outline-none min-h-[42px]"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[44px]"
          >
            {copy.cancel}
          </button>
          <button
            type="button"
            disabled={saving || !name.trim()}
            onClick={() => void handleSubmit()}
            className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold min-h-[44px]"
          >
            {saving ? copy.saving : copy.save}
          </button>
        </div>
      </div>
    </div>
  );
}
