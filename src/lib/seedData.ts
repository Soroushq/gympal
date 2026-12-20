import {
  computeSessionStats,
  estimate1RM,
  type ExerciseLog,
  type Routine,
  type SessionExercise,
  type TrainingNote,
  type WorkoutSession,
} from '../types/workout';

const RAW_USER_NOTES_FA = `روز اول : ۲ آذر
پا
---
پرس پا ۶ ست : ۳۰-۴۰-۵۰-۵۵-۶۰-۳۰
اسکات اسمیت و بغل پا با دمبل ۴ جفت ست: ۳۰ اسکات، ۲۰ داخل پا با دمبل
جلو پا دستگاه ۷ ست آروم ۱۰ تکرار ۱۰ کیلویی
لانچ پا ۴ ست: هر طرف ۷.۵ کیلویی
پشت پا ماشین خوابیده: ۳ ست اول ۲۰ کیلویی + ۲ ست سوپر: ۶ تکرار سنگین ۲۵ و ۱۲ تکرار سبک ۱۵
پشت پا هالتر ایستاده ۴ ست: هر طرف ۵ کیلو
هیپ تراست ۴ ست ۱۵ تایی: یک ست ۱۵ کیلو بقیه ۱۰ کیلویی
ساق پا ۴ ست ۱۵ تایی: نشسته با وزنه ۱۰ کیلویی

روز دوم : پشت و سرشانه و ... : شنبه ۷ آذر
نشر روبرو ست آخر چرخشی هر دو دست ۷.۵ کیلو
خم سیم کش ضربدری هر سمت ۵ کیلو + ری فلای پشت ۳۰ کیلویی
دمبل پرسی چرخشی و ست آخر موازی: سنگین ۱۰ و سبک آخرش ۷.۵ کیلویی
شراگز: هر طرف ۲۵، ۳۰، ۲۵، ۲۰ کیلو (دو ست آخر شراگز پشت)
بالا سینه دمبل جفت موازی: سه ست ۱۵ کیلویی + دو ست آخر ۱۲×۱۵ و ۶×۱۲.۵
پرس سینه خوابیده و شنا سوئدی: با دمبل ۱۲.۵ هر کدوم ۱۰ تکرار
کراس با سیم کش بود، با دمبل ۷.۵ و فلای زدم

روز سوم ۹ آذر:
زیر بغل دمبل تک خم: همه ست ها ۲۰ کیلویی
قایقی و بارفیکس کمکی: قایقی ۴۵ کیلو، بارفیکس کمکی ۶۵ کیلو
لیفت نیمه با سرشونه به عقب: ستای سنگین هر طرف ۱۰ و ست آخر ۲۰ تایی ۵ کیلو
۴ ست ۶ تکرار سه حرکتی: سیم کش جلوبازو ایستاده ۲۰/۲۵ + دمبل هر طرف ۱۰
۳ ست ۱۲ تکرار: هالتر ایستاده ۵ هر طرف + سیم کش فیگوری ۵/۱۰/۵

روز چهارم چهارشنبه ۱۱ آذر:
پشت پا تک پا ایستاده با دستگاه جلو پا ۱۵ کیلویی
هاگ پا ایستاده ۳۵ کیلو + پشت پا دراز کش دو ست ۲۵ و دو ست ۳۰
هالتر پشت پا: هر طرف ۵ کیلو
لانچ با اسمیت خالی چهار ست
دستگاه نشستن ایستاده + جلو پا دستگاه ۴ ست ۱۰ تایی ۲۰ کیلویی
داخل پا لندماین هالتر + وزنه ۵ کیلویی
ساق ۴ ست ۱۲ تایی ۱۰ کیلویی

روز پنجم شنبه ۱۴ آذر:
پرس سینه دستگاه: سه ست ۱۵ هر طرف و ست آخر ۱۰ تا با ۱۰
قفسه سینه دمبل ۱۲.۵ + کراس از پایین هر طرف ۱۰
دمبل بالاسینه چرخشی ۱۵ کیلو و سبک دو ست آخر ۱۲.۵ (ست آخر ۱۰ تا نشد، ۶ تا شد)
زیر سینه دستگاه هر طرف ۱۰ + کراس از بالا ست اول ۱۰ دو ست بعدی ۱۵
سرشونه هالتر از جلو اسمیت (یکم سنگین زدم الکی و لجبازانه): ۸×۱۰، ۱۰×۷.۵، ۱۰×۷.۵، ۶×۷.۵ + ۱۰×۵
دمبل آرنولدی جفت موازی: دو ست اول ۱۰ (سنگین)، ۷.۵ سبک آخر ۸ تا شد
سرشونه خم ست اول ۱۰ + نشر جانب ۷.۵، چهار ست بعدی هر دو ۷.۵

روز ششم:
پلاور سیم کش ۳۵ کیلو، دو ست آخر سبک ۲۵ کیلو
قایقی ۴۰ کیلو + لت دست باز ۳۵ کیلو
هالتر خم: هر طرف ۱۰، دو ست آخر ۱۰ تایی با ۵ کیلو
اچ دستگاه نشسته هر طرف ۲۰ کیلو، دو ست آخر ۶×۲۵ و ۱۵×۲۰
پشت بازو چکشی تک دست ۷.۵ کیلو، ست آخر ۶ تایی ۱۰ کیلو
هالتر خوابیده روی صورت: دست عادی ۷.۵، دو ست دست برعکس ۵ هر طرف
پشت بازو دیپ دراپ ست: ۴ ست ۶ تکراری ۱۰، ۵، خالی`;

const RAW_USER_NOTES_EN = `Day 1 (Nov 23) — Legs
Leg Press: 6 sets (30-40-50-55-60-30 kg)
Smith Squat + DB Inner Thigh: 4 supersets (30 kg squat, 20 kg DB)
Leg Extension Machine: 7 slow sets x 10 reps at 10 kg
Lunges: 4 sets at 7.5 kg per side
Lying Leg Curl: 3 sets at 20 kg + 2 supersets (6 heavy 25 kg + 12 light 15 kg)
Standing Barbell Hamstring: 4 sets at 5 kg per side
Hip Thrust: 4 x 15 reps (1 set 15 kg, 3 sets 10 kg)
Seated Calf Raise: 4 x 15 reps at 10 kg

Day 2 (Nov 28) — Back, Shoulders & Chest
DB Front Raise: last set rotational, both hands 7.5 kg
Bent Cable Cross (5 kg/side) + Rear Delt Fly (30 kg)
Rotational DB Press (parallel last): heavy 10 kg, light 7.5 kg
Shrugs: 25, 30, 25, 20 kg per side (last 2 behind-the-back)
Incline Parallel DB Press: 3 sets 15 kg + 2 drop sets (12x15, 6x12.5)
Flat DB Press + Push-ups: 12.5 kg DB x 10 reps each
Low DB Crossover & Fly: 7.5 kg DBs

Day 3 (Nov 30) — Back & Biceps
Single-Arm DB Row: all sets 20 kg
Seated Cable Row (45 kg) + Assisted Pull-up (65 kg)
Half Deadlift + Shoulder Roll Back: heavy 10 kg/side, final 20 reps at 5 kg/side
Cable Curl (20/25 kg) + DB Curl (10 kg/side): 4 x 6 tri-set
Barbell Curl (5 kg/side) + Figure Cable Curl (5/10/5 kg/side): 3 x 12

Day 4 (Dec 2) — Legs & Posterior
Standing Single-Leg Curl on Extension Machine: 15 kg
Hack Squat (35 kg) + Lying Leg Curl (2x25, 2x30 kg)
Standing Barbell Hamstring: 5 kg per side
Smith Machine Lunges (empty bar): 4 sets
Sit-to-Stand Machine + Leg Extension: 4 x 10 at 20 kg
Landmine Barbell Inner Thigh: 5 kg plate
Calf Raise: 4 x 12 at 10 kg

Day 5 (Dec 5) — Chest & Shoulders
Machine Chest Press: 3 sets 15 kg/side + 10 reps at 10 kg/side
DB Chest Fly (12.5 kg) + Low Cable Cross (10 kg/side)
Incline Rotational DB Press: 15 kg + 2 light 12.5 kg (got 6 instead of 10 on last)
Decline Machine (10 kg/side) + High Cable Cross (10 / 15 / 15 kg/side)
Smith Front Shoulder Press (went stubbornly heavy): 8x10, 10x7.5, 10x7.5, 6x7.5 + 10x5
Parallel Arnold DB Press: 2 sets 10 kg (heavy), light 7.5 kg (got 8 instead of 12)
Bent-Over Raise + Lateral Raise: Set 1 10 + 7.5 kg, next 4 sets 7.5 kg each

Day 6 (Dec 8) — Back & Triceps
Cable Pullover: 35 kg, last 2 light sets 25 kg
Seated Row (40 kg) + Wide Lat Pulldown (35 kg)
Bent-Over Barbell Row: 10 kg/side, last 2 x 10 at 5 kg/side
Seated H-Row Machine: 20 kg/side, last 2 sets 6x25 + 15x20 per side
Single-Arm Hammer Tricep Ext: 7.5 kg, last 6-rep set 10 kg
Lying Barbell Skullcrusher: 7.5 kg/side normal, 2 reverse sets 5 kg/side
Tricep Dip Drop Set: 4 rounds x 6 reps each at 10 -> 5 -> 0 kg`;

const PLAN_EN = 'My 6-Day Split';
const PLAN_FA = 'برنامه ۶ روزه من';

