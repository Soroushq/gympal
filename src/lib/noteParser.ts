import { makeSafeId, slugifyExerciseKey, type Routine, type RoutineExercise } from '../types/workout';

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
}

/**
 * Deterministic client-side parser for messy Persian or English phone notes.
 * Turns lines into structured RoutineExercise items ready for user review.
 */
export function parseRawWorkoutNote(
  rawText: string,
  dayNumber: number,
  userId: string
): Routine {
  const normalized = normalizeDigits(rawText).trim();
  const lines = normalized
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^[-_=ـ]{3,}$/.test(l));

  const titleLine = lines[0] || `Day ${dayNumber}`;
  const exercises: RoutineExercise[] = [];
  let current: RoutineExercise | null = null;

  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i];
    const isNewExercise =
      /^(ست\s*(اول|دوم|سوم|چهارم|پنجم|ششم|هفتم|هشتم|نهم|دهم|\d+)|day\s*\d+|\d+[\.)]\s+)/i.test(
        line
      ) ||
      (line.endsWith(':') && !/ست/.test(line.slice(0, 6)));

    // Extract numbers (weights / reps) from the line
    const nums = (line.match(/\d+(?:\.\d+)?/g) || []).map(Number).filter((n) => n >= 0 && n <= 300);
    const hasPerSide = /هر\s*(طرف|سمت)|per\s*side|each\s*side/i.test(line);
    const hasDrop = /دراپ|drop/i.test(line);
    const hasSuper = /سوپر|\+|جفت\s*ست|superset/i.test(line);
    const hasTriset = /سه\s*حرکت|tri-?set/i.test(line);

    if (isNewExercise || !current) {
      const cleanedTitle = line
        .replace(/^ست\s*(اول|دوم|سوم|چهارم|پنجم|ششم|هفتم|هشتم|نهم|دهم|\d+)\s*[:：]?\s*/i, '')
        .replace(/^\d+[\.)]\s*/, '')
        .replace(/[:：]\s*$/, '')
        .trim()
        .slice(0, 100);

      if (!cleanedTitle) continue;
      if (exercises.length >= 25) break;

      const guessSets = (() => {
        const m = line.match(/(\d+)\s*(ست|sets?)/i);
        if (m) return Math.min(12, Math.max(1, Number(m[1])));
        return 4;
      })();

      const weights = nums.length > 0 ? nums.filter((n) => n !== guessSets).slice(0, 8) : [];
      const fallbackWeight = weights.length > 0 ? weights : [0];

      current = {
        id: makeSafeId('ex'),
        key: slugifyExerciseKey(cleanedTitle),
        name: cleanedTitle,
        nameFa: /[\u0600-\u06FF]/.test(cleanedTitle) ? cleanedTitle : '',
        muscleGroup: guessMuscleGroup(cleanedTitle),
        loadType: hasPerSide ? 'per_side' : /خالی|bodyweight|bw/i.test(line) ? 'bodyweight' : 'total',
        groupType: hasTriset ? 'triset' : hasDrop ? 'drop' : hasSuper ? 'superset' : 'straight',
        targetSets: guessSets,
        targetReps: '10–12',
        defaultWeights: fallbackWeight,
        notes: line.slice(0, 240),
      };
      exercises.push(current);
    } else {
      // Append detail line to current exercise notes & refine weights
      current.notes = `${current.notes ? `${current.notes} · ` : ''}${line}`.slice(0, 300);
      if (hasPerSide) current.loadType = 'per_side';
      if (hasDrop) current.groupType = 'drop';
      else if (hasSuper && current.groupType === 'straight') current.groupType = 'superset';

      if (nums.length >= 2) {
        const weightCandidates = nums.filter((n) => n >= 0 && n <= 200);
        if (weightCandidates.length > 0) {
          current.defaultWeights = weightCandidates.slice(0, 8);
          if (current.defaultWeights.length > current.targetSets && current.defaultWeights.length <= 10) {
            current.targetSets = current.defaultWeights.length;
          }
        }
      }
    }
  }

  const now = Date.now();
  return {
    id: makeSafeId('routine'),
    userId,
    dayNumber,
    planName: 'Imported Plan',
    planNameFa: 'برنامه واردشده',
    title: titleLine.slice(0, 120),
    titleFa: /[\u0600-\u06FF]/.test(titleLine) ? titleLine.slice(0, 120) : '',
    focus: 'Custom',
    focusFa: 'سفارشی',
    originalDateLabel: '',
    notes: rawText.slice(0, 800),
    notesFa: /[\u0600-\u06FF]/.test(rawText) ? rawText.slice(0, 800) : '',
    exerciseCount: exercises.length,
    exercises,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

function guessMuscleGroup(name: string): string {
  const s = name.toLowerCase();
  if (/پا|اسکات|لانچ|هاگ|ساق|هیپ|leg|squat|lunge|calf|hip|glute/.test(s)) return 'Legs';
  if (/سینه|فلای|کراس|شنا|chest|bench|fly|push/.test(s)) return 'Chest';
  if (/سرشانه|نشر|شراگز|آرنولد|shoulder|delt|shrug|arnold|raise/.test(s)) return 'Shoulders';
  if (/زیر\s*بغل|قایقی|لت|بارفیکس|هالتر\s*خم|پلاور|لیفت|back|row|pull|lat|deadlift/.test(s)) return 'Back';
  if (/بازو|جلوبازو|پشت\s*بازو|دیپ|curl|tricep|dip|bicep|arm/.test(s)) return 'Arms';
  return 'Other';
}
