export type WeightUnit = 'kg' | 'lb';
export type AppLanguage = 'en' | 'fa';
export type LoadType = 'total' | 'per_side' | 'bodyweight';
export type SetGroupType = 'straight' | 'superset' | 'drop' | 'triset';
export type SetTag = 'normal' | 'heavy' | 'light' | 'drop' | 'warmup';
export type WorkoutFeeling = 'easy' | 'moderate' | 'hard' | 'max';
export type NoteCategory = 'form' | 'weight_goal' | 'recovery' | 'raw_import' | 'general';
export type NavTab = 'today' | 'routines' | 'progress' | 'guide' | 'notes';
export type FitnessGoal = 'lose' | 'maintain' | 'gain';
export type BiologicalSex = 'male' | 'female';

export interface BodyProfile {
  userId: string;
  heightCm: number;
  weightKg: number;
  age: number;
  sex: BiologicalSex;
  goal: FitnessGoal;
  targetWeightKg: number;
  weeklyDays: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export const SCHEMA_LIMITS = {
  DISPLAY_NAME_MAX: 80,
  PLAN_NAME_MAX: 100,
  TITLE_MAX: 120,
  NOTE_TITLE_MAX: 140,
  FOCUS_MAX: 140,
  DATE_LABEL_MAX: 60,
  MUSCLE_GROUP_MAX: 60,
  ROUTINE_NOTES_MAX: 2000,
  SESSION_NOTES_MAX: 3000,
  EXERCISE_LOG_NOTE_MAX: 1000,
  SET_NOTE_MAX: 240,
  NOTE_BODY_MAX: 5000,
  MAX_EXERCISES: 25,
  MAX_SETS_PER_EXERCISE: 20,
  MAX_REST_SEC: 600,
} as const;

export const MUSCLE_GROUPS = [
  'Legs',
  'Back',
  'Chest',
  'Shoulders',
  'Arms',
  'Glutes',
  'Calves',
  'Core',
  'Other',
] as const;

export type MuscleGroupKey = (typeof MUSCLE_GROUPS)[number];

export interface RoutineExercise {
  id: string;
  key: string;
  name: string;
  nameFa: string;
  muscleGroup: string;
  muscleGroups?: string[];
  loadType: LoadType;
  groupType: SetGroupType;
  targetSets: number;
  targetReps: string;
  defaultWeights: number[];
  notes: string;
  notesFa?: string;
}

export interface CustomExercise {
  id: string;
  userId: string;
  key: string;
  name: string;
  nameFa: string;
  muscleGroups: string[]; // Primary first; supports multi-muscle movements
  loadType: LoadType;
  groupType: SetGroupType;
  targetSets: number;
  targetReps: string;
  defaultWeight: number;
  notes: string;
  notesFa?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface Routine {
  id: string;
  userId: string;
  dayNumber: number;
  planName: string;
  planNameFa: string;
  title: string;
  titleFa: string;
  focus: string;
  focusFa?: string;
  originalDateLabel: string;
  notes: string;
  notesFa?: string;
  exerciseCount: number;
  exercises: RoutineExercise[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface LoggedSet {
  id: string;
  weight: number;
  reps: number;
  rir: number | null; // null = unset, 0 = failure/max, 1..5 = reps in reserve, -1 = missed target
  completed: boolean;
  tag: SetTag;
  note?: string;
}

export interface SessionExercise {
  id: string;
  key: string;
  name: string;
  nameFa: string;
  muscleGroup: string;
  loadType: LoadType;
  groupType: SetGroupType;
  notes: string;
  notesFa?: string;
  sets: LoggedSet[];
}

export interface WorkoutSession {
  id: string;
  userId: string;
  routineId: string;
  routineTitle: string;
  routineTitleFa: string;
  dateStr: string; // YYYY-MM-DD
  dateLabel: string;
  isFinished: boolean;
  durationSec: number;
  totalVolume: number;
  totalSets: number;
  completedSets: number;
  feeling: WorkoutFeeling;
  notes: string;
  notesFa?: string;
  exercises: SessionExercise[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ExerciseLog {
  id: string;
  userId: string;
  sessionId: string;
  exerciseKey: string;
  exerciseName: string;
  exerciseNameFa: string;
  muscleGroup: string;
  loadType: LoadType;
  dateStr: string;
  dateLabel: string;
  bestWeight: number;
  bestReps: number;
  estimated1RM: number;
  totalVolume: number;
  setCount: number;
  avgRir: number; // -1 if none logged
  note: string;
  noteFa?: string;
  createdAtMs: number;
}

export interface TrainingNote {
  id: string;
  userId: string;
  title: string;
  titleFa?: string;
  body: string;
  bodyFa?: string;
  category: NoteCategory;
  linkedExercise: string;
  pinned: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserSettings {
  userId: string;
  displayName: string;
  unit: WeightUnit;
  language: AppLanguage;
  defaultRestSec: number;
  seedImported: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export function slugifyExerciseKey(name: string): string {
  const cleaned = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned || 'exercise').slice(0, 100);
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

export function truncateStr(val: string, max: number): string {
  return (val || '').trim().slice(0, max);
}

export function clampNum(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortDate(dateStr: string, lang: AppLanguage): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  try {
    return new Intl.DateTimeFormat(lang === 'fa' ? 'fa-IR' : 'en-US', {
      month: 'short',
      day: 'numeric',
    }).format(dt);
  } catch {
    return dateStr;
  }
}

export function estimate1RM(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  if (reps === 1) return Math.round(weight * 10) / 10;
  return Math.round(weight * (1 + Math.min(reps, 30) / 30) * 10) / 10;
}

export function computeSessionStats(exercises: SessionExercise[]): {
  totalSets: number;
  completedSets: number;
  totalVolume: number;
} {
  let totalSets = 0;
  let completedSets = 0;
  let totalVolume = 0;

  for (const ex of exercises) {
    const mult = ex.loadType === 'per_side' ? 2 : 1;
    for (const s of ex.sets) {
      totalSets += 1;
      if (s.completed) {
        completedSets += 1;
        const w = Math.max(0, Number(s.weight) || 0);
        const r = Math.max(0, Number(s.reps) || 0);
        totalVolume += w * r * mult;
      }
    }
  }
  return {
    totalSets,
    completedSets,
    totalVolume: Math.round(totalVolume),
  };
}

export function formatWeight(kgVal: number, unit: WeightUnit): string {
  if (unit === 'lb') {
    const lb = Math.round(kgVal * 2.20462 * 2) / 2;
    return Number.isInteger(lb) ? String(lb) : lb.toFixed(1);
  }
  const rounded = Math.round(kgVal * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export function toDisplayWeight(kgVal: number, unit: WeightUnit): number {
  if (unit === 'lb') return Math.round(kgVal * 2.20462 * 2) / 2;
  return Math.round(kgVal * 100) / 100;
}

export function fromDisplayWeight(val: number, unit: WeightUnit): number {
  if (unit === 'lb') return Math.round((val / 2.20462) * 4) / 4;
  return Math.round(val * 4) / 4;
}

export function pickText(lang: AppLanguage, en: string, fa?: string): string {
  if (lang === 'fa') {
    if (fa && fa.trim()) return fa;
    return en;
  }
  // Strict English mode: avoid leaking Persian-only text when English is present
  return en;
}

export function localizeRoutineTitle(r: Pick<Routine, 'title' | 'titleFa' | 'dayNumber'>, lang: AppLanguage): string {
  return lang === 'fa' ? (r.titleFa || r.title) : r.title;
}

export function localizePlanName(r: Pick<Routine, 'planName' | 'planNameFa'>, lang: AppLanguage): string {
  if (lang === 'fa') return r.planNameFa || r.planName || 'برنامه اصلی';
  return r.planName || 'Main Plan';
}

export function localizeSessionDate(dateStr: string, dateLabel: string, lang: AppLanguage): string {
  const hasPersian = /[\u0600-\u06FF]/.test(dateLabel || '');
  if (lang === 'en') {
    // In English mode NEVER show Persian calendar labels; always format dateStr in English
    return formatShortDate(dateStr, 'en');
  }
  // In Farsi mode prefer authentic Persian label if present, otherwise format dateStr in fa-IR
  if (hasPersian && dateLabel) return dateLabel;
  return formatShortDate(dateStr, 'fa');
}

export function computeSetOutcome(
  current: LoggedSet,
  prevSet: LoggedSet | null | undefined
): 'heavier' | 'more_reps' | 'matched' | 'lighter' | 'missed' | 'new' {
  if (current.rir === -1) return 'missed';
  if (!prevSet) return 'new';
  if (current.weight > prevSet.weight) return 'heavier';
  if (current.weight === prevSet.weight && current.reps > prevSet.reps) return 'more_reps';
  if (current.weight === prevSet.weight && current.reps === prevSet.reps) return 'matched';
  return 'lighter';
}