export function buildStarterRoutines(userId: string): Routine[] {
  const now = Date.now();
  const base = (
    id: string,
    dayNumber: number,
    title: string,
    titleFa: string,
    focus: string,
    focusFa: string,
    originalDateLabel: string,
    notes: string,
    notesFa: string,
    exercises: Routine['exercises']
  ): Routine => ({
    id,
    userId,
    dayNumber,
    planName: PLAN_EN,
    planNameFa: PLAN_FA,
    title,
    titleFa,
    focus,
    focusFa,
    originalDateLabel,
    notes,
    notesFa,
    exerciseCount: exercises.length,
    exercises,
    createdAtMs: now,
    updatedAtMs: now,
  });

  return [
    base(
      'routine_day_1',
      1,
      'Day 1 — Legs',
      'روز اول: پا',
      'Quads, Hamstrings, Glutes, Calves',
      'چهارسر ران، پشت پا، باسن، ساق',
      '۲ آذر',
      'Original leg day pyramid and superset volume.',
      'تمرین پا با هرمی پرس پا و سوپرست‌ها.',
      [
        {
          id: 'd1_e1',
          key: 'leg_press',
          name: 'Leg Press',
          nameFa: 'پرس پا',
          muscleGroup: 'Legs',
          loadType: 'total',
          groupType: 'straight',
          targetSets: 6,
          targetReps: '10–12',
          defaultWeights: [30, 40, 50, 55, 60, 30],
          notes: '6-set pyramid: 30-40-50-55-60-30 kg',
          notesFa: '۶ ست هرمی: ۳۰-۴۰-۵۰-۵۵-۶۰-۳۰ کیلو',
        },
        {
          id: 'd1_e2',
          key: 'smith_squat_db_inner_thigh',
          name: 'Smith Squat + DB Inner Thigh',
          nameFa: 'اسکات اسمیت و داخل پا با دمبل',
          muscleGroup: 'Legs',
          loadType: 'total',
          groupType: 'superset',
          targetSets: 4,
          targetReps: '10–12',
          defaultWeights: [30, 30, 30, 30],
          notes: '4 paired sets: 30 kg Smith squat + 20 kg DB inner thigh',
          notesFa: '۴ جفت ست: اسکات ۳۰ کیلو + داخل پا با دمبل ۲۰ کیلو',
        },
        {
          id: 'd1_e3',
          key: 'leg_extension',
          name: 'Leg Extension Machine',
          nameFa: 'جلو پا دستگاه',
          muscleGroup: 'Legs',
          loadType: 'total',
          groupType: 'straight',
          targetSets: 7,
          targetReps: '10',
          defaultWeights: [10, 10, 10, 10, 10, 10, 10],
          notes: '7 slow controlled sets × 10 reps at 10 kg',
          notesFa: '۷ ست آرام و کنترل‌شده × ۱۰ تکرار با ۱۰ کیلو',
        },
        {
          id: 'd1_e4',
          key: 'lunges',
          name: 'Lunges',
          nameFa: 'لانچ پا',
          muscleGroup: 'Legs',
          loadType: 'per_side',
          groupType: 'straight',
          targetSets: 4,
          targetReps: '10–12',
          defaultWeights: [7.5, 7.5, 7.5, 7.5],
          notes: '4 sets, 7.5 kg per side',
          notesFa: '۴ ست، هر طرف ۷.۵ کیلو',
        },
        {
          id: 'd1_e5',
          key: 'lying_leg_curl',
          name: 'Lying Leg Curl Machine',
          nameFa: 'پشت پا ماشین خوابیده',
          muscleGroup: 'Legs',
          loadType: 'total',
          groupType: 'drop',
          targetSets: 5,
          targetReps: '10 / 6+12',
          defaultWeights: [20, 20, 20, 25, 15],
          notes: '3 sets 20 kg + 2 supersets: 6 heavy 25 kg + 12 light 15 kg',
          notesFa: '۳ ست ۲۰ کیلو + ۲ ست سوپر: ۶ سنگین ۲۵ و ۱۲ سبک ۱۵',
        },
        {
          id: 'd1_e6',
          key: 'standing_barbell_leg_curl',
          name: 'Standing Barbell Hamstring',
          nameFa: 'پشت پا هالتر ایستاده',
          muscleGroup: 'Legs',
          loadType: 'per_side',
          groupType: 'straight',
          targetSets: 4,
          targetReps: '10–12',
          defaultWeights: [5, 5, 5, 5],
          notes: '4 sets, 5 kg per side',
          notesFa: '۴ ست، هر طرف ۵ کیلو',
        },
        {
          id: 'd1_e7',
          key: 'hip_thrust',
          name: 'Hip Thrust',
          nameFa: 'هیپ تراست',
          muscleGroup: 'Glutes',
          loadType: 'total',
          groupType: 'straight',
          targetSets: 4,
          targetReps: '15',
          defaultWeights: [15, 10, 10, 10],
          notes: 'First set 15 kg, remaining 3 sets 10 kg',
          notesFa: 'یک ست ۱۵ کیلو و بقیه ۱۰ کیلو',
        },
        {
          id: 'd1_e8',
          key: 'seated_calf_raise',
          name: 'Seated Calf Raise',
          nameFa: 'ساق پا نشسته',
          muscleGroup: 'Calves',
          loadType: 'total',
          groupType: 'straight',
          targetSets: 4,
          targetReps: '15',
          defaultWeights: [10, 10, 10, 10],
          notes: '4 sets × 15 reps seated with 10 kg',
          notesFa: '۴ ست ۱۵ تایی نشسته با ۱۰ کیلو',
        },
      ]
    ),
    base(
      'routine_day_2',
      2,
      'Day 2 — Back, Shoulders & Chest',
      'روز دوم: پشت، سرشانه و سینه',
      'Shoulders, Upper Back, Chest',
      'سرشانه، پشت بالا، سینه',
      'شنبه ۷ آذر',
      'Combination upper session with rotational presses and shrugs.',
      'جلسه ترکیبی بالاتنه با پرس چرخشی و شراگز.',
      [
        {
          id: 'd2_e1',
          key: 'front_raise',
          name: 'DB Front Raise (Rotational Finish)',
          nameFa: 'نشر روبرو دمبل',
          muscleGroup: 'Shoulders',
          loadType: 'per_side',
          groupType: 'straight',
          targetSets: 4,
          targetReps: '10–12',
          defaultWeights: [7.5, 7.5, 7.5, 7.5],
          notes: 'Last set rotational with both hands, 7.5 kg',
          notesFa: 'ست آخر چرخشی هر دو دست ۷.۵ کیلو',
        },
        {
          id: 'd2_e2',
          key: 'bent_cable_cross_rear_fly',
          name: 'Bent Cable Cross + Rear Delt Fly',
          nameFa: 'خم سیم‌کش ضربدری و ری فلای پشت',
          muscleGroup: 'Back',
          loadType: 'total',
          groupType: 'superset',
          targetSets: 4,
          targetReps: '12',
          defaultWeights: [30, 30, 30, 30],
          notes: 'Cable cross 5 kg per side + Rear fly 30 kg',
          notesFa: 'سیم‌کش ضربدری هر طرف ۵ کیلو + ری فلای پشت ۳۰ کیلو',
        },
        {
          id: 'd2_e3',
          key: 'rotational_db_shoulder_press',
          name: 'Rotational DB Press (Parallel Last)',
          nameFa: 'دمبل پرسی چرخشی',
          muscleGroup: 'Shoulders',
          loadType: 'per_side',
          groupType: 'drop',
          targetSets: 4,
          targetReps: '10–12',
          defaultWeights: [10, 10, 10, 7.5],
          notes: 'Last set parallel grip: heavy 10 kg, light finish 7.5 kg',
          notesFa: 'ست آخر موازی: سنگین ۱۰ کیلو و سبک آخر ۷.۵ کیلو',
        },
        {
          id: 'd2_e4',
          key: 'shrugs',
          name: 'Shrugs (Front & Behind Back)',
          nameFa: 'شراگز جلو و پشت',
          muscleGroup: 'Shoulders',
          loadType: 'per_side',
          groupType: 'straight',
          targetSets: 4,
          targetReps: '12–15',
          defaultWeights: [25, 30, 25, 20],
          notes: 'Last 2 sets included behind-the-back shrugs',
          notesFa: 'دو ست آخر شامل شراگز از پشت بود',
        },
        {
          id: 'd2_e5',
          key: 'incline_parallel_db_press',
          name: 'Incline Parallel DB Press',
          nameFa: 'بالاسینه دمبل جفت موازی',
          muscleGroup: 'Chest',
          loadType: 'per_side',
          groupType: 'drop',
          targetSets: 5,
          targetReps: '12 / 6',
          defaultWeights: [15, 15, 15, 15, 12.5],
          notes: '3 sets 15 kg + 2 drop sets: 12 reps 15 kg & 6 reps 12.5 kg',
          notesFa: '۳ ست ۱۵ کیلو + ۲ ست آخر ۱۲×۱۵ و ۶×۱۲.۵ کیلو',
        },
        {
          id: 'd2_e6',
          key: 'flat_db_press_pushup',
          name: 'Flat DB Press + Push-ups',
          nameFa: 'پرس سینه خوابیده و شنا سوئدی',
          muscleGroup: 'Chest',
          loadType: 'per_side',
          groupType: 'superset',
          targetSets: 3,
          targetReps: '10',
          defaultWeights: [12.5, 12.5, 12.5],
          notes: '12.5 kg DBs, 10 reps each paired with push-ups',
          notesFa: 'با دمبل ۱۲.۵ کیلو، هر کدام ۱۰ تکرار همراه با شنا سوئدی',
        },
        {
          id: 'd2_e7',
          key: 'db_low_cross_fly',
          name: 'Low DB Crossover & Fly',
          nameFa: 'کراس از پایین و فلای با دمبل',
          muscleGroup: 'Chest',
          loadType: 'per_side',
          groupType: 'straight',
          targetSets: 3,
          targetReps: '12',
          defaultWeights: [7.5, 7.5, 7.5],
          notes: 'Replaced cable crossover with 7.5 kg DBs',
          notesFa: 'به‌جای سیم‌کش با دمبل ۷.۵ کیلو انجام شد',
        },
      ]
    ),
    base(
      'routine_day_3',
      3,
      'Day 3 — Back & Biceps',
      'روز سوم: زیربغل و جلوبازو',
      'Lats, Mid-Back, Biceps',
      'زیربغل، پشت میانی، جلوبازو',
      '۹ آذر',
      'Pull-focused session with tri-set biceps work.',
      'جلسه کششی با سوپرست و جلوبازوی سه‌حرکتی.',
      [
        {
          id: 'd3_e1',
          key: 'single_arm_db_row',
          name: 'Single-Arm DB Row',
          nameFa: 'زیربغل دمبل تک خم',
          muscleGroup: 'Back',
          loadType: 'per_side',
          groupType: 'straight',
          targetSets: 4,
          targetReps: '10–12',
          defaultWeights: [20, 20, 20, 20],
          notes: 'All sets with 20 kg DB',
          notesFa: 'همه ست‌ها با دمبل ۲۰ کیلو',
        },
        {
          id: 'd3_e2',
          key: 'seated_row_assisted_pullup',
          name: 'Seated Cable Row + Assisted Pull-up',
          nameFa: 'قایقی و بارفیکس کمکی',
          muscleGroup: 'Back',
          loadType: 'total',
          groupType: 'superset',
          targetSets: 4,
          targetReps: '10–12',
          defaultWeights: [45, 45, 45, 45],
          notes: 'Row 45 kg + Assisted pull-up 65 kg counterweight',
          notesFa: 'قایقی ۴۵ کیلو و بارفیکس کمکی ۶۵ کیلو',
        },
        {
          id: 'd3_e3',
          key: 'half_deadlift_shoulder_roll',
          name: 'Half Deadlift + Shoulder Roll Back',
          nameFa: 'لیفت نیمه با سرشانه به عقب',
          muscleGroup: 'Back',
          loadType: 'per_side',
          groupType: 'drop',
          targetSets: 4,
          targetReps: '10 / 20',
          defaultWeights: [10, 10, 10, 5],
          notes: 'Heavy sets 10 kg/side, last set 20 reps at 5 kg/side',
          notesFa: 'ست‌های سنگین هر طرف ۱۰ کیلو و ست آخر ۲۰ تکرار ۵ کیلو',
        },
        {
          id: 'd3_e4',
          key: 'cable_standing_curl_db_curl',
          name: 'Cable Curl + DB Curl (Tri-set)',
          nameFa: 'سیم‌کش جلوبازو ایستاده و دمبل',
          muscleGroup: 'Arms',
          loadType: 'total',
          groupType: 'triset',
          targetSets: 4,
          targetReps: '6',
          defaultWeights: [20, 25, 25, 25],
          notes: '4 sets × 6 reps, 3 moves: cable 20→25 kg + DB 10 kg/side',
          notesFa: '۴ ست ۶ تکراری سه‌حرکتی: سیم‌کش ۲۰/۲۵ و دمبل ۱۰ هر طرف',
        },
        {
          id: 'd3_e5',
          key: 'barbell_curl_figure_cable',
          name: 'Barbell Curl + Cable Figure Curl',
          nameFa: 'هالتر ایستاده و سیم‌کش فیگوری',
          muscleGroup: 'Arms',
          loadType: 'per_side',
          groupType: 'superset',
          targetSets: 3,
          targetReps: '12',
          defaultWeights: [5, 10, 5],
          notes: 'Barbell 5 kg/side; figure cable set 1 & 3: 5 kg/side, set 2: 10 kg/side',
          notesFa: 'هالتر ۵ هر طرف؛ فیگوری ست اول و سوم ۵ و ست دوم ۱۰ کیلو',
        },
      ]
    ),
    base(
      'routine_day_4',
      4,
      'Day 4 — Legs & Posterior',
      'روز چهارم: پا و پشت پا',
      'Hamstrings, Quads, Adductors, Calves',
      'پشت پا، چهارسر، داخل ران، ساق',
      'چهارشنبه ۱۱ آذر',
      'Posterior-chain emphasis leg day.',
      'روز پا با تمرکز بر پشت پا و زنجیره خلفی.',
      [
        {
          id: 'd4_e1',
          key: 'standing_single_leg_curl',
          name: 'Standing Single-Leg Curl',
          nameFa: 'پشت پا تک‌پا ایستاده',
          muscleGroup: 'Legs',
          loadType: 'total',
          groupType: 'straight',
          targetSets: 4,
          targetReps: '10–12',
          defaultWeights: [15, 15, 15, 15],
          notes: 'Done standing on the leg extension machine at 15 kg',
          notesFa: 'با دستگاه جلو پا به‌صورت ایستاده ۱۵ کیلو',
        },
        {
          id: 'd4_e2',
          key: 'hack_squat_lying_curl',
          name: 'Hack Squat + Lying Leg Curl',
          nameFa: 'هاگ پا ایستاده و پشت پا درازکش',
          muscleGroup: 'Legs',
          loadType: 'total',
          groupType: 'superset',
          targetSets: 4,
          targetReps: '10–12',
          defaultWeights: [35, 35, 35, 35],
          notes: 'Hack 35 kg + Lying curl 2×25 kg & 2×30 kg',
          notesFa: 'هاگ ۳۵ کیلو + پشت پا دو ست ۲۵ و دو ست ۳۰ کیلو',
        },
        {
          id: 'd4_e3',
          key: 'standing_barbell_leg_curl',
          name: 'Standing Barbell Hamstring',
          nameFa: 'هالتر پشت پا',
          muscleGroup: 'Legs',
          loadType: 'per_side',
          groupType: 'straight',
          targetSets: 4,
          targetReps: '10–12',
          defaultWeights: [5, 5, 5, 5],
          notes: '5 kg per side',
          notesFa: 'هر طرف ۵ کیلو',
        },
        {
          id: 'd4_e4',
          key: 'smith_lunges',
          name: 'Smith Machine Lunges (Empty Bar)',
          nameFa: 'لانچ با اسمیت خالی',
          muscleGroup: 'Legs',
          loadType: 'bodyweight',
          groupType: 'straight',
          targetSets: 4,
          targetReps: '10–12',
          defaultWeights: [0, 0, 0, 0],
          notes: 'Empty Smith bar for all 4 sets',
          notesFa: 'هر ۴ ست با اسمیت خالی',
        },
        {
          id: 'd4_e5',
          key: 'leg_extension',
          name: 'Leg Extension Machine',
          nameFa: 'جلو پا دستگاه',
          muscleGroup: 'Legs',
          loadType: 'total',
          groupType: 'superset',
          targetSets: 4,
          targetReps: '10',
          defaultWeights: [20, 20, 20, 20],
          notes: 'Paired after sit-to-stand machine: 4 × 10 reps at 20 kg',
          notesFa: 'بعد از دستگاه نشستن ایستاده، ۴ ست ۱۰ تایی ۲۰ کیلو',
        },
        {
          id: 'd4_e6',
          key: 'landmine_inner_thigh',
          name: 'Landmine Barbell Inner Thigh',
          nameFa: 'داخل پا لندماین هالتر',
          muscleGroup: 'Legs',
          loadType: 'total',
          groupType: 'straight',
          targetSets: 4,
          targetReps: '12',
          defaultWeights: [5, 5, 5, 5],
          notes: 'Long barbell + 5 kg plate',
          notesFa: 'با هالتر بلند و یک وزنه ۵ کیلویی',
        },
        {
          id: 'd4_e7',
          key: 'seated_calf_raise',
          name: 'Seated Calf Raise',
          nameFa: 'ساق پا',
          muscleGroup: 'Calves',
          loadType: 'total',
          groupType: 'straight',
          targetSets: 4,
          targetReps: '12',
          defaultWeights: [10, 10, 10, 10],
          notes: '4 sets × 12 reps at 10 kg',
          notesFa: '۴ ست ۱۲ تایی با ۱۰ کیلو',
        },
      ]
    ),
    base(
      'routine_day_5',
      5,
      'Day 5 — Chest & Shoulders',
      'روز پنجم: سینه و سرشانه',
      'Chest, Anterior & Lateral Delts',
      'سینه، سرشانه قدامی و جانبی',
      'شنبه ۱۴ آذر',
      'Watch shoulder press load — 10 kg/side felt stubbornly heavy.',
      'مراقب وزنه سرشانه باشید؛ هر طرف ۱۰ کیلو زیادی سنگین بود.',
      [
        {
          id: 'd5_e1',
          key: 'machine_chest_press',
          name: 'Machine Chest Press',
          nameFa: 'پرس سینه دستگاه',
          muscleGroup: 'Chest',
          loadType: 'per_side',
          groupType: 'straight',
          targetSets: 4,
          targetReps: '10',
          defaultWeights: [15, 15, 15, 10],
          notes: '3 sets 15 kg/side + last set 10 reps at 10 kg/side',
          notesFa: 'سه ست ۱۵ هر طرف و ست آخر ۱۰ تا با ۱۰ کیلو',
        },
        {
          id: 'd5_e2',
          key: 'db_fly_low_cable_cross',
          name: 'DB Chest Fly + Low Cable Cross',
          nameFa: 'قفسه سینه دمبل و کراس از پایین',
          muscleGroup: 'Chest',
          loadType: 'per_side',
          groupType: 'superset',
          targetSets: 4,
          targetReps: '12',
          defaultWeights: [12.5, 12.5, 12.5, 12.5],
          notes: '12.5 kg DB fly + 10 kg/side low cable crossover',
          notesFa: 'قفسه سینه دمبل ۱۲.۵ + کراس از پایین هر طرف ۱۰ کیلو',
        },
        {
          id: 'd5_e3',
          key: 'incline_rotational_db_press',
          name: 'Incline Rotational DB Press',
          nameFa: 'بالاسینه دمبل چرخشی',
          muscleGroup: 'Chest',
          loadType: 'per_side',
          groupType: 'drop',
          targetSets: 5,
          targetReps: '10 / 6',
          defaultWeights: [15, 15, 15, 12.5, 12.5],
          notes: '15 kg working sets + 2 light 12.5 kg sets (missed 10 on last, got 6)',
          notesFa: '۱۵ کیلو + دو ست سبک آخر ۱۲.۵ (ست آخر ۱۰ تا نشد، ۶ تا شد)',
        },
        {
          id: 'd5_e4',
          key: 'decline_machine_high_cross',
          name: 'Decline Machine + High Cable Cross',
          nameFa: 'زیرسینه دستگاه و کراس از بالا',
          muscleGroup: 'Chest',
          loadType: 'per_side',
          groupType: 'superset',
          targetSets: 3,
          targetReps: '12',
          defaultWeights: [10, 15, 15],
          notes: 'Decline machine 10 kg/side + high cable cross 10 / 15 / 15 kg/side',
          notesFa: 'زیرسینه دستگاه هر طرف ۱۰ + کراس از بالا ۱۰ / ۱۵ / ۱۵',
        },
        {
          id: 'd5_e5',
          key: 'smith_front_shoulder_press',
          name: 'Smith Front Shoulder Press',
          nameFa: 'سرشانه هالتر جلو اسمیت',
          muscleGroup: 'Shoulders',
          loadType: 'per_side',
          groupType: 'drop',
          targetSets: 5,
          targetReps: '8 / 10 / 6+10',
          defaultWeights: [10, 7.5, 7.5, 7.5, 5],
          notes: 'Went stubbornly heavy on 10 kg/side; 5 kg/side felt hard by the end.',
          notesFa: 'یکم سنگین زدم الکی و لجبازانه؛ ۵ کیلو تازه آخرها سخت بود!',
        },
        {
          id: 'd5_e6',
          key: 'parallel_arnold_db_press',
          name: 'Parallel Arnold DB Press',
          nameFa: 'دمبل آرنولدی جفت موازی',
          muscleGroup: 'Shoulders',
          loadType: 'per_side',
          groupType: 'drop',
          targetSets: 5,
          targetReps: '10 / 8',
          defaultWeights: [10, 10, 7.5, 7.5, 10],
          notes: '10 kg/side was heavy; missed 12 reps on light 7.5 kg (got 8).',
          notesFa: '۱۰ کیلو سنگین بود؛ ست سبک ۷.۵ کیلو ۱۲ تا نشد و ۸ تا شد.',
        },
        {
          id: 'd5_e7',
          key: 'bent_over_raise_lateral_raise',
          name: 'Bent-Over Raise + Lateral Raise',
          nameFa: 'سرشانه خم و نشر جانب دمبل',
          muscleGroup: 'Shoulders',
          loadType: 'per_side',
          groupType: 'superset',
          targetSets: 5,
          targetReps: '12',
          defaultWeights: [10, 7.5, 7.5, 7.5, 7.5],
          notes: 'Set 1: 10 kg bent + 7.5 kg lateral; next 4 sets both 7.5 kg',
          notesFa: 'ست اول ۱۰ و ۷.۵؛ چهار ست بعدی هر دو ۷.۵ کیلو',
        },
      ]
    ),
    base(
      'routine_day_6',
      6,
      'Day 6 — Back & Triceps',
      'روز ششم: زیربغل و پشت بازو',
      'Lats, Upper Back, Triceps',
      'زیربغل، پشت بالا، پشت بازو',
      '۱۷ آذر',
      'Finish with tricep dip drop sets (10 → 5 → 0 kg).',
      'پایان تمرین با دراپ ست پشت بازو دیپ (۱۰ به ۵ به خالی).',
      [
        {
          id: 'd6_e1',
          key: 'cable_pullover',
          name: 'Cable Pullover',
          nameFa: 'پلاور سیم‌کش',
          muscleGroup: 'Back',
          loadType: 'total',
          groupType: 'drop',
          targetSets: 4,
          targetReps: '12',
          defaultWeights: [35, 35, 25, 25],
          notes: '35 kg working, last 2 light sets 25 kg',
          notesFa: '۳۵ کیلو، دو ست آخر سبک با ۲۵ کیلو',
        },
        {
          id: 'd6_e2',
          key: 'seated_row_wide_lat_pulldown',
          name: 'Seated Row + Wide Lat Pulldown',
          nameFa: 'قایقی و لت دست باز',
          muscleGroup: 'Back',
          loadType: 'total',
          groupType: 'superset',
          targetSets: 4,
          targetReps: '10–12',
          defaultWeights: [40, 40, 40, 40],
          notes: 'Row 40 kg + Wide lat pulldown 35 kg',
          notesFa: 'قایقی ۴۰ کیلو و لت دست باز ۳۵ کیلو',
        },
        {
          id: 'd6_e3',
          key: 'bent_over_barbell_row',
          name: 'Bent-Over Barbell Row',
          nameFa: 'هالتر خم',
          muscleGroup: 'Back',
          loadType: 'per_side',
          groupType: 'drop',
          targetSets: 4,
          targetReps: '10',
          defaultWeights: [10, 10, 5, 5],
          notes: '10 kg/side, last 2 sets × 10 reps at 5 kg/side',
          notesFa: 'هر طرف ۱۰ کیلو، دو ست آخر ۱۰ تایی با ۵ کیلو',
        },
        {
          id: 'd6_e4',
          key: 'seated_h_machine_row',
          name: 'Seated H-Row Machine',
          nameFa: 'اچ دستگاه نشسته',
          muscleGroup: 'Back',
          loadType: 'per_side',
          groupType: 'drop',
          targetSets: 5,
          targetReps: '10 / 6+15',
          defaultWeights: [20, 20, 20, 25, 20],
          notes: '20 kg/side; last 2 sets: 6 reps 25 kg/side + 15 reps 20 kg/side',
          notesFa: 'هر طرف ۲۰ کیلو؛ دو ست آخر ۶×۲۵ و ۱۵×۲۰ هر طرف',
        },
        {
          id: 'd6_e5',
          key: 'single_arm_hammer_tricep',
          name: 'Single-Arm Hammer Tricep Ext',
          nameFa: 'پشت بازو چکشی تک‌دست',
          muscleGroup: 'Arms',
          loadType: 'per_side',
          groupType: 'straight',
          targetSets: 4,
          targetReps: '10 / 6',
          defaultWeights: [7.5, 7.5, 7.5, 10],
          notes: 'Normal sets 7.5 kg, final 6-rep set 10 kg',
          notesFa: 'ست‌های عادی ۷.۵ کیلو و ست آخر ۶ تایی با ۱۰ کیلو',
        },
        {
          id: 'd6_e6',
          key: 'lying_barbell_skullcrusher',
          name: 'Lying Barbell Skullcrusher',
          nameFa: 'هالتر خوابیده پشت بازو',
          muscleGroup: 'Arms',
          loadType: 'per_side',
          groupType: 'straight',
          targetSets: 4,
          targetReps: '10–12',
          defaultWeights: [7.5, 7.5, 5, 5],
          notes: 'Normal grip 7.5 kg/side; 2 reverse-grip sets 5 kg/side',
          notesFa: 'دست عادی ۷.۵ و دو ست دست برعکس ۵ هر طرف',
        },
        {
          id: 'd6_e7',
          key: 'tricep_dip_drop_set',
          name: 'Tricep Dip (Drop Set)',
          nameFa: 'پشت بازو دیپ (دراپ ست)',
          muscleGroup: 'Arms',
          loadType: 'total',
          groupType: 'drop',
          targetSets: 4,
          targetReps: '6+6+6',
          defaultWeights: [10, 5, 0, 0],
          notes: '4 drop rounds: 6 reps each at 10 → 5 → bodyweight. Couldn’t raise reps yet.',
          notesFa: '۴ ست دراپ: هر کدام ۶ تکرار ۱۰، ۵ و خالی. تعداد زیاد نشد.',
        },
      ]
    ),
  ];
}

