import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  buildExerciseLogsForSession,
  buildStarterNotes,
  buildStarterRoutines,
  buildStarterSessionsAndLogs,
} from './seedData';
import {
  clampNum,
  SCHEMA_LIMITS,
  truncateStr,
  type BodyProfile,
  type CustomExercise,
  type ExerciseLog,
  type Routine,
  type TrainingNote,
  type UserSettings,
  type WorkoutSession,
} from '../types/workout';

const LOCAL_PREFIX = 'setledger_v2_';

export interface LocalStoreSnapshot {
  settings: UserSettings;
  routines: Routine[];
  sessions: WorkoutSession[];
  exerciseLogs: ExerciseLog[];
  notes: TrainingNote[];
}

function defaultSettings(userId: string, displayName = 'Athlete'): UserSettings {
  const now = Date.now();
  return {
    userId,
    displayName: truncateStr(displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
    unit: 'kg',
    language: 'en',
    defaultRestSec: 90,
    seedImported: true,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export function loadLocalData(): LocalStoreSnapshot {
  try {
    const raw = localStorage.getItem(`${LOCAL_PREFIX}store`);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalStoreSnapshot>;
      if (parsed.routines && parsed.sessions && parsed.notes && parsed.settings) {
        return {
          settings: parsed.settings,
          routines: parsed.routines,
          sessions: parsed.sessions,
          exerciseLogs: parsed.exerciseLogs || [],
          notes: parsed.notes,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  const uid = 'local';
  const routines = buildStarterRoutines(uid);
  const { sessions, exerciseLogs } = buildStarterSessionsAndLogs(uid);
  const notes = buildStarterNotes(uid);
  const snap: LocalStoreSnapshot = {
    settings: defaultSettings(uid),
    routines,
    sessions,
    exerciseLogs,
    notes,
  };
  saveLocalData(snap);
  return snap;
}

export function saveLocalData(data: LocalStoreSnapshot): void {
  try {
    localStorage.setItem(`${LOCAL_PREFIX}store`, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

export function loadActiveDraft(): WorkoutSession | null {
  try {
    const raw = localStorage.getItem(`${LOCAL_PREFIX}draft`);
    return raw ? (JSON.parse(raw) as WorkoutSession) : null;
  } catch {
    return null;
  }
}

export function defaultBodyProfile(userId = 'local'): BodyProfile {
  const now = Date.now();
  return {
    userId,
    heightCm: 175,
    weightKg: 75,
    age: 26,
    sex: 'male',
    goal: 'maintain',
    targetWeightKg: 73,
    weeklyDays: 4,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export function loadLocalBodyProfile(): BodyProfile {
  try {
    const raw = localStorage.getItem(`${LOCAL_PREFIX}body`);
    if (raw) {
      const d = JSON.parse(raw) as Partial<BodyProfile>;
      if (d.heightCm && d.weightKg) {
        return {
          ...defaultBodyProfile('local'),
          ...d,
        };
      }
    }
  } catch {
    // ignore
  }
  return defaultBodyProfile('local');
}

export function saveLocalBodyProfile(profile: BodyProfile): void {
  try {
    localStorage.setItem(`${LOCAL_PREFIX}body`, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function saveActiveDraft(draft: WorkoutSession | null): void {
  try {
    if (!draft) {
      localStorage.removeItem(`${LOCAL_PREFIX}draft`);
    } else {
      localStorage.setItem(`${LOCAL_PREFIX}draft`, JSON.stringify(draft));
    }
  } catch {
    // ignore
  }
}

function toMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

export function loadLocalExerciseLibrary(): CustomExercise[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_PREFIX}exercise_library`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as CustomExercise[];
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveLocalExerciseLibrary(items: CustomExercise[]): void {
  try {
    localStorage.setItem(`${LOCAL_PREFIX}exercise_library`, JSON.stringify(items));
  } catch {
    // ignore
  }
}

function sanitizeCustomExerciseForWrite(ex: CustomExercise, uid: string) {
  const cleanGroups = Array.from(
    new Set(
      (ex.muscleGroups || [])
        .map((m) => truncateStr(m, SCHEMA_LIMITS.MUSCLE_GROUP_MAX))
        .filter(Boolean)
    )
  ).slice(0, 9);
  if (cleanGroups.length === 0) cleanGroups.push('Other');
  return {
    userId: uid,
    key: truncateStr(ex.key || 'exercise', 120),
    name: truncateStr(ex.name || 'Movement', SCHEMA_LIMITS.TITLE_MAX),
    nameFa: truncateStr(ex.nameFa || '', SCHEMA_LIMITS.TITLE_MAX),
    muscleGroups: cleanGroups,
    loadType: ex.loadType === 'per_side' || ex.loadType === 'bodyweight' ? ex.loadType : 'total',
    groupType:
      ex.groupType === 'superset' || ex.groupType === 'drop' || ex.groupType === 'triset'
        ? ex.groupType
        : 'straight',
    targetSets: clampNum(Math.round(Number(ex.targetSets) || 3), 1, 20),
    targetReps: truncateStr(ex.targetReps || '10', 30),
    defaultWeight: clampNum(Number(ex.defaultWeight) || 0, 0, 2000),
    notes: truncateStr(ex.notes || '', 500),
  };
}

function sanitizeRoutineForWrite(r: Routine, uid: string) {
  const exercises = r.exercises.slice(0, SCHEMA_LIMITS.MAX_EXERCISES).map((ex) => {
    const cleanGroups = Array.isArray(ex.muscleGroups)
      ? Array.from(
          new Set(
            ex.muscleGroups
              .map((m) => truncateStr(m, SCHEMA_LIMITS.MUSCLE_GROUP_MAX))
              .filter(Boolean)
          )
        ).slice(0, 9)
      : undefined;
    const primary = truncateStr(
      ex.muscleGroup || (cleanGroups && cleanGroups[0]) || 'Other',
      SCHEMA_LIMITS.MUSCLE_GROUP_MAX
    );
    return {
      id: truncateStr(ex.id, 100),
      key: truncateStr(ex.key, 100),
      name: truncateStr(ex.name, SCHEMA_LIMITS.TITLE_MAX),
      nameFa: truncateStr(ex.nameFa, SCHEMA_LIMITS.TITLE_MAX),
      muscleGroup: primary,
      ...(cleanGroups && cleanGroups.length > 0 ? { muscleGroups: cleanGroups } : {}),
      loadType: ex.loadType,
      groupType: ex.groupType,
      targetSets: clampNum(Math.round(ex.targetSets), 1, 20),
      targetReps: truncateStr(ex.targetReps || '10', 30),
      defaultWeights: (ex.defaultWeights || []).slice(0, 20).map((w) => clampNum(Number(w) || 0, 0, 1000)),
      notes: truncateStr(ex.notes || '', 500),
    };
  });
  return {
    userId: uid,
    dayNumber: clampNum(Math.round(r.dayNumber), 1, 50),
    planName: truncateStr(r.planName || 'My Plan', SCHEMA_LIMITS.PLAN_NAME_MAX),
    planNameFa: truncateStr(r.planNameFa || 'برنامه من', SCHEMA_LIMITS.PLAN_NAME_MAX),
    title: truncateStr(r.title || 'Workout Day', SCHEMA_LIMITS.TITLE_MAX),
    titleFa: truncateStr(r.titleFa || '', SCHEMA_LIMITS.TITLE_MAX),
    focus: truncateStr(r.focus || '', SCHEMA_LIMITS.FOCUS_MAX),
    originalDateLabel: truncateStr(r.originalDateLabel || '', SCHEMA_LIMITS.DATE_LABEL_MAX),
    notes: truncateStr(r.notes || '', SCHEMA_LIMITS.ROUTINE_NOTES_MAX),
    exerciseCount: exercises.length,
    exercises,
  };
}

function sanitizeSessionForWrite(s: WorkoutSession, uid: string) {
  const exercises = s.exercises.slice(0, SCHEMA_LIMITS.MAX_EXERCISES).map((ex) => ({
    id: truncateStr(ex.id, 100),
    key: truncateStr(ex.key, 100),
    name: truncateStr(ex.name, SCHEMA_LIMITS.TITLE_MAX),
    nameFa: truncateStr(ex.nameFa, SCHEMA_LIMITS.TITLE_MAX),
    muscleGroup: truncateStr(ex.muscleGroup || 'Other', SCHEMA_LIMITS.MUSCLE_GROUP_MAX),
    loadType: ex.loadType,
    groupType: ex.groupType,
    notes: truncateStr(ex.notes || '', 500),
    sets: ex.sets.slice(0, SCHEMA_LIMITS.MAX_SETS_PER_EXERCISE).map((set) => ({
      id: truncateStr(set.id, 100),
      weight: clampNum(Number(set.weight) || 0, 0, 2000),
      reps: clampNum(Math.round(Number(set.reps) || 0), 0, 500),
      rir: set.rir === null ? null : clampNum(Math.round(set.rir), -1, 15),
      completed: Boolean(set.completed),
      tag: set.tag,
      note: truncateStr(set.note || '', SCHEMA_LIMITS.SET_NOTE_MAX),
    })),
  }));

  let totalSets = 0;
  let completedSets = 0;
  let totalVolume = 0;
  for (const ex of exercises) {
    const mult = ex.loadType === 'per_side' ? 2 : 1;
    for (const set of ex.sets) {
      totalSets += 1;
      if (set.completed) {
        completedSets += 1;
        totalVolume += set.weight * set.reps * mult;
      }
    }
  }

  return {
    userId: uid,
    routineId: truncateStr(s.routineId || '', 128),
    routineTitle: truncateStr(s.routineTitle || 'Workout', SCHEMA_LIMITS.TITLE_MAX),
    routineTitleFa: truncateStr(s.routineTitleFa || '', SCHEMA_LIMITS.TITLE_MAX),
    dateStr: /^\d{4}-\d{2}-\d{2}$/.test(s.dateStr) ? s.dateStr : new Date().toISOString().slice(0, 10),
    dateLabel: truncateStr(s.dateLabel || '', SCHEMA_LIMITS.DATE_LABEL_MAX),
    isFinished: Boolean(s.isFinished),
    durationSec: clampNum(Math.round(s.durationSec || 0), 0, 28800),
    totalVolume: clampNum(Math.round(totalVolume), 0, 1000000),
    totalSets: clampNum(totalSets, 0, 300),
    completedSets: clampNum(completedSets, 0, totalSets),
    feeling: s.feeling,
    notes: truncateStr(s.notes || '', SCHEMA_LIMITS.SESSION_NOTES_MAX),
    exercises,
  };
}

function sanitizeExerciseLogForWrite(log: ExerciseLog, uid: string) {
  return {
    userId: uid,
    sessionId: truncateStr(log.sessionId, 128),
    exerciseKey: truncateStr(log.exerciseKey, 120),
    exerciseName: truncateStr(log.exerciseName, SCHEMA_LIMITS.TITLE_MAX),
    exerciseNameFa: truncateStr(log.exerciseNameFa || '', SCHEMA_LIMITS.TITLE_MAX),
    muscleGroup: truncateStr(log.muscleGroup || 'Other', SCHEMA_LIMITS.MUSCLE_GROUP_MAX),
    loadType: log.loadType,
    dateStr: /^\d{4}-\d{2}-\d{2}$/.test(log.dateStr) ? log.dateStr : new Date().toISOString().slice(0, 10),
    dateLabel: truncateStr(log.dateLabel || '', SCHEMA_LIMITS.DATE_LABEL_MAX),
    bestWeight: clampNum(Number(log.bestWeight) || 0, 0, 2000),
    bestReps: clampNum(Math.round(Number(log.bestReps) || 0), 0, 500),
    estimated1RM: clampNum(Number(log.estimated1RM) || 0, 0, 5000),
    totalVolume: clampNum(Math.round(Number(log.totalVolume) || 0), 0, 500000),
    setCount: clampNum(Math.round(Number(log.setCount) || 0), 0, 50),
    avgRir: clampNum(Number(log.avgRir ?? -1), -1, 15),
    note: truncateStr(log.note || '', SCHEMA_LIMITS.EXERCISE_LOG_NOTE_MAX),
  };
}

function sanitizeNoteForWrite(note: TrainingNote, uid: string) {
  return {
    userId: uid,
    title: truncateStr(note.title || 'Note', SCHEMA_LIMITS.NOTE_TITLE_MAX),
    body: truncateStr(note.body || '', SCHEMA_LIMITS.NOTE_BODY_MAX),
    category: note.category,
    linkedExercise: truncateStr(note.linkedExercise || '', SCHEMA_LIMITS.TITLE_MAX),
    pinned: Boolean(note.pinned),
  };
}

// ------------------------------------------------------------------
// Cloud Fetch (bounded one-time reads for quota efficiency)
// ------------------------------------------------------------------
export async function fetchCloudWorkspace(
  uid: string,
  displayName: string
): Promise<LocalStoreSnapshot> {
  const settingsRef = doc(db, 'users', uid, 'profile', 'settings');
  let settings: UserSettings;

  try {
    const snap = await getDoc(settingsRef);
    if (snap.exists()) {
      const d = snap.data();
      settings = {
        userId: uid,
        displayName: String(d.displayName || displayName),
        unit: d.unit === 'lb' ? 'lb' : 'kg',
        language: d.language === 'fa' ? 'fa' : 'en',
        defaultRestSec: Number(d.defaultRestSec ?? 90),
        seedImported: Boolean(d.seedImported),
        createdAtMs: toMs(d.createdAt),
        updatedAtMs: toMs(d.updatedAt),
      };
    } else {
      settings = {
        userId: uid,
        displayName: truncateStr(displayName || 'Athlete', SCHEMA_LIMITS.DISPLAY_NAME_MAX),
        unit: 'kg',
        language: 'en',
        defaultRestSec: 90,
        seedImported: false,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };
      await setDoc(settingsRef, {
        userId: uid,
        displayName: settings.displayName,
        unit: settings.unit,
        language: settings.language,
        defaultRestSec: settings.defaultRestSec,
        seedImported: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}/profile/settings`);
  }

  let routines: Routine[] = [];
  let sessions: WorkoutSession[] = [];
  let exerciseLogs: ExerciseLog[] = [];
  let notes: TrainingNote[] = [];

  try {
    const qR = query(
      collection(db, 'users', uid, 'routines'),
      where('userId', '==', uid),
      limit(30)
    );
    const snapR = await getDocs(qR);
    routines = snapR.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          userId: uid,
          dayNumber: Number(d.dayNumber || 1),
          planName: String(d.planName || 'My Plan'),
          planNameFa: String(d.planNameFa || 'برنامه من'),
          title: String(d.title || ''),
          titleFa: String(d.titleFa || ''),
          focus: String(d.focus || ''),
          originalDateLabel: String(d.originalDateLabel || ''),
          notes: String(d.notes || ''),
          exerciseCount: Number(d.exerciseCount || (d.exercises?.length ?? 0)),
          exercises: Array.isArray(d.exercises) ? d.exercises : [],
          createdAtMs: toMs(d.createdAt),
          updatedAtMs: toMs(d.updatedAt),
        };
      })
      .sort((a, b) => a.dayNumber - b.dayNumber);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/routines`);
  }

  try {
    const qS = query(
      collection(db, 'users', uid, 'sessions'),
      where('userId', '==', uid),
      limit(60)
    );
    const snapS = await getDocs(qS);
    sessions = snapS.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          userId: uid,
          routineId: String(d.routineId || ''),
          routineTitle: String(d.routineTitle || ''),
          routineTitleFa: String(d.routineTitleFa || ''),
          dateStr: String(d.dateStr || ''),
          dateLabel: String(d.dateLabel || ''),
          isFinished: Boolean(d.isFinished),
          durationSec: Number(d.durationSec || 0),
          totalVolume: Number(d.totalVolume || 0),
          totalSets: Number(d.totalSets || 0),
          completedSets: Number(d.completedSets || 0),
          feeling: d.feeling || 'moderate',
          notes: String(d.notes || ''),
          exercises: Array.isArray(d.exercises) ? d.exercises : [],
          createdAtMs: toMs(d.createdAt),
          updatedAtMs: toMs(d.updatedAt),
        };
      })
      .sort((a, b) => b.dateStr.localeCompare(a.dateStr));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/sessions`);
  }

  try {
    const qL = query(
      collection(db, 'users', uid, 'exerciseLogs'),
      where('userId', '==', uid),
      limit(200)
    );
    const snapL = await getDocs(qL);
    exerciseLogs = snapL.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          userId: uid,
          sessionId: String(d.sessionId || ''),
          exerciseKey: String(d.exerciseKey || ''),
          exerciseName: String(d.exerciseName || ''),
          exerciseNameFa: String(d.exerciseNameFa || ''),
          muscleGroup: String(d.muscleGroup || 'Other'),
          loadType: d.loadType || 'total',
          dateStr: String(d.dateStr || ''),
          dateLabel: String(d.dateLabel || ''),
          bestWeight: Number(d.bestWeight || 0),
          bestReps: Number(d.bestReps || 0),
          estimated1RM: Number(d.estimated1RM || 0),
          totalVolume: Number(d.totalVolume || 0),
          setCount: Number(d.setCount || 0),
          avgRir: Number(d.avgRir ?? -1),
          note: String(d.note || ''),
          createdAtMs: toMs(d.createdAt),
        };
      })
      .sort((a, b) => b.dateStr.localeCompare(a.dateStr));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/exerciseLogs`);
  }

  try {
    const qN = query(
      collection(db, 'users', uid, 'notes'),
      where('userId', '==', uid),
      limit(60)
    );
    const snapN = await getDocs(qN);
    notes = snapN.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          userId: uid,
          title: String(d.title || ''),
          body: String(d.body || ''),
          category: d.category || 'general',
          linkedExercise: String(d.linkedExercise || ''),
          pinned: Boolean(d.pinned),
          createdAtMs: toMs(d.createdAt),
          updatedAtMs: toMs(d.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/notes`);
  }

  return { settings, routines, sessions, exerciseLogs, notes };
}

// ------------------------------------------------------------------
// Cloud Explicit Starter Seed (only triggered by user action!)
// ------------------------------------------------------------------
export async function importStarterDataToCloud(uid: string): Promise<LocalStoreSnapshot> {
  const routines = buildStarterRoutines(uid);
  const { sessions, exerciseLogs } = buildStarterSessionsAndLogs(uid);
  const notes = buildStarterNotes(uid);

  const path = `users/${uid}/batch_seed`;
  try {
    // Batch 1: settings + routines + notes + sessions
    const batch1 = writeBatch(db);
    batch1.update(doc(db, 'users', uid, 'profile', 'settings'), {
      seedImported: true,
      updatedAt: serverTimestamp(),
    });
    for (const r of routines) {
      batch1.set(doc(db, 'users', uid, 'routines', r.id), {
        ...sanitizeRoutineForWrite(r, uid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const s of sessions) {
      batch1.set(doc(db, 'users', uid, 'sessions', s.id), {
        ...sanitizeSessionForWrite(s, uid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const n of notes) {
      batch1.set(doc(db, 'users', uid, 'notes', n.id), {
        ...sanitizeNoteForWrite(n, uid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch1.commit();

    // Batch 2: exerciseLogs (all parent sessions already committed so existsAfter passes)
    const batch2 = writeBatch(db);
    for (const log of exerciseLogs) {
      batch2.set(doc(db, 'users', uid, 'exerciseLogs', log.id), {
        ...sanitizeExerciseLogForWrite(log, uid),
        createdAt: serverTimestamp(),
      });
    }
    await batch2.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  return fetchCloudWorkspace(uid, '');
}

// ------------------------------------------------------------------
// Cloud Mutations
// ------------------------------------------------------------------
export async function saveSettingsCloud(uid: string, patch: Partial<UserSettings>): Promise<void> {
  const path = `users/${uid}/profile/settings`;
  try {
    const allowed: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.displayName !== undefined) allowed.displayName = truncateStr(patch.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX);
    if (patch.unit !== undefined) allowed.unit = patch.unit;
    if (patch.language !== undefined) allowed.language = patch.language;
    if (patch.defaultRestSec !== undefined) allowed.defaultRestSec = clampNum(Math.round(patch.defaultRestSec), 0, 600);
    if (patch.seedImported !== undefined) allowed.seedImported = Boolean(patch.seedImported);
    await updateDoc(doc(db, 'users', uid, 'profile', 'settings'), allowed);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchBodyProfileCloud(uid: string): Promise<BodyProfile> {
  const path = `users/${uid}/profile/body`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'profile', 'body'));
    if (snap.exists()) {
      const d = snap.data();
      return {
        userId: uid,
        heightCm: Number(d.heightCm || 175),
        weightKg: Number(d.weightKg || 75),
        age: Number(d.age || 26),
        sex: d.sex === 'female' ? 'female' : 'male',
        goal: d.goal === 'lose' || d.goal === 'gain' ? d.goal : 'maintain',
        targetWeightKg: Number(d.targetWeightKg || d.weightKg || 73),
        weeklyDays: Number(d.weeklyDays || 4),
        createdAtMs: toMs(d.createdAt),
        updatedAtMs: toMs(d.updatedAt),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
  return defaultBodyProfile(uid);
}

export async function saveBodyProfileCloud(uid: string, profile: BodyProfile): Promise<void> {
  const path = `users/${uid}/profile/body`;
  const bodyRef = doc(db, 'users', uid, 'profile', 'body');
  const payload = {
    userId: uid,
    heightCm: clampNum(Number(profile.heightCm) || 175, 100, 250),
    weightKg: clampNum(Number(profile.weightKg) || 75, 30, 300),
    age: clampNum(Math.round(Number(profile.age) || 26), 12, 100),
    sex: profile.sex === 'female' ? 'female' : 'male',
    goal: profile.goal === 'lose' || profile.goal === 'gain' ? profile.goal : 'maintain',
    targetWeightKg: clampNum(Number(profile.targetWeightKg) || 73, 30, 300),
    weeklyDays: clampNum(Math.round(Number(profile.weeklyDays) || 4), 1, 7),
  };
  try {
    const existingSnap = await getDoc(bodyRef);
    if (existingSnap.exists()) {
      const { userId: _u, ...updatable } = payload;
      await updateDoc(bodyRef, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(bodyRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveRoutineCloud(uid: string, routine: Routine, isNew: boolean): Promise<void> {
  const path = `users/${uid}/routines/${routine.id}`;
  const clean = sanitizeRoutineForWrite(routine, uid);
  try {
    if (isNew) {
      await setDoc(doc(db, 'users', uid, 'routines', routine.id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { userId: _u, ...updatable } = clean;
      await updateDoc(doc(db, 'users', uid, 'routines', routine.id), {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteRoutineCloud(uid: string, routineId: string): Promise<void> {
  const path = `users/${uid}/routines/${routineId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'routines', routineId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSessionWithLogsCloud(
  uid: string,
  session: WorkoutSession,
  existingLogIds: string[] = [],
  isNew = true
): Promise<ExerciseLog[]> {
  const path = `users/${uid}/sessions/${session.id}`;
  const cleanSession = sanitizeSessionForWrite(session, uid);
  const newLogs = buildExerciseLogsForSession({ ...session, userId: uid });

  try {
    const batch = writeBatch(db);
    const sessionRef = doc(db, 'users', uid, 'sessions', session.id);

    if (isNew) {
      batch.set(sessionRef, {
        ...cleanSession,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { userId: _u, ...updatable } = cleanSession;
      batch.update(sessionRef, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    }

    // Remove stale logs if editing a session
    const newIds = new Set(newLogs.map((l) => l.id));
    for (const oldId of existingLogIds) {
      if (!newIds.has(oldId)) {
        batch.delete(doc(db, 'users', uid, 'exerciseLogs', oldId));
      }
    }

    const oldSet = new Set(existingLogIds);
    for (const log of newLogs) {
      const ref = doc(db, 'users', uid, 'exerciseLogs', log.id);
      const cleanLog = sanitizeExerciseLogForWrite(log, uid);
      if (oldSet.has(log.id)) {
        const { userId: _u, sessionId: _s, ...updatable } = cleanLog;
        batch.update(ref, updatable);
      } else {
        batch.set(ref, {
          ...cleanLog,
          createdAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    return newLogs;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSessionCloud(
  uid: string,
  sessionId: string,
  logIds: string[]
): Promise<void> {
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'sessions', sessionId));
    for (const lid of logIds) {
      batch.delete(doc(db, 'users', uid, 'exerciseLogs', lid));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveNoteCloud(uid: string, note: TrainingNote, isNew: boolean): Promise<void> {
  const path = `users/${uid}/notes/${note.id}`;
  const clean = sanitizeNoteForWrite(note, uid);
  try {
    if (isNew) {
      await setDoc(doc(db, 'users', uid, 'notes', note.id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { userId: _u, ...updatable } = clean;
      await updateDoc(doc(db, 'users', uid, 'notes', note.id), {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteNoteCloud(uid: string, noteId: string): Promise<void> {
  const path = `users/${uid}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchExerciseLibraryCloud(uid: string): Promise<CustomExercise[]> {
  const path = `users/${uid}/exerciseLibrary`;
  try {
    const qEx = query(
      collection(db, 'users', uid, 'exerciseLibrary'),
      where('userId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(qEx);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        const groups = Array.isArray(d.muscleGroups)
          ? d.muscleGroups.map((g) => String(g)).filter(Boolean)
          : ['Other'];
        return {
          id: docSnap.id,
          userId: uid,
          key: String(d.key || 'exercise'),
          name: String(d.name || ''),
          nameFa: String(d.nameFa || ''),
          muscleGroups: groups.length > 0 ? groups : ['Other'],
          loadType: d.loadType === 'per_side' || d.loadType === 'bodyweight' ? d.loadType : 'total',
          groupType:
            d.groupType === 'superset' || d.groupType === 'drop' || d.groupType === 'triset'
              ? d.groupType
              : 'straight',
          targetSets: Number(d.targetSets || 3),
          targetReps: String(d.targetReps || '10'),
          defaultWeight: Number(d.defaultWeight || 0),
          notes: String(d.notes || ''),
          createdAtMs: toMs(d.createdAt),
          updatedAtMs: toMs(d.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCustomExerciseCloud(
  uid: string,
  ex: CustomExercise,
  isNew: boolean
): Promise<void> {
  const path = `users/${uid}/exerciseLibrary/${ex.id}`;
  const clean = sanitizeCustomExerciseForWrite(ex, uid);
  try {
    if (isNew) {
      await setDoc(doc(db, 'users', uid, 'exerciseLibrary', ex.id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { userId: _u, ...updatable } = clean;
      await updateDoc(doc(db, 'users', uid, 'exerciseLibrary', ex.id), {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCustomExerciseCloud(uid: string, exerciseId: string): Promise<void> {
  const path = `users/${uid}/exerciseLibrary/${exerciseId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'exerciseLibrary', exerciseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
