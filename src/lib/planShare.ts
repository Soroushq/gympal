import {
  clampNum,
  makeSafeId,
  MUSCLE_GROUPS,
  SCHEMA_LIMITS,
  slugifyExerciseKey,
  truncateStr,
  type CustomExercise,
  type LoadType,
  type Routine,
  type RoutineExercise,
  type SetGroupType,
} from '../types/workout';

export interface SharedPlanBundle {
  format: 'setledger-plan-v1';
  planName: string;
  planNameFa: string;
  exportedAt: string;
  routines: Routine[];
  customExercises: CustomExercise[];
}

export interface ImportedPlanResult {
  planName: string;
  planNameFa: string;
  routines: Routine[];
  customExercises: CustomExercise[];
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64url: string): string {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function safeLoadType(val: unknown): LoadType {
  return val === 'per_side' || val === 'bodyweight' ? val : 'total';
}

function safeGroupType(val: unknown): SetGroupType {
  return val === 'superset' || val === 'drop' || val === 'triset' ? val : 'straight';
}

function safeMuscleGroups(raw: unknown, fallback = 'Other'): string[] {
  const allowed = new Set<string>(MUSCLE_GROUPS);
  const arr = Array.isArray(raw) ? raw : [];
  const cleaned = Array.from(
    new Set(
      arr
        .map((m) => String(m || '').trim())
        .filter((m) => m && (allowed.has(m) || m.length <= SCHEMA_LIMITS.MUSCLE_GROUP_MAX))
    )
  ).slice(0, 9);
  if (cleaned.length > 0) return cleaned;
  return [fallback];
}

export function buildPlanBundle(
  planName: string,
  planNameFa: string,
  planRoutines: Routine[],
  allCustomExercises: CustomExercise[]
): SharedPlanBundle {
  const usedKeys = new Set<string>();
  for (const r of planRoutines) {
    for (const ex of r.exercises) {
      if (ex.key) usedKeys.add(ex.key);
    }
  }
  const linkedCustom = allCustomExercises.filter((ex) => usedKeys.has(ex.key));
  return {
    format: 'setledger-plan-v1',
    planName: truncateStr(planName || 'Shared Plan', SCHEMA_LIMITS.PLAN_NAME_MAX),
    planNameFa: truncateStr(planNameFa || planName || 'برنامه اشتراکی', SCHEMA_LIMITS.PLAN_NAME_MAX),
    exportedAt: new Date().toISOString().slice(0, 10),
    routines: planRoutines,
    customExercises: linkedCustom,
  };
}

export function encodePlanToShareLink(bundle: SharedPlanBundle): string {
  const compact = {
    f: 'sl1',
    pn: bundle.planName,
    pf: bundle.planNameFa,
    r: bundle.routines.map((rt) => ({
      d: rt.dayNumber,
      t: rt.title,
      tf: rt.titleFa,
      fc: rt.focus,
      ff: rt.focusFa || '',
      n: rt.notes,
      nf: rt.notesFa || '',
      e: rt.exercises.map((ex) => ({
        k: ex.key,
        n: ex.name,
        nf: ex.nameFa,
        m: ex.muscleGroup,
        mg: ex.muscleGroups || [ex.muscleGroup],
        l: ex.loadType,
        g: ex.groupType,
        s: ex.targetSets,
        rp: ex.targetReps,
        w: ex.defaultWeights,
        nt: ex.notes,
      })),
    })),
    c: bundle.customExercises.map((ex) => ({
      k: ex.key,
      n: ex.name,
      nf: ex.nameFa,
      mg: ex.muscleGroups,
      l: ex.loadType,
      g: ex.groupType,
      s: ex.targetSets,
      rp: ex.targetReps,
      w: ex.defaultWeight,
      nt: ex.notes,
    })),
  };
  const encoded = toBase64Url(JSON.stringify(compact));
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#plan=${encoded}`;
}

export function downloadPlanJson(bundle: SharedPlanBundle): void {
  const payload = JSON.stringify(bundle, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const slug = slugifyExerciseKey(bundle.planName || 'plan').slice(0, 40) || 'plan';
  const a = document.createElement('a');
  a.href = url;
  a.download = `setledger-plan-${slug}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function sanitizeParsedCompact(raw: Record<string, unknown>, targetUserId: string): ImportedPlanResult | null {
  const now = Date.now();
  const planName = truncateStr(String(raw.pn || 'Shared Plan'), SCHEMA_LIMITS.PLAN_NAME_MAX) || 'Shared Plan';
  const planNameFa = truncateStr(String(raw.pf || planName), SCHEMA_LIMITS.PLAN_NAME_MAX) || planName;
  const rawRoutines = Array.isArray(raw.r) ? raw.r : [];
  if (rawRoutines.length === 0) return null;

  const routines: Routine[] = rawRoutines.slice(0, 20).map((rtVal, idx) => {
    const rt = (rtVal && typeof rtVal === 'object' ? rtVal : {}) as Record<string, unknown>;
    const rawExs = Array.isArray(rt.e) ? rt.e : [];
    const exercises: RoutineExercise[] = rawExs
      .slice(0, SCHEMA_LIMITS.MAX_EXERCISES)
      .map((exVal) => {
        const ex = (exVal && typeof exVal === 'object' ? exVal : {}) as Record<string, unknown>;
        const name = truncateStr(String(ex.n || 'Movement'), SCHEMA_LIMITS.TITLE_MAX) || 'Movement';
        const nameFa = truncateStr(String(ex.nf || name), SCHEMA_LIMITS.TITLE_MAX);
        const primary = truncateStr(String(ex.m || 'Other'), SCHEMA_LIMITS.MUSCLE_GROUP_MAX) || 'Other';
        const muscleGroups = safeMuscleGroups(ex.mg, primary);
        const targetSets = clampNum(Math.round(Number(ex.s) || 3), 1, 20);
        const weights = Array.isArray(ex.w)
          ? ex.w.slice(0, 20).map((w) => clampNum(Number(w) || 0, 0, 1000))
          : [0];
        return {
          id: makeSafeId('ex'),
          key: truncateStr(String(ex.k || slugifyExerciseKey(name)), 100),
          name,
          nameFa,
          muscleGroup: muscleGroups[0],
          muscleGroups,
          loadType: safeLoadType(ex.l),
          groupType: safeGroupType(ex.g),
          targetSets,
          targetReps: truncateStr(String(ex.rp || '10'), 30),
          defaultWeights: weights.length > 0 ? weights : [0],
          notes: truncateStr(String(ex.nt || ''), 500),
          notesFa: truncateStr(String(ex.nt || ''), 500),
        };
      });

    const title = truncateStr(String(rt.t || `Day ${idx + 1}`), SCHEMA_LIMITS.TITLE_MAX) || `Day ${idx + 1}`;
    const titleFa = truncateStr(String(rt.tf || title), SCHEMA_LIMITS.TITLE_MAX);
    return {
      id: makeSafeId('routine'),
      userId: targetUserId,
      dayNumber: clampNum(Math.round(Number(rt.d) || idx + 1), 1, 50),
      planName,
      planNameFa,
      title,
      titleFa,
      focus: truncateStr(String(rt.fc || ''), SCHEMA_LIMITS.FOCUS_MAX),
      focusFa: truncateStr(String(rt.ff || ''), SCHEMA_LIMITS.FOCUS_MAX),
      originalDateLabel: '',
      notes: truncateStr(String(rt.n || ''), SCHEMA_LIMITS.ROUTINE_NOTES_MAX),
      notesFa: truncateStr(String(rt.nf || ''), SCHEMA_LIMITS.ROUTINE_NOTES_MAX),
      exerciseCount: exercises.length,
      exercises,
      createdAtMs: now,
      updatedAtMs: now,
    };
  });

  const rawCustom = Array.isArray(raw.c) ? raw.c : [];
  const customExercises: CustomExercise[] = rawCustom.slice(0, 50).map((exVal) => {
    const ex = (exVal && typeof exVal === 'object' ? exVal : {}) as Record<string, unknown>;
    const name = truncateStr(String(ex.n || 'Movement'), SCHEMA_LIMITS.TITLE_MAX) || 'Movement';
    const nameFa = truncateStr(String(ex.nf || name), SCHEMA_LIMITS.TITLE_MAX);
    return {
      id: makeSafeId('cex'),
      userId: targetUserId,
      key: truncateStr(String(ex.k || slugifyExerciseKey(name)), 120),
      name,
      nameFa,
      muscleGroups: safeMuscleGroups(ex.mg, 'Other'),
      loadType: safeLoadType(ex.l),
      groupType: safeGroupType(ex.g),
      targetSets: clampNum(Math.round(Number(ex.s) || 3), 1, 20),
      targetReps: truncateStr(String(ex.rp || '10'), 30),
      defaultWeight: clampNum(Number(ex.w) || 0, 0, 2000),
      notes: truncateStr(String(ex.nt || ''), 500),
      createdAtMs: now,
      updatedAtMs: now,
    };
  });

  return { planName, planNameFa, routines, customExercises };
}

function sanitizeParsedFullJson(raw: Record<string, unknown>, targetUserId: string): ImportedPlanResult | null {
  const now = Date.now();
  const rawRoutines = Array.isArray(raw.routines) ? raw.routines : [];
  if (rawRoutines.length === 0) return null;

  const firstR = (rawRoutines[0] && typeof rawRoutines[0] === 'object' ? rawRoutines[0] : {}) as Record<
    string,
    unknown
  >;
  const planName = truncateStr(
    String(raw.planName || firstR.planName || 'Shared Plan'),
    SCHEMA_LIMITS.PLAN_NAME_MAX
  ) || 'Shared Plan';
  const planNameFa = truncateStr(
    String(raw.planNameFa || firstR.planNameFa || planName),
    SCHEMA_LIMITS.PLAN_NAME_MAX
  ) || planName;

  const routines: Routine[] = rawRoutines.slice(0, 20).map((rtVal, idx) => {
    const rt = (rtVal && typeof rtVal === 'object' ? rtVal : {}) as Record<string, unknown>;
    const rawExs = Array.isArray(rt.exercises) ? rt.exercises : [];
    const exercises: RoutineExercise[] = rawExs
      .slice(0, SCHEMA_LIMITS.MAX_EXERCISES)
      .map((exVal) => {
        const ex = (exVal && typeof exVal === 'object' ? exVal : {}) as Record<string, unknown>;
        const name = truncateStr(String(ex.name || 'Movement'), SCHEMA_LIMITS.TITLE_MAX) || 'Movement';
        const nameFa = truncateStr(String(ex.nameFa || name), SCHEMA_LIMITS.TITLE_MAX);
        const primary = truncateStr(String(ex.muscleGroup || 'Other'), SCHEMA_LIMITS.MUSCLE_GROUP_MAX) || 'Other';
        const muscleGroups = safeMuscleGroups(ex.muscleGroups, primary);
        const targetSets = clampNum(Math.round(Number(ex.targetSets) || 3), 1, 20);
        const weights = Array.isArray(ex.defaultWeights)
          ? ex.defaultWeights.slice(0, 20).map((w) => clampNum(Number(w) || 0, 0, 1000))
          : [0];
        return {
          id: makeSafeId('ex'),
          key: truncateStr(String(ex.key || slugifyExerciseKey(name)), 100),
          name,
          nameFa,
          muscleGroup: muscleGroups[0],
          muscleGroups,
          loadType: safeLoadType(ex.loadType),
          groupType: safeGroupType(ex.groupType),
          targetSets,
          targetReps: truncateStr(String(ex.targetReps || '10'), 30),
          defaultWeights: weights.length > 0 ? weights : [0],
          notes: truncateStr(String(ex.notes || ''), 500),
          notesFa: truncateStr(String(ex.notesFa || ex.notes || ''), 500),
        };
      });

    const title = truncateStr(String(rt.title || `Day ${idx + 1}`), SCHEMA_LIMITS.TITLE_MAX) || `Day ${idx + 1}`;
    const titleFa = truncateStr(String(rt.titleFa || title), SCHEMA_LIMITS.TITLE_MAX);
    return {
      id: makeSafeId('routine'),
      userId: targetUserId,
      dayNumber: clampNum(Math.round(Number(rt.dayNumber) || idx + 1), 1, 50),
      planName,
      planNameFa,
      title,
      titleFa,
      focus: truncateStr(String(rt.focus || ''), SCHEMA_LIMITS.FOCUS_MAX),
      focusFa: truncateStr(String(rt.focusFa || ''), SCHEMA_LIMITS.FOCUS_MAX),
      originalDateLabel: '',
      notes: truncateStr(String(rt.notes || ''), SCHEMA_LIMITS.ROUTINE_NOTES_MAX),
      notesFa: truncateStr(String(rt.notesFa || ''), SCHEMA_LIMITS.ROUTINE_NOTES_MAX),
      exerciseCount: exercises.length,
      exercises,
      createdAtMs: now,
      updatedAtMs: now,
    };
  });

  const rawCustom = Array.isArray(raw.customExercises) ? raw.customExercises : [];
  const customExercises: CustomExercise[] = rawCustom.slice(0, 50).map((exVal) => {
    const ex = (exVal && typeof exVal === 'object' ? exVal : {}) as Record<string, unknown>;
    const name = truncateStr(String(ex.name || 'Movement'), SCHEMA_LIMITS.TITLE_MAX) || 'Movement';
    const nameFa = truncateStr(String(ex.nameFa || name), SCHEMA_LIMITS.TITLE_MAX);
    return {
      id: makeSafeId('cex'),
      userId: targetUserId,
      key: truncateStr(String(ex.key || slugifyExerciseKey(name)), 120),
      name,
      nameFa,
      muscleGroups: safeMuscleGroups(ex.muscleGroups, 'Other'),
      loadType: safeLoadType(ex.loadType),
      groupType: safeGroupType(ex.groupType),
      targetSets: clampNum(Math.round(Number(ex.targetSets) || 3), 1, 20),
      targetReps: truncateStr(String(ex.targetReps || '10'), 30),
      defaultWeight: clampNum(Number(ex.defaultWeight) || 0, 0, 2000),
      notes: truncateStr(String(ex.notes || ''), 500),
      createdAtMs: now,
      updatedAtMs: now,
    };
  });

  return { planName, planNameFa, routines, customExercises };
}

export function decodePlanFromShareString(hashOrPayload: string, targetUserId: string): ImportedPlanResult | null {
  try {
    const trimmed = hashOrPayload.trim();
    if (!trimmed) return null;
    const match = trimmed.match(/#plan=([A-Za-z0-9\-_]+)/);
    const token = match ? match[1] : trimmed.startsWith('plan=') ? trimmed.slice(5) : null;
    if (token) {
      const jsonStr = fromBase64Url(token);
      const parsed = JSON.parse(jsonStr) as Record<string, unknown>;
      if (parsed && parsed.f === 'sl1') {
        return sanitizeParsedCompact(parsed, targetUserId);
      }
      if (parsed && Array.isArray(parsed.routines)) {
        return sanitizeParsedFullJson(parsed, targetUserId);
      }
      return null;
    }
    return null;
  } catch {
    return null;
  }
}

export function parseAndSanitizePlanImport(input: string, targetUserId: string): ImportedPlanResult | null {
  const fromLink = decodePlanFromShareString(input, targetUserId);
  if (fromLink) return fromLink;
  try {
    const parsed = JSON.parse(input.trim()) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.f === 'sl1') return sanitizeParsedCompact(parsed, targetUserId);
    if (Array.isArray(parsed.routines)) return sanitizeParsedFullJson(parsed, targetUserId);
    return null;
  } catch {
    return null;
  }
}