function makeSet(
  id: string,
  weight: number,
  reps: number,
  rir: number | null,
  tag: SessionExercise['sets'][number]['tag'] = 'normal',
  note?: string
) {
  return { id, weight, reps, rir, completed: true, tag, ...(note ? { note } : {}) };
}

export function buildStarterSessionsAndLogs(userId: string): {
  sessions: WorkoutSession[];
  exerciseLogs: ExerciseLog[];
} {
  const now = Date.now();
  const rawSessions: Array<{
    id: string;
    routineId: string;
    routineTitle: string;
    routineTitleFa: string;
    dateStr: string;
    dateLabel: string;
    feeling: WorkoutSession['feeling'];
    notes: string;
    notesFa: string;
    durationSec: number;
    exercises: SessionExercise[];
  }> = [
    {
      id: 'session_init_d1',
      routineId: 'routine_day_1',
      routineTitle: 'Day 1 — Legs',
      routineTitleFa: 'روز اول: پا',
      dateStr: '2026-11-23',
      dateLabel: '۲ آذر',
      feeling: 'hard',
      notes: 'Leg press pyramid topped at 60 kg, then slow 10 kg extensions. Lying curl supersets 25 to 15 kg.',
      notesFa: 'پرس پا هرمی تا ۶۰ کیلو رفت و جلو پا آرام ۱۰ کیلو بود. پشت پا خوابیده سوپر ۲۵ به ۱۵.',
      durationSec: 4100,
      exercises: [
        {
          id: 's1_e1',
          key: 'leg_press',
          name: 'Leg Press',
          nameFa: 'پرس پا',
          muscleGroup: 'Legs',
          loadType: 'total',
          groupType: 'straight',
          notes: '6-set pyramid: 30-40-50-55-60-30 kg',
          notesFa: '۶ ست هرمی: ۳۰-۴۰-۵۰-۵۵-۶۰-۳۰ کیلو',
          sets: [
            makeSet('s1e1_1', 30, 12, 3, 'warmup'),
            makeSet('s1e1_2', 40, 12, 2, 'normal'),
            makeSet('s1e1_3', 50, 10, 2, 'normal'),
            makeSet('s1e1_4', 55, 10, 1, 'heavy'),
            makeSet('s1e1_5', 60, 8, 1, 'heavy'),
            makeSet('s1e1_6', 30, 15, 2, 'light'),
          ],
        },
        {
          id: 's1_e2',
          key: 'smith_squat_db_inner_thigh',
          name: 'Smith Squat + DB Inner Thigh',
          nameFa: 'اسکات اسمیت و داخل پا با دمبل',
          muscleGroup: 'Legs',
          loadType: 'total',
          groupType: 'superset',
          notes: '30 kg squat paired with 20 kg DB inner thigh',
          notesFa: '۳۰ اسکات، ۲۰ داخل پا با دمبل',
          sets: [
            makeSet('s1e2_1', 30, 10, 2),
            makeSet('s1e2_2', 30, 10, 2),
            makeSet('s1e2_3', 30, 10, 1),
            makeSet('s1e2_4', 30, 10, 1),
          ],
        },
        {
          id: 's1_e3',
          key: 'leg_extension',
          name: 'Leg Extension Machine',
          nameFa: 'جلو پا دستگاه',
          muscleGroup: 'Legs',
          loadType: 'total',
          groupType: 'straight',
          notes: '7 slow sets × 10 reps at 10 kg',
          notesFa: '۷ ست آرام، ۱۰ تکرار ۱۰ کیلویی',
          sets: [1, 2, 3, 4, 5, 6, 7].map((i) => makeSet(`s1e3_${i}`, 10, 10, i > 5 ? 1 : 2)),
        },
        {
          id: 's1_e4',
          key: 'lunges',
          name: 'Lunges',
          nameFa: 'لانچ پا',
          muscleGroup: 'Legs',
          loadType: 'per_side',
          groupType: 'straight',
          notes: '7.5 kg per side',
          notesFa: 'هر طرف ۷.۵ کیلویی',
          sets: [1, 2, 3, 4].map((i) => makeSet(`s1e4_${i}`, 7.5, 10, 2)),
        },
        {
          id: 's1_e5',
          key: 'lying_leg_curl',
          name: 'Lying Leg Curl Machine',
          nameFa: 'پشت پا ماشین خوابیده',
          muscleGroup: 'Legs',
          loadType: 'total',
          groupType: 'drop',
          notes: '3 sets 20 kg + 2 supersets 6×25 & 12×15',
          notesFa: '۳ ست ۲۰ کیلو + ۲ ست سوپر ۶×۲۵ و ۱۲×۱۵',
          sets: [
            makeSet('s1e5_1', 20, 12, 2),
            makeSet('s1e5_2', 20, 12, 1),
            makeSet('s1e5_3', 20, 10, 1),
            makeSet('s1e5_4', 25, 6, 0, 'heavy'),
            makeSet('s1e5_5', 15, 12, 1, 'drop'),
            makeSet('s1e5_6', 25, 6, 0, 'heavy'),
            makeSet('s1e5_7', 15, 12, 0, 'drop'),
          ],
        },
        {
          id: 's1_e6',
          key: 'standing_barbell_leg_curl',
          name: 'Standing Barbell Hamstring',
          nameFa: 'پشت پا هالتر ایستاده',
          muscleGroup: 'Legs',
          loadType: 'per_side',
          groupType: 'straight',
          notes: '5 kg per side',
          notesFa: 'هر طرف ۵ کیلو',
          sets: [1, 2, 3, 4].map((i) => makeSet(`s1e6_${i}`, 5, 12, 2)),
        },
        {
          id: 's1_e7',
          key: 'hip_thrust',
          name: 'Hip Thrust',
          nameFa: 'هیپ تراست',
          muscleGroup: 'Glutes',
          loadType: 'total',
          groupType: 'straight',
          notes: 'First set 15 kg, remaining sets 10 kg',
          notesFa: 'یک ست ۱۵ کیلو بقیه ۱۰ کیلویی',
          sets: [
            makeSet('s1e7_1', 15, 15, 1, 'heavy'),
            makeSet('s1e7_2', 10, 15, 2),
            makeSet('s1e7_3', 10, 15, 2),
            makeSet('s1e7_4', 10, 15, 2),
          ],
        },
        {
          id: 's1_e8',
          key: 'seated_calf_raise',
          name: 'Seated Calf Raise',
          nameFa: 'ساق پا نشسته',
          muscleGroup: 'Calves',
          loadType: 'total',
          groupType: 'straight',
          notes: 'Seated with 10 kg',
          notesFa: 'نشسته با وزنه ۱۰ کیلویی',
          sets: [1, 2, 3, 4].map((i) => makeSet(`s1e8_${i}`, 10, 15, 2)),
        },
      ],
    },
    {
      id: 'session_init_d2',
      routineId: 'routine_day_2',
      routineTitle: 'Day 2 — Back, Shoulders & Chest',
      routineTitleFa: 'روز دوم: پشت، سرشانه و سینه',
      dateStr: '2026-11-28',
      dateLabel: 'شنبه ۷ آذر',
      feeling: 'moderate',
      notes: 'Last 2 shrug sets were behind-the-back. Swapped low cable cross for 7.5 kg DB fly.',
      notesFa: 'دو ست آخر شراگز از پشت بود. کراس سیم‌کش با دمبل ۷.۵ و فلای جایگزین شد.',
      durationSec: 3900,
      exercises: [
        {
          id: 's2_e1',
          key: 'front_raise',
          name: 'DB Front Raise (Rotational Finish)',
          nameFa: 'نشر روبرو دمبل',
          muscleGroup: 'Shoulders',
          loadType: 'per_side',
          groupType: 'straight',
          notes: 'Last set rotational with both hands at 7.5 kg',
          notesFa: 'ست آخر چرخشی هر دو دست ۷.۵ کیلو',
          sets: [1, 2, 3, 4].map((i) => makeSet(`s2e1_${i}`, 7.5, 12, 2)),
        },
        {
          id: 's2_e2',
          key: 'bent_cable_cross_rear_fly',
          name: 'Bent Cable Cross + Rear Delt Fly',
          nameFa: 'خم سیم‌کش ضربدری و ری فلای پشت',
          muscleGroup: 'Back',
          loadType: 'total',
          groupType: 'superset',
          notes: 'Cable 5 kg/side + rear fly 30 kg',
          notesFa: 'سیم‌کش هر سمت ۵ کیلو + ری فلای پشت ۳۰ کیلویی',
          sets: [1, 2, 3, 4].map((i) => makeSet(`s2e2_${i}`, 30, 12, 2)),
        },
        {
          id: 's2_e3',
          key: 'rotational_db_shoulder_press',
          name: 'Rotational DB Press (Parallel Last)',
          nameFa: 'دمبل پرسی چرخشی',
          muscleGroup: 'Shoulders',
          loadType: 'per_side',
          groupType: 'drop',
          notes: 'Heavy 10 kg, light finish 7.5 kg',
          notesFa: 'سنگین ۱۰ و سبک آخرش ۷.۵ کیلویی',
          sets: [
            makeSet('s2e3_1', 10, 10, 1, 'heavy'),
            makeSet('s2e3_2', 10, 10, 1, 'heavy'),
            makeSet('s2e3_3', 10, 8, 0, 'heavy'),
            makeSet('s2e3_4', 7.5, 12, 1, 'drop'),
          ],
        },
        {
          id: 's2_e4',
          key: 'shrugs',
          name: 'Shrugs (Front & Behind Back)',
          nameFa: 'شراگز جلو و پشت',
          muscleGroup: 'Shoulders',
          loadType: 'per_side',
          groupType: 'straight',
          notes: 'Last 2 sets behind the back',
          notesFa: 'دو ست آخر شراگز پشت داشت',
          sets: [
            makeSet('s2e4_1', 25, 12, 2),
            makeSet('s2e4_2', 30, 10, 1, 'heavy'),
            makeSet('s2e4_3', 25, 12, 1),
            makeSet('s2e4_4', 20, 15, 2, 'light'),
          ],
        },
        {
          id: 's2_e5',
          key: 'incline_parallel_db_press',
          name: 'Incline Parallel DB Press',
          nameFa: 'بالاسینه دمبل جفت موازی',
          muscleGroup: 'Chest',
          loadType: 'per_side',
          groupType: 'drop',
          notes: '3 sets 15 kg + 2 drop sets 12×15 & 6×12.5',
          notesFa: 'سه ست ۱۵ کیلویی + دو ست آخر ۱۲×۱۵ و ۶×۱۲.۵',
          sets: [
            makeSet('s2e5_1', 15, 12, 2),
            makeSet('s2e5_2', 15, 12, 1),
            makeSet('s2e5_3', 15, 10, 1),
            makeSet('s2e5_4', 15, 12, 0, 'heavy'),
            makeSet('s2e5_5', 12.5, 6, 0, 'drop'),
          ],
        },
        {
          id: 's2_e6',
          key: 'flat_db_press_pushup',
          name: 'Flat DB Press + Push-ups',
          nameFa: 'پرس سینه خوابیده و شنا سوئدی',
          muscleGroup: 'Chest',
          loadType: 'per_side',
          groupType: 'superset',
          notes: '12.5 kg DBs × 10 reps each',
          notesFa: 'دمبل ۱۲.۵ هر کدام ۱۰ تکرار',
          sets: [1, 2, 3].map((i) => makeSet(`s2e6_${i}`, 12.5, 10, 1)),
        },
        {
          id: 's2_e7',
          key: 'db_low_cross_fly',
          name: 'Low DB Crossover & Fly',
          nameFa: 'کراس از پایین و فلای با دمبل',
          muscleGroup: 'Chest',
          loadType: 'per_side',
          groupType: 'straight',
          notes: 'Used 7.5 kg DBs instead of cable crossover',
          notesFa: 'به‌جای سیم‌کش با دمبل ۷.۵ انجام شد',
          sets: [1, 2, 3].map((i) => makeSet(`s2e7_${i}`, 7.5, 12, 2)),
        },
      ],
    },
    {
      id: 'session_init_d3',
      routineId: 'routine_day_3',
      routineTitle: 'Day 3 — Back & Biceps',
      routineTitleFa: 'روز سوم: زیربغل و جلوبازو',
      dateStr: '2026-11-30',
      dateLabel: '۹ آذر',
      feeling: 'moderate',
      notes: 'Solid pull session. 20 kg DB rows felt steady across every set.',
      notesFa: 'جلسه کششی خوبی بود. زیربغل دمبل ۲۰ کیلو در همه ست‌ها پایدار بود.',
      durationSec: 3600,
      exercises: [
        {
          id: 's3_e1',
          key: 'single_arm_db_row',
          name: 'Single-Arm DB Row',
          nameFa: 'زیربغل دمبل تک خم',
          muscleGroup: 'Back',
          loadType: 'per_side',
          groupType: 'straight',
          notes: 'All sets at 20 kg',
          notesFa: 'همه ست‌ها ۲۰ کیلویی',
          sets: [1, 2, 3, 4].map((i) => makeSet(`s3e1_${i}`, 20, 10, 2)),
        },
        {
          id: 's3_e2',
          key: 'seated_row_assisted_pullup',
          name: 'Seated Cable Row + Assisted Pull-up',
          nameFa: 'قایقی و بارفیکس کمکی',
          muscleGroup: 'Back',
          loadType: 'total',
          groupType: 'superset',
          notes: 'Row 45 kg, assisted pull-up 65 kg',
          notesFa: 'قایقی ۴۵ کیلو، بارفیکس کمکی ۶۵ کیلو',
          sets: [1, 2, 3, 4].map((i) => makeSet(`s3e2_${i}`, 45, 10, 2)),
        },
        {
          id: 's3_e3',
          key: 'half_deadlift_shoulder_roll',
          name: 'Half Deadlift + Shoulder Roll Back',
          nameFa: 'لیفت نیمه با سرشانه به عقب',
          muscleGroup: 'Back',
          loadType: 'per_side',
          groupType: 'drop',
          notes: 'Final set 20 reps at 5 kg per side',
          notesFa: 'ست آخر ۲۰ تایی هر طرف ۵ کیلو',
          sets: [
            makeSet('s3e3_1', 10, 10, 1, 'heavy'),
            makeSet('s3e3_2', 10, 10, 1, 'heavy'),
            makeSet('s3e3_3', 10, 10, 1, 'heavy'),
            makeSet('s3e3_4', 5, 20, 1, 'light'),
          ],
        },
        {
          id: 's3_e4',
          key: 'cable_standing_curl_db_curl',
          name: 'Cable Curl + DB Curl (Tri-set)',
          nameFa: 'سیم‌کش جلوبازو ایستاده و دمبل',
          muscleGroup: 'Arms',
          loadType: 'total',
          groupType: 'triset',
          notes: '4 sets × 6 reps tri-set with 10 kg DBs per side',
          notesFa: '۴ ست ۶ تکرار سه‌حرکتی، دمبل ۱۰ هر طرف',
          sets: [
            makeSet('s3e4_1', 20, 6, 2),
            makeSet('s3e4_2', 25, 6, 1, 'heavy'),
            makeSet('s3e4_3', 25, 6, 1, 'heavy'),
            makeSet('s3e4_4', 25, 6, 0, 'heavy'),
          ],
        },
        {
          id: 's3_e5',
          key: 'barbell_curl_figure_cable',
          name: 'Barbell Curl + Cable Figure Curl',
          nameFa: 'هالتر ایستاده و سیم‌کش فیگوری',
          muscleGroup: 'Arms',
          loadType: 'per_side',
          groupType: 'superset',
          notes: 'Barbell 5 kg/side; figure cable 5 / 10 / 5 kg/side',
          notesFa: 'هالتر ۵ هر طرف؛ فیگوری ۵ / ۱۰ / ۵',
          sets: [
            makeSet('s3e5_1', 5, 12, 2),
            makeSet('s3e5_2', 10, 12, 1, 'heavy'),
            makeSet('s3e5_3', 5, 12, 1),
          ],
        },
      ],
    },
    {
      id: 'session_init_d4',
      routineId: 'routine_day_4',
      routineTitle: 'Day 4 — Legs & Posterior',
      routineTitleFa: 'روز چهارم: پا و پشت پا',
      dateStr: '2026-12-02',
      dateLabel: 'چهارشنبه ۱۱ آذر',
      feeling: 'hard',
      notes: 'Leg extensions doubled to 20 kg compared to Day 1 (10 kg). Empty Smith bar lunges.',
      notesFa: 'جلو پا دستگاه نسبت به روز اول دو برابر شد و به ۲۰ کیلو رسید. لانچ با اسمیت خالی.',
      durationSec: 4000,
      exercises: [
        {
          id: 's4_e1',
          key: 'standing_single_leg_curl',
          name: 'Standing Single-Leg Curl',
          nameFa: 'پشت پا تک‌پا ایستاده',
          muscleGroup: 'Legs',
          loadType: 'total',
          groupType: 'straight',
          notes: 'Done on leg extension machine at 15 kg',
          notesFa: 'با دستگاه جلو پا ۱۵ کیلویی',
          sets: [1, 2, 3, 4].map((i) => makeSet(`s4e1_${i}`, 15, 10, 2)),
        },
        {
          id: 's4_e2',
          key: 'hack_squat_lying_curl',
          name: 'Hack Squat + Lying Leg Curl',
          nameFa: 'هاگ پا ایستاده و پشت پا درازکش',
          muscleGroup: 'Legs',
          loadType: 'total',
          groupType: 'superset',
          notes: 'Hack 35 kg + lying curl 2×25 & 2×30 kg',
          notesFa: 'هاگ ۳۵ کیلو + پشت پا دو ست ۲۵ و دو ست ۳۰',
          sets: [1, 2, 3, 4].map((i) => makeSet(`s4e2_${i}`, 35, 10, i > 2 ? 1 : 2)),
        },
        {
          id: 's4_e3',
          key: 'standing_barbell_leg_curl',
          name: 'Standing Barbell Hamstring',
          nameFa: 'هالتر پشت پا',
          muscleGroup: 'Legs',
          loadType: 'per_side',
          groupType: 'straight',
          notes: '5 kg per side',
          notesFa: 'هر طرف ۵ کیلو',
          sets: [1, 2, 3, 4].map((i) => makeSet(`s4e3_${i}`, 5, 12, 2)),
        },
        {
          id: 's4_e4',
          key: 'smith_lunges',
          name: 'Smith Machine Lunges (Empty Bar)',
          nameFa: 'لانچ با اسمیت خالی',
          muscleGroup: 'Legs',
          loadType: 'bodyweight',
          groupType: 'straight',
          notes: '4 sets with empty Smith bar',
          notesFa: 'چهار ست با اسمیت خالی',
          sets: [1, 2, 3, 4].map((i) => makeSet(`s4e4_${i}`, 0, 12, 2)),
        },
        {
          id: 's4_e5',
          key: 'leg_extension',
          name: 'Leg Extension Machine',
          nameFa: 'جلو پا دستگاه',
          muscleGroup: 'Legs',
          loadType: 'total',
          groupType: 'superset',
          notes: 'After sit-to-stand machine: 4 × 10 reps at 20 kg',
          notesFa: 'بعد دستگاه نشستن ایستاده، ۴ ست ۱۰ تایی ۲۰ کیلویی',
          sets: [1, 2, 3, 4].map((i) => makeSet(`s4e5_${i}`, 20, 10, 1)),
        },
        {
          id: 's4_e6',
          key: 'landmine_inner_thigh',
          name: 'Landmine Barbell Inner Thigh',
          nameFa: 'داخل پا لندماین هالتر',
          muscleGroup: 'Legs',
          loadType: 'total',
          groupType: 'straight',
          notes: 'Long barbell + 5 kg plate',
          notesFa: 'با هالتر بلند و یک وزنه ۵ کیلویی',
          sets: [1, 2, 3, 4].map((i) => makeSet(`s4e6_${i}`, 5, 12, 2)),
        },
        {
          id: 's4_e7',
          key: 'seated_calf_raise',
          name: 'Seated Calf Raise',
          nameFa: 'ساق پا',
          muscleGroup: 'Calves',
          loadType: 'total',
          groupType: 'straight',
          notes: '4 sets × 12 reps at 10 kg',
          notesFa: '۴ ست ۱۲ تایی ۱۰ کیلویی',
          sets: [1, 2, 3, 4].map((i) => makeSet(`s4e7_${i}`, 10, 12, 2)),
        },
      ],
    },
    {
      id: 'session_init_d5',
      routineId: 'routine_day_5',
      routineTitle: 'Day 5 — Chest & Shoulders',
      routineTitleFa: 'روز پنجم: سینه و سرشانه',
      dateStr: '2026-12-05',
      dateLabel: 'شنبه ۱۴ آذر',
      feeling: 'max',
      notes: 'Pushed shoulder press stubbornly heavy. Missed target reps on final light incline DB (6) and Arnold press (8 instead of 12).',
      notesFa: 'سرشانه را الکی و لجبازانه سنگین زدم. در ست سبک بالاسینه ۶ تا و آرنولدی ۸ تا به جای ۱۲ تا زدم.',
      durationSec: 4400,
      exercises: [
        {
          id: 's5_e1',
          key: 'machine_chest_press',
          name: 'Machine Chest Press',
          nameFa: 'پرس سینه دستگاه',
          muscleGroup: 'Chest',
          loadType: 'per_side',
          groupType: 'straight',
          notes: '3 sets 15 kg/side + last set 10 reps at 10 kg/side',
          notesFa: 'سه ست ۱۵ هر طرف و ست آخر ۱۰ تا با ۱۰',
          sets: [
            makeSet('s5e1_1', 15, 10, 2),
            makeSet('s5e1_2', 15, 10, 1),
            makeSet('s5e1_3', 15, 10, 1),
            makeSet('s5e1_4', 10, 10, 2, 'light'),
          ],
        },
        {
          id: 's5_e2',
          key: 'db_fly_low_cable_cross',
          name: 'DB Chest Fly + Low Cable Cross',
          nameFa: 'قفسه سینه دمبل و کراس از پایین',
          muscleGroup: 'Chest',
          loadType: 'per_side',
          groupType: 'superset',
          notes: '12.5 kg DB + 10 kg/side low cable crossover',
          notesFa: 'دمبل ۱۲.۵ + کراس از پایین هر طرف ۱۰ کیلو',
          sets: [1, 2, 3, 4].map((i) => makeSet(`s5e2_${i}`, 12.5, 12, 1)),
        },
        {
          id: 's5_e3',
          key: 'incline_rotational_db_press',
          name: 'Incline Rotational DB Press',
          nameFa: 'بالاسینه دمبل چرخشی',
          muscleGroup: 'Chest',
          loadType: 'per_side',
          groupType: 'drop',
          notes: 'Missed 10 reps on final light set (got 6).',
          notesFa: 'ست سبک آخری را نتوانستم ۱۰ تا بزنم، ۶ تا شد.',
          sets: [
            makeSet('s5e3_1', 15, 10, 1),
            makeSet('s5e3_2', 15, 10, 1),
            makeSet('s5e3_3', 15, 8, 0),
            makeSet('s5e3_4', 12.5, 10, 1, 'drop'),
            makeSet('s5e3_5', 12.5, 6, -1, 'drop', 'Missed 10-rep target'),
          ],
        },
        {
          id: 's5_e4',
          key: 'decline_machine_high_cross',
          name: 'Decline Machine + High Cable Cross',
          nameFa: 'زیرسینه دستگاه و کراس از بالا',
          muscleGroup: 'Chest',
          loadType: 'per_side',
          groupType: 'superset',
          notes: 'Decline machine 10 kg/side; high cross 10 / 15 / 15 kg/side',
          notesFa: 'زیرسینه دستگاه ۱۰ هر طرف؛ کراس از بالا ۱۰ / ۱۵ / ۱۵',
          sets: [
            makeSet('s5e4_1', 10, 12, 2),
            makeSet('s5e4_2', 15, 10, 1),
            makeSet('s5e4_3', 15, 10, 1),
          ],
        },
        {
          id: 's5_e5',
          key: 'smith_front_shoulder_press',
          name: 'Smith Front Shoulder Press',
          nameFa: 'سرشانه هالتر جلو اسمیت',
          muscleGroup: 'Shoulders',
          loadType: 'per_side',
          groupType: 'drop',
          notes: 'Went stubbornly heavy; 5 kg/side was just starting to feel hard at the end.',
          notesFa: 'یکم سنگین زدم الکی و لجبازانه! ۵ تازه آخرها سخت بود.',
          sets: [
            makeSet('s5e5_1', 10, 8, 0, 'heavy', 'Felt stubbornly heavy'),
            makeSet('s5e5_2', 7.5, 10, 1),
            makeSet('s5e5_3', 7.5, 10, 0),
            makeSet('s5e5_4', 7.5, 6, 0, 'heavy'),
            makeSet('s5e5_5', 5, 10, 1, 'drop'),
          ],
        },
        {
          id: 's5_e6',
          key: 'parallel_arnold_db_press',
          name: 'Parallel Arnold DB Press',
          nameFa: 'دمبل آرنولدی جفت موازی',
          muscleGroup: 'Shoulders',
          loadType: 'per_side',
          groupType: 'drop',
          notes: '10 kg/side felt heavy; final light 7.5 kg hit 8 instead of 12.',
          notesFa: '۱۰ کیلو سنگین بود! ۷.۵ سبک ۸ تا شد نه ۱۲ تا.',
          sets: [
            makeSet('s5e6_1', 10, 10, 0, 'heavy'),
            makeSet('s5e6_2', 10, 8, 0, 'heavy'),
            makeSet('s5e6_3', 7.5, 10, 1, 'light'),
            makeSet('s5e6_4', 7.5, 8, -1, 'drop'),
            makeSet('s5e6_5', 10, 6, 0, 'heavy'),
          ],
        },
        {
          id: 's5_e7',
          key: 'bent_over_raise_lateral_raise',
          name: 'Bent-Over Raise + Lateral Raise',
          nameFa: 'سرشانه خم و نشر جانب دمبل',
          muscleGroup: 'Shoulders',
          loadType: 'per_side',
          groupType: 'superset',
          notes: 'Set 1: 10 + 7.5 kg; next 4 sets both 7.5 kg',
          notesFa: 'ست اول ۱۰ + ۷.۵، ۴ ست بعدی هر دو ۷.۵',
          sets: [
            makeSet('s5e7_1', 10, 12, 1),
            makeSet('s5e7_2', 7.5, 12, 2),
            makeSet('s5e7_3', 7.5, 12, 1),
            makeSet('s5e7_4', 7.5, 12, 1),
            makeSet('s5e7_5', 7.5, 12, 0),
          ],
        },
      ],
    },
    {
      id: 'session_init_d6',
      routineId: 'routine_day_6',
      routineTitle: 'Day 6 — Back & Triceps',
      routineTitleFa: 'روز ششم: زیربغل و پشت بازو',
      dateStr: '2026-12-08',
      dateLabel: '۱۷ آذر',
      feeling: 'hard',
      notes: 'Good back volume. Tricep dip drop sets stayed at 6 reps each (10 to 5 to bodyweight).',
      notesFa: 'حجم پشت خوب بود. دراپ ست پشت بازو دیپ روی ۶ تکرار ماند (۱۰ به ۵ به خالی).',
      durationSec: 3850,
      exercises: [
        {
          id: 's6_e1',
          key: 'cable_pullover',
          name: 'Cable Pullover',
          nameFa: 'پلاور سیم‌کش',
          muscleGroup: 'Back',
          loadType: 'total',
          groupType: 'drop',
          notes: 'Last 2 light sets at 25 kg',
          notesFa: 'دو ست آخر سبکش با ۲۵ کیلو',
          sets: [
            makeSet('s6e1_1', 35, 12, 2),
            makeSet('s6e1_2', 35, 12, 1),
            makeSet('s6e1_3', 25, 15, 1, 'light'),
            makeSet('s6e1_4', 25, 15, 1, 'light'),
          ],
        },
        {
          id: 's6_e2',
          key: 'seated_row_wide_lat_pulldown',
          name: 'Seated Row + Wide Lat Pulldown',
          nameFa: 'قایقی و لت دست باز',
          muscleGroup: 'Back',
          loadType: 'total',
          groupType: 'superset',
          notes: 'Row 40 kg + wide lat pulldown 35 kg',
          notesFa: 'قایقی ۴۰ کیلو و لت ۳۵ کیلو',
          sets: [1, 2, 3, 4].map((i) => makeSet(`s6e2_${i}`, 40, 10, 2)),
        },
        {
          id: 's6_e3',
          key: 'bent_over_barbell_row',
          name: 'Bent-Over Barbell Row',
          nameFa: 'هالتر خم',
          muscleGroup: 'Back',
          loadType: 'per_side',
          groupType: 'drop',
          notes: 'Last 2 sets × 10 reps at 5 kg per side',
          notesFa: 'دو ست آخر ۱۰ تایی با ۵ کیلو',
          sets: [
            makeSet('s6e3_1', 10, 10, 1, 'heavy'),
            makeSet('s6e3_2', 10, 10, 1, 'heavy'),
            makeSet('s6e3_3', 5, 10, 2, 'light'),
            makeSet('s6e3_4', 5, 10, 2, 'light'),
          ],
        },
        {
          id: 's6_e4',
          key: 'seated_h_machine_row',
          name: 'Seated H-Row Machine',
          nameFa: 'اچ دستگاه نشسته',
          muscleGroup: 'Back',
          loadType: 'per_side',
          groupType: 'drop',
          notes: 'Last 2 sets: 6×25 & 15×20 per side',
          notesFa: 'دو ست آخر ۶×۲۵ و ۱۵×۲۰ هر طرف',
          sets: [
            makeSet('s6e4_1', 20, 12, 2),
            makeSet('s6e4_2', 20, 12, 1),
            makeSet('s6e4_3', 25, 6, 0, 'heavy'),
            makeSet('s6e4_4', 20, 15, 1, 'drop'),
          ],
        },
        {
          id: 's6_e5',
          key: 'single_arm_hammer_tricep',
          name: 'Single-Arm Hammer Tricep Ext',
          nameFa: 'پشت بازو چکشی تک‌دست',
          muscleGroup: 'Arms',
          loadType: 'per_side',
          groupType: 'straight',
          notes: 'Final 6-rep set at 10 kg',
          notesFa: 'ست آخر ۶ تایی با ۱۰ کیلو',
          sets: [
            makeSet('s6e5_1', 7.5, 10, 2),
            makeSet('s6e5_2', 7.5, 10, 1),
            makeSet('s6e5_3', 7.5, 10, 1),
            makeSet('s6e5_4', 10, 6, 0, 'heavy'),
          ],
        },
        {
          id: 's6_e6',
          key: 'lying_barbell_skullcrusher',
          name: 'Lying Barbell Skullcrusher',
          nameFa: 'هالتر خوابیده پشت بازو',
          muscleGroup: 'Arms',
          loadType: 'per_side',
          groupType: 'straight',
          notes: 'Normal grip 7.5 kg/side; 2 reverse sets 5 kg/side',
          notesFa: 'دست عادی ۷.۵ و دو ست دست برعکس ۵ هر طرف',
          sets: [
            makeSet('s6e6_1', 7.5, 10, 1),
            makeSet('s6e6_2', 7.5, 10, 1),
            makeSet('s6e6_3', 5, 12, 1, 'light'),
            makeSet('s6e6_4', 5, 12, 1, 'light'),
          ],
        },
        {
          id: 's6_e7',
          key: 'tricep_dip_drop_set',
          name: 'Tricep Dip (Drop Set)',
          nameFa: 'پشت بازو دیپ (دراپ ست)',
          muscleGroup: 'Arms',
          loadType: 'total',
          groupType: 'drop',
          notes: 'Could not increase rep count yet: 6 reps each at 10, 5, bodyweight.',
          notesFa: 'نتوانستم تعداد را زیاد کنم: هر کدام ۶ تکرار، ۱۰، ۵، خالی.',
          sets: [
            makeSet('s6e7_1', 10, 6, 0, 'heavy'),
            makeSet('s6e7_2', 5, 6, 0, 'drop'),
            makeSet('s6e7_3', 0, 6, -1, 'drop'),
          ],
        },
      ],
    },
  ];

  const sessions: WorkoutSession[] = [];
  const exerciseLogs: ExerciseLog[] = [];

  for (const rs of rawSessions) {
    const stats = computeSessionStats(rs.exercises);
    const session: WorkoutSession = {
      id: rs.id,
      userId,
      routineId: rs.routineId,
      routineTitle: rs.routineTitle,
      routineTitleFa: rs.routineTitleFa,
      dateStr: rs.dateStr,
      dateLabel: rs.dateLabel,
      isFinished: true,
      durationSec: rs.durationSec,
      totalVolume: stats.totalVolume,
      totalSets: stats.totalSets,
      completedSets: stats.completedSets,
      feeling: rs.feeling,
      notes: rs.notes,
      notesFa: rs.notesFa,
      exercises: rs.exercises,
      createdAtMs: now,
      updatedAtMs: now,
    };
    sessions.push(session);
    exerciseLogs.push(...buildExerciseLogsForSession(session));
  }

  return { sessions, exerciseLogs };
}

