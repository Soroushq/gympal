import {
  makeSafeId,
  slugifyExerciseKey,
  type AppLanguage,
  type FitnessGoal,
  type LoadType,
  type Routine,
  type RoutineExercise,
  type SessionExercise,
} from '../types/workout';

export interface SuggestedMovement {
  name: string;
  nameFa: string;
  muscleGroup: string;
  loadType: LoadType;
  sets: number;
  reps: string;
  defaultWeight: number;
}

export const MUSCLE_LIBRARY: Record<string, SuggestedMovement[]> = {
  Legs: [
    { name: 'Leg Press', nameFa: 'پرس پا', muscleGroup: 'Legs', loadType: 'total', sets: 4, reps: '10–12', defaultWeight: 40 },
    { name: 'Smith Squat', nameFa: 'اسکات اسمیت', muscleGroup: 'Legs', loadType: 'total', sets: 4, reps: '10', defaultWeight: 30 },
    { name: 'Leg Extension', nameFa: 'جلو پا دستگاه', muscleGroup: 'Legs', loadType: 'total', sets: 3, reps: '12', defaultWeight: 15 },
    { name: 'Lying Leg Curl', nameFa: 'پشت پا ماشین خوابیده', muscleGroup: 'Legs', loadType: 'total', sets: 3, reps: '12', defaultWeight: 20 },
  ],
  Back: [
    { name: 'One-Arm Dumbbell Row', nameFa: 'زیر بغل دمبل تک خم', muscleGroup: 'Back', loadType: 'per_side', sets: 4, reps: '10', defaultWeight: 15 },
    { name: 'Seated Cable Row', nameFa: 'قایقی سیم کش', muscleGroup: 'Back', loadType: 'total', sets: 3, reps: '12', defaultWeight: 35 },
    { name: 'Assisted Pull-Up', nameFa: 'بارفیکس کمکی', muscleGroup: 'Back', loadType: 'total', sets: 3, reps: '10', defaultWeight: 50 },
  ],
  Chest: [
    { name: 'Incline Dumbbell Press', nameFa: 'بالاسینه دمبل', muscleGroup: 'Chest', loadType: 'per_side', sets: 4, reps: '10', defaultWeight: 12.5 },
    { name: 'Chest Press Machine', nameFa: 'پرس سینه دستگاه', muscleGroup: 'Chest', loadType: 'per_side', sets: 3, reps: '12', defaultWeight: 15 },
    { name: 'Cable Fly', nameFa: 'کراس اور سیم کش', muscleGroup: 'Chest', loadType: 'per_side', sets: 3, reps: '12–15', defaultWeight: 7.5 },
  ],
  Shoulders: [
    { name: 'Dumbbell Shoulder Press', nameFa: 'پرس سرشانه دمبل', muscleGroup: 'Shoulders', loadType: 'per_side', sets: 4, reps: '10', defaultWeight: 10 },
    { name: 'Lateral Raise', nameFa: 'نشر جانب دمبل', muscleGroup: 'Shoulders', loadType: 'per_side', sets: 4, reps: '12–15', defaultWeight: 5 },
    { name: 'Rear Delt Fly', nameFa: 'ری فلای پشت سرشانه', muscleGroup: 'Shoulders', loadType: 'total', sets: 3, reps: '15', defaultWeight: 20 },
  ],
  Arms: [
    { name: 'Dumbbell Bicep Curl', nameFa: 'جلو بازو دمبل', muscleGroup: 'Arms', loadType: 'per_side', sets: 3, reps: '12', defaultWeight: 7.5 },
    { name: 'Cable Tricep Pushdown', nameFa: 'پشت بازو سیم کش', muscleGroup: 'Arms', loadType: 'total', sets: 3, reps: '12', defaultWeight: 15 },
    { name: 'Hammer Curl', nameFa: 'جلو بازو چکشی', muscleGroup: 'Arms', loadType: 'per_side', sets: 3, reps: '10', defaultWeight: 7.5 },
  ],
  Glutes: [
    { name: 'Hip Thrust', nameFa: 'هیپ تراست', muscleGroup: 'Glutes', loadType: 'total', sets: 4, reps: '12–15', defaultWeight: 15 },
    { name: 'Walking Lunges', nameFa: 'لانچ پا', muscleGroup: 'Glutes', loadType: 'per_side', sets: 3, reps: '10', defaultWeight: 7.5 },
    { name: 'Romanian Deadlift', nameFa: 'ددلیفت رومانیایی', muscleGroup: 'Glutes', loadType: 'per_side', sets: 3, reps: '10', defaultWeight: 10 },
  ],
  Calves: [
    { name: 'Seated Calf Raise', nameFa: 'ساق پا نشسته', muscleGroup: 'Calves', loadType: 'total', sets: 4, reps: '15', defaultWeight: 10 },
    { name: 'Standing Calf Raise', nameFa: 'ساق پا ایستاده', muscleGroup: 'Calves', loadType: 'total', sets: 3, reps: '15', defaultWeight: 20 },
  ],
  Core: [
    { name: 'Plank Hold', nameFa: 'پلانک', muscleGroup: 'Core', loadType: 'bodyweight', sets: 3, reps: '45s', defaultWeight: 0 },
    { name: 'Cable Crunch', nameFa: 'کرانچ سیم کش', muscleGroup: 'Core', loadType: 'total', sets: 3, reps: '15', defaultWeight: 20 },
    { name: 'Hanging Knee Raise', nameFa: 'زیر شکم آویزان', muscleGroup: 'Core', loadType: 'bodyweight', sets: 3, reps: '12', defaultWeight: 0 },
  ],
};