export function buildExerciseLogsForSession(session: WorkoutSession): ExerciseLog[] {
  const logs: ExerciseLog[] = [];
  for (const ex of session.exercises) {
    const doneSets = ex.sets.filter((s) => s.completed);
    if (doneSets.length === 0) continue;

    let bestWeight = 0;
    let bestReps = 0;
    let best1RM = 0;
    let totalVolume = 0;
    let rirSum = 0;
    let rirCount = 0;
    const mult = ex.loadType === 'per_side' ? 2 : 1;

    for (const s of doneSets) {
      const w = Math.max(0, Number(s.weight) || 0);
      const r = Math.max(0, Number(s.reps) || 0);
      totalVolume += w * r * mult;
      if (w > bestWeight || (w === bestWeight && r > bestReps)) {
        bestWeight = w;
        bestReps = r;
      }
      const est = estimate1RM(w, r);
      if (est > best1RM) best1RM = est;
      if (s.rir !== null && s.rir >= 0) {
        rirSum += s.rir;
        rirCount += 1;
      }
    }

    logs.push({
      id: `log_${session.id}_${ex.key}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120),
      userId: session.userId,
      sessionId: session.id,
      exerciseKey: ex.key,
      exerciseName: ex.name,
      exerciseNameFa: ex.nameFa,
      muscleGroup: ex.muscleGroup,
      loadType: ex.loadType,
      dateStr: session.dateStr,
      dateLabel: session.dateLabel,
      bestWeight: Math.round(bestWeight * 100) / 100,
      bestReps,
      estimated1RM: best1RM,
      totalVolume: Math.round(totalVolume),
      setCount: doneSets.length,
      avgRir: rirCount > 0 ? Math.round((rirSum / rirCount) * 10) / 10 : -1,
      note: (ex.notes || '').slice(0, 1000),
      noteFa: (ex.notesFa || '').slice(0, 1000),
      createdAtMs: session.createdAtMs,
    });
  }
  return logs;
}

export function buildStarterNotes(userId: string): TrainingNote[] {
  const now = Date.now();
  return [
    {
      id: 'note_raw_import',
      userId,
      title: 'Original Training Notes (6-Day Split)',
      titleFa: 'یادداشت‌های اصلی گوشی (برنامه ۶ روزه)',
      body: RAW_USER_NOTES_EN.slice(0, 5000),
      bodyFa: RAW_USER_NOTES_FA.slice(0, 5000),
      category: 'raw_import',
      linkedExercise: '',
      pinned: true,
      createdAtMs: now,
      updatedAtMs: now,
    },
    {
      id: 'note_shoulder_weight',
      userId,
      title: 'Smith Shoulder Press & Arnold DB Check',
      titleFa: 'بررسی وزنه سرشانه اسمیت و آرنولدی',
      body: '10 kg per side felt stubbornly heavy on both Smith Front Shoulder Press and Parallel Arnold DB Press. Stick with 5–7.5 kg per side until all sets hit clean 10–12 reps with 1–2 reps in reserve.',
      bodyFa: 'هر طرف ۱۰ کیلو در سرشانه اسمیت و آرنولدی زیادی سنگین بود. تا وقتی همه ست‌ها تمیز ۱۰ تا ۱۲ تکرار با ۱ تا ۲ تکرار ذخیره تمام نشوند، روی ۵ تا ۷.۵ کیلو بمانید.',
      category: 'weight_goal',
      linkedExercise: 'Smith Front Shoulder Press',
      pinned: true,
      createdAtMs: now,
      updatedAtMs: now,
    },
    {
      id: 'note_leg_ext_jump',
      userId,
      title: 'Leg Extension Weight Progression',
      titleFa: 'پیشرفت وزنه جلو پا دستگاه',
      body: 'Day 1 was 7 slow sets × 10 reps at 10 kg. By Day 4 it climbed to 4 × 10 reps at 20 kg after sit-to-stand machine.',
      bodyFa: 'روز اول ۷ ست آرام ۱۰ تایی با ۱۰ کیلو بود. روز چهارم بعد از دستگاه نشستن ایستاده به ۴ ست ۱۰ تایی با ۲۰ کیلو رسید.',
      category: 'form',
      linkedExercise: 'Leg Extension Machine',
      pinned: false,
      createdAtMs: now,
      updatedAtMs: now,
    },
  ];
}