export function buildTargetedSessionExercises(muscleGroups: string[]): SessionExercise[] {
  const picked: SuggestedMovement[] = [];
  for (const m of muscleGroups.slice(0, 3)) {
    const items = MUSCLE_LIBRARY[m] || [];
    picked.push(...items.slice(0, 2));
  }
  return picked.map((item) => ({
    id: makeSafeId('sex'),
    key: slugifyExerciseKey(item.name),
    name: item.name,
    nameFa: item.nameFa,
    muscleGroup: item.muscleGroup,
    loadType: item.loadType,
    groupType: 'straight',
    notes: '',
    notesFa: '',
    sets: Array.from({ length: item.sets }, () => ({
      id: makeSafeId('set'),
      weight: item.defaultWeight,
      reps: 12,
      rir: null,
      completed: false,
      tag: 'normal',
      note: '',
    })),
  }));
}

export function buildRecommendedRoutinesForGoal(
  userId: string,
  goal: FitnessGoal,
  weeklyDays: number,
  undertrainedMuscles: string[],
  _lang: AppLanguage
): Routine[] {
  const now = Date.now();
  const planName =
    goal === 'lose'
      ? 'Fat Loss & Balance Plan'
      : goal === 'gain'
        ? 'Muscle Build Plan'
        : 'Strength & Tone Plan';
  const planNameFa =
    goal === 'lose'
      ? 'برنامه چربی‌سوزی و تعادل'
      : goal === 'gain'
        ? 'برنامه عضله‌سازی'
        : 'برنامه تناسب و قدرت';

  const makeEx = (m: SuggestedMovement, repOverride?: string): RoutineExercise => ({
    id: makeSafeId('rex'),
    key: slugifyExerciseKey(m.name),
    name: m.name,
    nameFa: m.nameFa,
    muscleGroup: m.muscleGroup,
    loadType: m.loadType,
    groupType: 'straight',
    targetSets: goal === 'gain' ? Math.min(4, m.sets + 1) : m.sets,
    targetReps: repOverride || (goal === 'lose' ? '12–15' : goal === 'gain' ? '8–12' : '10–12'),
    defaultWeights: Array.from({ length: m.sets }, () => m.defaultWeight),
    notes: '',
    notesFa: '',
  });

  const dayDefs: Array<{
    title: string;
    titleFa: string;
    focus: string;
    focusFa: string;
    muscles: string[];
  }> =
    weeklyDays <= 3
      ? [
          {
            title: 'Day 1 — Full Body Push & Legs',
            titleFa: 'روز اول — کل بدن (پرس و پا)',
            focus: 'Legs, Chest, Shoulders, Core',
            focusFa: 'پا، سینه، سرشانه، شکم',
            muscles: ['Legs', 'Chest', 'Shoulders', 'Core'],
          },
          {
            title: 'Day 2 — Full Body Pull & Glutes',
            titleFa: 'روز دوم — کل بدن (کشش و باسن)',
            focus: 'Back, Glutes, Arms, Calves',
            focusFa: 'پشت، باسن، بازو، ساق پا',
            muscles: ['Back', 'Glutes', 'Arms', 'Calves'],
          },
          {
            title: 'Day 3 — Weak-Point Balance',
            titleFa: 'روز سوم — تقویت عضلات کم‌کار',
            focus: undertrainedMuscles.slice(0, 3).join(', ') || 'Core, Calves, Glutes',
            focusFa: 'تعادل عضلات کل بدن',
            muscles: undertrainedMuscles.length > 0 ? undertrainedMuscles.slice(0, 3) : ['Core', 'Calves', 'Glutes'],
          },
        ]
      : [
          {
            title: 'Day 1 — Upper Push',
            titleFa: 'روز اول — بالاتنه فشاری',
            focus: 'Chest, Shoulders, Arms',
            focusFa: 'سینه، سرشانه، بازو',
            muscles: ['Chest', 'Shoulders', 'Arms'],
          },
          {
            title: 'Day 2 — Lower & Glutes',
            titleFa: 'روز دوم — پایین‌تنه و باسن',
            focus: 'Legs, Glutes, Calves',
            focusFa: 'پا، باسن، ساق پا',
            muscles: ['Legs', 'Glutes', 'Calves'],
          },
          {
            title: 'Day 3 — Upper Pull & Core',
            titleFa: 'روز سوم — بالاتنه کششی و شکم',
            focus: 'Back, Arms, Core',
            focusFa: 'پشت، بازو، شکم',
            muscles: ['Back', 'Arms', 'Core'],
          },
          {
            title: 'Day 4 — Balance & Weak Points',
            titleFa: 'روز چهارم — تعادل و عضلات کم‌کار',
            focus: undertrainedMuscles.slice(0, 3).join(', ') || 'Glutes, Core, Calves',
            focusFa: 'عضلات کم‌کار و شکم',
            muscles: undertrainedMuscles.length > 0 ? undertrainedMuscles.slice(0, 3) : ['Glutes', 'Core', 'Calves'],
          },
        ];

  const daysToUse = dayDefs.slice(0, Math.min(Math.max(2, weeklyDays), dayDefs.length));

  return daysToUse.map((def, idx) => {
    const exercises: RoutineExercise[] = [];
    for (const m of def.muscles) {
      const lib = MUSCLE_LIBRARY[m] || [];
      exercises.push(...lib.slice(0, 2).map((item) => makeEx(item)));
    }
    return {
      id: makeSafeId('routine'),
      userId,
      dayNumber: idx + 1,
      planName,
      planNameFa,
      title: def.title,
      titleFa: def.titleFa,
      focus: def.focus,
      focusFa: def.focusFa,
      originalDateLabel: '',
      notes:
        goal === 'lose'
          ? 'Keep rest times brisk (45–60s) and finish with 10 min incline walk.'
          : goal === 'gain'
            ? 'Progress weight slowly once all sets hit the top of the rep range.'
            : 'Focus on controlled form and balanced weekly muscle coverage.',
      notesFa:
        goal === 'lose'
          ? 'استراحت بین ست‌ها را کوتاه نگه دارید (۴۵ تا ۶۰ ثانیه) و با ۱۰ دقیقه پیاده‌روی شیب‌دار تمام کنید.'
          : goal === 'gain'
            ? 'وقتی همه ست‌ها به بالای محدوده تکرار رسیدند، وزنه را به‌آرامی افزایش دهید.'
            : 'روی فرم کنترل‌شده و تعادل تمرین همه عضلات در طول هفته تمرکز کنید.',
      exerciseCount: exercises.length,
      exercises,
      createdAtMs: now,
      updatedAtMs: now,
    };
  });
}
