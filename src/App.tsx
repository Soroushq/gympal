import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BookOpen,
  BookText,
  Dumbbell,
  ListChecks,
  TrendingUp,
  UploadCloud,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GuideView } from './components/GuideView';
import { NotesView } from './components/NotesView';
import { ProgressView } from './components/ProgressView';
import { RoutinesView } from './components/RoutinesView';
import { TodayView } from './components/TodayView';
import {
  deleteCustomExerciseCloud,
  deleteNoteCloud,
  deleteRoutineCloud,
  deleteSessionCloud,
  fetchBodyProfileCloud,
  fetchCloudWorkspace,
  fetchExerciseLibraryCloud,
  importStarterDataToCloud,
  loadActiveDraft,
  loadLocalBodyProfile,
  loadLocalData,
  loadLocalExerciseLibrary,
  saveActiveDraft,
  saveBodyProfileCloud,
  saveCustomExerciseCloud,
  saveLocalBodyProfile,
  saveLocalData,
  saveLocalExerciseLibrary,
  saveNoteCloud,
  saveRoutineCloud,
  saveSessionWithLogsCloud,
  saveSettingsCloud,
} from './lib/dataService';
import { auth, signInWithGoogle, signOutUser, testConnection } from './lib/firebase';
import { formatNum, localizeMuscle, t } from './lib/i18n';
import { buildTargetedSessionExercises } from './lib/muscleSuggestions';
import { decodePlanFromShareString, type ImportedPlanResult } from './lib/planShare';
import { buildExerciseLogsForSession } from './lib/seedData';
import {
  computeSessionStats,
  makeSafeId,
  todayIsoDate,
  type BodyProfile,
  type CustomExercise,
  type ExerciseLog,
  type LoggedSet,
  type NavTab,
  type Routine,
  type RoutineExercise,
  type SessionExercise,
  type TrainingNote,
  type UserSettings,
  type WorkoutSession,
} from './types/workout';

const THEME_KEY = 'setledger_theme';

function SetLedgerApp() {
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const initialLocal = loadLocalData();
  const [settings, setSettings] = useState<UserSettings>(initialLocal.settings);
  const [routines, setRoutines] = useState<Routine[]>(initialLocal.routines);
  const [sessions, setSessions] = useState<WorkoutSession[]>(initialLocal.sessions);
  const [exerciseLogs, setExerciseLogs] = useState<ExerciseLog[]>(initialLocal.exerciseLogs);
  const [notes, setNotes] = useState<TrainingNote[]>(initialLocal.notes);
  const [bodyProfile, setBodyProfile] = useState<BodyProfile>(() => loadLocalBodyProfile());
  const [customExercises, setCustomExercises] = useState<CustomExercise[]>(() =>
    loadLocalExerciseLibrary()
  );
  const [pendingSharedPlan, setPendingSharedPlan] = useState<ImportedPlanResult | null>(null);
  const [progressSubTab, setProgressSubTab] = useState<'map' | 'goals' | 'charts'>('map');

  const [activeDraft, setActiveDraft] = useState<WorkoutSession | null>(() => loadActiveDraft());
  const [editingExistingId, setEditingExistingId] = useState<string | null>(null);

  const copy = t(settings.language);
  const langRef = useRef(settings.language);
  langRef.current = settings.language;
  const effectiveUid = user?.uid || 'local';

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 2600);
  }, []);

  // Sync Tailwind v4 `.dark` class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  // Sync strict single-language direction, lang attribute, and document title
  useEffect(() => {
    const root = document.documentElement;
    root.dir = settings.language === 'fa' ? 'rtl' : 'ltr';
    root.lang = settings.language;
    document.title = copy.brand;
  }, [settings.language, copy.brand]);

  // Keep local mirror updated when in local mode
  useEffect(() => {
    if (user) return;
    saveLocalData({ settings, routines, sessions, exerciseLogs, notes });
  }, [user, settings, routines, sessions, exerciseLogs, notes]);

  // Keep body profile & custom exercise library mirrored locally when offline/local
  useEffect(() => {
    if (user) return;
    saveLocalBodyProfile(bodyProfile);
  }, [user, bodyProfile]);

  useEffect(() => {
    if (user) return;
    saveLocalExerciseLibrary(customExercises);
  }, [user, customExercises]);

  // Detect incoming shared trainer plan in URL hash (#plan=...) without auto-importing
  useEffect(() => {
    if (window.location.hash && window.location.hash.includes('#plan=')) {
      const decoded = decodePlanFromShareString(window.location.hash, effectiveUid);
      if (decoded) {
        setPendingSharedPlan(decoded);
      }
    }
  }, [effectiveUid]);

  // Persist active workout draft immediately so screen lock at the gym never loses sets
  useEffect(() => {
    saveActiveDraft(activeDraft);
  }, [activeDraft]);

  // Startup Firestore connectivity check
  useEffect(() => {
    void testConnection();
  }, []);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setLoadingCloud(true);
        try {
          const fallbackName = langRef.current === 'fa' ? 'ورزشکار' : 'Athlete';
          const snap = await fetchCloudWorkspace(nextUser.uid, nextUser.displayName || fallbackName);
          const bodySnap = await fetchBodyProfileCloud(nextUser.uid);
          const libSnap = await fetchExerciseLibraryCloud(nextUser.uid);
          setSettings(snap.settings);
          setRoutines(snap.routines);
          setSessions(snap.sessions);
          setExerciseLogs(snap.exerciseLogs);
          setNotes(snap.notes);
          setBodyProfile(bodySnap);
          setCustomExercises(libSnap);
        } catch (err) {
          console.error(err);
          showToast(t(langRef.current).toastCloudError);
        } finally {
          setLoadingCloud(false);
        }
      } else {
        const local = loadLocalData();
        setSettings(local.settings);
        setRoutines(local.routines);
        setSessions(local.sessions);
        setExerciseLogs(local.exerciseLogs);
        setNotes(local.notes);
        setBodyProfile(loadLocalBodyProfile());
        setCustomExercises(loadLocalExerciseLibrary());
      }
    });
    return unsub;
  }, [showToast]);

  // Build previous weights helper for starting a routine
  const buildDraftFromRoutine = useCallback(
    (routine: Routine): WorkoutSession => {
      const sortedSessions = [...sessions].sort((a, b) => b.dateStr.localeCompare(a.dateStr));
      const exList: SessionExercise[] = routine.exercises.map((rex) => {
        let prevSets: LoggedSet[] | null = null;
        for (const s of sortedSessions) {
          const found = s.exercises.find((e) => e.key === rex.key);
          if (found && found.sets.some((st) => st.completed)) {
            prevSets = found.sets.filter((st) => st.completed);
            break;
          }
        }
        const setsCount = Math.max(1, rex.targetSets || rex.defaultWeights.length || 3);
        const sets: LoggedSet[] = Array.from({ length: prevSets ? prevSets.length : setsCount }, (_, i) => {
          const prevSet = prevSets ? prevSets[i] : null;
          const fallbackW =
            rex.defaultWeights[i] ??
            rex.defaultWeights[rex.defaultWeights.length - 1] ??
            0;
          return {
            id: makeSafeId('set'),
            weight: prevSet ? prevSet.weight : fallbackW,
            reps: prevSet ? prevSet.reps : 10,
            rir: null,
            completed: false,
            tag: prevSet ? prevSet.tag : 'normal',
            note: '',
          };
        });

        return {
          id: makeSafeId('sex'),
          key: rex.key,
          name: rex.name,
          nameFa: rex.nameFa,
          muscleGroup: rex.muscleGroup,
          loadType: rex.loadType,
          groupType: rex.groupType,
          notes: '',
          notesFa: '',
          sets,
        };
      });

      const stats = computeSessionStats(exList);
      const now = Date.now();
      return {
        id: makeSafeId('session'),
        userId: effectiveUid,
        routineId: routine.id,
        routineTitle: routine.title,
        routineTitleFa: routine.titleFa,
        dateStr: todayIsoDate(),
        dateLabel: '',
        isFinished: false,
        durationSec: 0,
        totalVolume: stats.totalVolume,
        totalSets: stats.totalSets,
        completedSets: stats.completedSets,
        feeling: 'moderate',
        notes: '',
        notesFa: '',
        exercises: exList,
        createdAtMs: now,
        updatedAtMs: now,
      };
    },
    [sessions, effectiveUid]
  );

  const handleStartRoutine = (routine: Routine) => {
    setEditingExistingId(null);
    setActiveDraft(buildDraftFromRoutine(routine));
    setActiveTab('today');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartEmpty = () => {
    const now = Date.now();
    setEditingExistingId(null);
    setActiveDraft({
      id: makeSafeId('session'),
      userId: effectiveUid,
      routineId: '',
      routineTitle: 'Freestyle Workout',
      routineTitleFa: 'تمرین آزاد',
      dateStr: todayIsoDate(),
      dateLabel: '',
      isFinished: false,
      durationSec: 0,
      totalVolume: 0,
      totalSets: 0,
      completedSets: 0,
      feeling: 'moderate',
      notes: '',
      notesFa: '',
      exercises: [],
      createdAtMs: now,
      updatedAtMs: now,
    });
    setActiveTab('today');
  };

  const handleFinishDraft = async (draft: WorkoutSession) => {
    const isEditing = Boolean(editingExistingId);
    const existingLogIds = isEditing
      ? exerciseLogs.filter((l) => l.sessionId === draft.id).map((l) => l.id)
      : [];

    if (user) {
      const savedLogs = await saveSessionWithLogsCloud(user.uid, draft, existingLogIds, !isEditing);
      setSessions((prev) => {
        const filtered = prev.filter((s) => s.id !== draft.id);
        return [{ ...draft, userId: user.uid }, ...filtered].sort((a, b) =>
          b.dateStr.localeCompare(a.dateStr)
        );
      });
      setExerciseLogs((prev) => {
        const filtered = prev.filter((l) => l.sessionId !== draft.id);
        return [...savedLogs, ...filtered].sort((a, b) => b.dateStr.localeCompare(a.dateStr));
      });
    } else {
      const localLogs = buildExerciseLogsForSession({ ...draft, userId: 'local' });
      setSessions((prev) => {
        const filtered = prev.filter((s) => s.id !== draft.id);
        return [draft, ...filtered].sort((a, b) => b.dateStr.localeCompare(a.dateStr));
      });
      setExerciseLogs((prev) => {
        const filtered = prev.filter((l) => l.sessionId !== draft.id);
        return [...localLogs, ...filtered].sort((a, b) => b.dateStr.localeCompare(a.dateStr));
      });
    }

    setActiveDraft(null);
    setEditingExistingId(null);
    showToast(isEditing ? copy.toastSessionUpdated : copy.toastWorkoutSaved);
    setActiveTab('progress');
  };

  const handleEditSession = (session: WorkoutSession) => {
    setEditingExistingId(session.id);
    setActiveDraft(structuredClone(session));
    setActiveTab('today');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteSession = async (sessionId: string) => {
    const logIds = exerciseLogs.filter((l) => l.sessionId === sessionId).map((l) => l.id);
    if (user) {
      await deleteSessionCloud(user.uid, sessionId, logIds);
    }
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    setExerciseLogs((prev) => prev.filter((l) => l.sessionId !== sessionId));
    showToast(copy.toastSessionDeleted);
  };

  const handleSaveRoutine = async (routine: Routine, isNew: boolean) => {
    const target: Routine = { ...routine, userId: effectiveUid };
    if (user) {
      await saveRoutineCloud(user.uid, target, isNew);
    }
    setRoutines((prev) => {
      const filtered = prev.filter((r) => r.id !== target.id);
      return [...filtered, target].sort((a, b) => a.dayNumber - b.dayNumber);
    });
    showToast(isNew ? copy.toastRoutineAdded : copy.toastRoutineUpdated);
  };

  const handleDeleteRoutine = async (routineId: string) => {
    if (user) {
      await deleteRoutineCloud(user.uid, routineId);
    }
    setRoutines((prev) => prev.filter((r) => r.id !== routineId));
    showToast(copy.toastRoutineDeleted);
  };

  const handleSaveNote = async (note: TrainingNote, isNew: boolean) => {
    const target: TrainingNote = { ...note, userId: effectiveUid };
    if (user) {
      await saveNoteCloud(user.uid, target, isNew);
    }
    setNotes((prev) => {
      const filtered = prev.filter((n) => n.id !== target.id);
      return [target, ...filtered];
    });
    showToast(isNew ? copy.toastNoteSaved : copy.toastNoteUpdated);
  };

  const handleDeleteNote = async (noteId: string) => {
    if (user) {
      await deleteNoteCloud(user.uid, noteId);
    }
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
    showToast(copy.toastNoteDeleted);
  };

  const handleUpdateSettings = async (patch: Partial<UserSettings>) => {
    const next = { ...settings, ...patch, updatedAtMs: Date.now() };
    setSettings(next);
    if (user) {
      await saveSettingsCloud(user.uid, patch);
    }
    const nextCopy = patch.language ? t(patch.language) : copy;
    showToast(nextCopy.saved);
  };

  const handleSaveBodyProfile = async (next: BodyProfile) => {
    const target: BodyProfile = { ...next, userId: effectiveUid, updatedAtMs: Date.now() };
    setBodyProfile(target);
    saveLocalBodyProfile(target);
    if (user) {
      await saveBodyProfileCloud(user.uid, target);
    }
    showToast(copy.saved);
  };

  const handleAddRecommendedPlan = async (newRoutines: Routine[]) => {
    const stamped = newRoutines.map((r) => ({ ...r, userId: effectiveUid }));
    if (user) {
      for (const r of stamped) {
        await saveRoutineCloud(user.uid, r, true);
      }
    }
    setRoutines((prev) => [...prev, ...stamped]);
    showToast(copy.planCreatedToast);
    setActiveTab('routines');
  };

  const handleSaveCustomExercise = async (ex: CustomExercise, targetRoutineId?: string) => {
    const stamped: CustomExercise = { ...ex, userId: effectiveUid };
    if (user) {
      await saveCustomExerciseCloud(user.uid, stamped, true);
    }
    setCustomExercises((prev) => [stamped, ...prev.filter((item) => item.id !== stamped.id)]);

    if (targetRoutineId) {
      const rex: RoutineExercise = {
        id: makeSafeId('ex'),
        key: stamped.key,
        name: stamped.name,
        nameFa: stamped.nameFa || stamped.name,
        muscleGroup: stamped.muscleGroups[0] || 'Other',
        muscleGroups: stamped.muscleGroups,
        loadType: stamped.loadType,
        groupType: stamped.groupType,
        targetSets: stamped.targetSets,
        targetReps: stamped.targetReps,
        defaultWeights: Array.from({ length: stamped.targetSets }, () => stamped.defaultWeight),
        notes: stamped.notes,
        notesFa: stamped.notesFa || stamped.notes,
      };

      if (targetRoutineId === '__new_day__') {
        const nextDay = routines.length > 0 ? Math.max(...routines.map((r) => r.dayNumber)) + 1 : 1;
        const now = Date.now();
        const primaryMuscleEn = stamped.muscleGroups[0] || 'Focus';
        const primaryMuscleFa = localizeMuscle(primaryMuscleEn, 'fa');
        const newRoutine: Routine = {
          id: makeSafeId('routine'),
          userId: effectiveUid,
          dayNumber: nextDay,
          planName: 'Custom Plan',
          planNameFa: 'برنامه اختصاصی',
          title: `Day ${nextDay} — ${primaryMuscleEn}`,
          titleFa: `روز ${nextDay} — ${primaryMuscleFa}`,
          focus: stamped.muscleGroups.join(', '),
          focusFa: stamped.muscleGroups.map((m) => localizeMuscle(m, 'fa')).join('، '),
          originalDateLabel: '',
          notes: '',
          notesFa: '',
          exerciseCount: 1,
          exercises: [rex],
          createdAtMs: now,
          updatedAtMs: now,
        };
        if (user) {
          await saveRoutineCloud(user.uid, newRoutine, true);
        }
        setRoutines((prev) => [...prev, newRoutine].sort((a, b) => a.dayNumber - b.dayNumber));
      } else {
        const existing = routines.find((r) => r.id === targetRoutineId);
        if (existing) {
          const updated: Routine = {
            ...existing,
            exercises: [...existing.exercises, rex],
            exerciseCount: existing.exercises.length + 1,
            updatedAtMs: Date.now(),
          };
          if (user) {
            await saveRoutineCloud(user.uid, updated, false);
          }
          setRoutines((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
        }
      }
      showToast(copy.movementAddedToDayToast);
    } else {
      showToast(copy.movementSavedToast);
    }
  };

  const handleDeleteCustomExercise = async (exerciseId: string) => {
    if (user) {
      await deleteCustomExerciseCloud(user.uid, exerciseId);
    }
    setCustomExercises((prev) => prev.filter((item) => item.id !== exerciseId));
    showToast(copy.movementDeletedToast);
  };

  const handleImportPlanBundle = async (bundle: ImportedPlanResult) => {
    const existingKeys = new Set(customExercises.map((e) => e.key));
    const newCustom = bundle.customExercises
      .filter((e) => !existingKeys.has(e.key))
      .map((e) => ({ ...e, userId: effectiveUid }));
    const stampedRoutines = bundle.routines.map((r) => ({ ...r, userId: effectiveUid }));

    if (user) {
      for (const cex of newCustom) {
        await saveCustomExerciseCloud(user.uid, cex, true);
      }
      for (const rt of stampedRoutines) {
        await saveRoutineCloud(user.uid, rt, true);
      }
    }
    if (newCustom.length > 0) {
      setCustomExercises((prev) => [...newCustom, ...prev]);
    }
    setRoutines((prev) => [...prev, ...stampedRoutines].sort((a, b) => a.dayNumber - b.dayNumber));
    setPendingSharedPlan(null);
    if (window.location.hash.includes('#plan=')) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
    showToast(copy.planImportedToast);
    setActiveTab('routines');
  };

  const handleStartTargetedWorkout = (muscles: string[]) => {
    const exList = buildTargetedSessionExercises(muscles);
    const stats = computeSessionStats(exList);
    const now = Date.now();
    const labelEn = muscles.slice(0, 2).join(' & ');
    const labelFa = muscles
      .slice(0, 2)
      .map((m) => localizeMuscle(m, 'fa'))
      .join(' و ');
    setEditingExistingId(null);
    setActiveDraft({
      id: makeSafeId('session'),
      userId: effectiveUid,
      routineId: '',
      routineTitle: `${t('en').targetedWorkoutTitle}: ${labelEn}`,
      routineTitleFa: `${t('fa').targetedWorkoutTitle}: ${labelFa}`,
      dateStr: todayIsoDate(),
      dateLabel: '',
      isFinished: false,
      durationSec: 0,
      totalVolume: stats.totalVolume,
      totalSets: stats.totalSets,
      completedSets: stats.completedSets,
      feeling: 'moderate',
      notes: '',
      notesFa: '',
      exercises: exList,
      createdAtMs: now,
      updatedAtMs: now,
    });
    setActiveTab('today');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      showToast(copy.toastSignedIn);
    } catch (err) {
      console.error(err);
      showToast(copy.toastSignInFailed);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setActiveDraft(null);
    setEditingExistingId(null);
    showToast(copy.toastSignedOut);
  };

  const handleImportStarter = async () => {
    if (!user) return;
    setLoadingCloud(true);
    try {
      const snap = await importStarterDataToCloud(user.uid);
      setSettings(snap.settings);
      setRoutines(snap.routines);
      setSessions(snap.sessions);
      setExerciseLogs(snap.exerciseLogs);
      setNotes(snap.notes);
      showToast(copy.toastStarterImported);
    } finally {
      setLoadingCloud(false);
    }
  };

  const handleExportJson = () => {
    const payload = JSON.stringify({ settings, routines, sessions, notes }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `setledger-backup-${todayIsoDate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(copy.toastBackupDownloaded);
  };

  const navItems: Array<{ id: NavTab; label: string; icon: typeof Dumbbell }> = [
    { id: 'today', label: copy.navToday, icon: Dumbbell },
    { id: 'routines', label: copy.navRoutines, icon: ListChecks },
    { id: 'progress', label: copy.navProgress, icon: TrendingUp },
    { id: 'guide', label: copy.navGuide, icon: BookOpen },
    { id: 'notes', label: copy.navNotes, icon: BookText },
  ];

  const primaryCtaAction = () => {
    if (activeDraft) {
      setActiveTab('today');
      return;
    }
    const sorted = [...routines].sort((a, b) => a.dayNumber - b.dayNumber);
    if (sorted.length > 0) {
      const last = sessions[0];
      const idx = last ? sorted.findIndex((r) => r.id === last.routineId) : -1;
      const next = idx >= 0 ? sorted[(idx + 1) % sorted.length] : sorted[0];
      handleStartRoutine(next);
    } else {
      handleStartEmpty();
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
      {/* 3-Zone Top Bar Contract (compact 52px on mobile, 64px on desktop) */}
      <header className="sticky top-0 z-30 h-[52px] md:h-16 bg-white/90 dark:bg-[#0B0F17]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            {copy.brand}
          </button>

          {/* Zone 2: Desktop single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-teal-600 dark:border-teal-400 text-slate-900 dark:text-slate-100'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <button
            type="button"
            onClick={primaryCtaAction}
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
          >
            {activeDraft ? copy.resumeWorkout : copy.startWorkout}
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-5 md:py-8 pb-24 md:pb-12">
        {/* Subtle workspace quick language toggle (strict single-language switch without crowding header) */}
        <div className="flex justify-end mb-3">
          <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 text-[11px] font-medium">
            {(['en', 'fa'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => void handleUpdateSettings({ language: l })}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  settings.language === l
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {l === 'en' ? 'EN' : 'فارسی'}
              </button>
            ))}
          </div>
        </div>

        {/* Incoming Shared Plan Banner (never auto-imports without explicit click) */}
        {pendingSharedPlan && (
          <div className="mb-6 bg-white dark:bg-[#121826] border-2 border-teal-500/60 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {copy.receivedPlanTitle}:{' '}
                <span className="text-teal-700 dark:text-teal-400">
                  {settings.language === 'fa'
                    ? pendingSharedPlan.planNameFa || pendingSharedPlan.planName
                    : pendingSharedPlan.planName}
                </span>
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {copy.receivedPlanBody} ({formatNum(pendingSharedPlan.routines.length, settings.language)}{' '}
                {copy.daysInRotation})
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPendingSharedPlan(null);
                  window.history.replaceState(
                    null,
                    '',
                    `${window.location.pathname}${window.location.search}`
                  );
                }}
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium min-h-[42px]"
              >
                {copy.dismiss}
              </button>
              <button
                type="button"
                onClick={() => void handleImportPlanBundle(pendingSharedPlan)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap min-h-[42px]"
              >
                <UploadCloud className="w-4 h-4" />
                {copy.addReceivedPlan}
              </button>
            </div>
          </div>
        )}

        {/* Cloud brand-new account explicit import banner (no auto-seeding!) */}
        {authReady && user && !loadingCloud && !settings.seedImported && routines.length === 0 && (
          <div className="mb-6 bg-white dark:bg-[#121826] border border-teal-500/40 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {copy.emptyCloudTitle}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {copy.emptyCloudBody}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleImportStarter()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <UploadCloud className="w-4 h-4" />
              {copy.importStarter}
            </button>
          </div>
        )}

        {loadingCloud ? (
          <div className="space-y-4">
            <div className="h-44 rounded-2xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="h-24 rounded-2xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse" />
              <div className="h-24 rounded-2xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse" />
              <div className="h-24 rounded-2xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse" />
            </div>
          </div>
        ) : (
          <>
            {activeTab === 'today' && (
              <TodayView
                routines={routines}
                sessions={sessions}
                exerciseLogs={exerciseLogs}
                activeDraft={activeDraft}
                unit={settings.unit}
                language={settings.language}
                defaultRestSec={settings.defaultRestSec}
                editingExistingId={editingExistingId}
                onStartRoutine={handleStartRoutine}
                onStartEmpty={handleStartEmpty}
                onUpdateDraft={setActiveDraft}
                onFinishDraft={handleFinishDraft}
                onDiscardDraft={() => {
                  setActiveDraft(null);
                  setEditingExistingId(null);
                }}
              />
            )}

            {activeTab === 'routines' && (
              <RoutinesView
                routines={routines}
                customExercises={customExercises}
                userId={effectiveUid}
                unit={settings.unit}
                language={settings.language}
                onStartRoutine={handleStartRoutine}
                onSaveRoutine={handleSaveRoutine}
                onDeleteRoutine={handleDeleteRoutine}
                onImportPlanBundle={handleImportPlanBundle}
                onNotify={showToast}
              />
            )}

            {activeTab === 'progress' && (
              <ProgressView
                routines={routines}
                sessions={sessions}
                exerciseLogs={exerciseLogs}
                customExercises={customExercises}
                bodyProfile={bodyProfile}
                userId={effectiveUid}
                initialSubTab={progressSubTab}
                unit={settings.unit}
                language={settings.language}
                darkMode={darkMode}
                onEditSession={handleEditSession}
                onDeleteSession={handleDeleteSession}
                onSaveBodyProfile={handleSaveBodyProfile}
                onAddRecommendedPlan={handleAddRecommendedPlan}
                onStartTargetedWorkout={handleStartTargetedWorkout}
                onSaveCustomExercise={handleSaveCustomExercise}
                onDeleteCustomExercise={handleDeleteCustomExercise}
              />
            )}

            {activeTab === 'guide' && (
              <GuideView
                language={settings.language}
                onNavigate={(tab, sub) => {
                  if (sub) setProgressSubTab(sub);
                  setActiveTab(tab);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            )}

            {activeTab === 'notes' && (
              <NotesView
                notes={notes}
                userId={effectiveUid}
                isSignedIn={Boolean(user)}
                userEmail={user?.email || null}
                settings={settings}
                darkMode={darkMode}
                onToggleDarkMode={() => setDarkMode((v) => !v)}
                onSaveNote={handleSaveNote}
                onDeleteNote={handleDeleteNote}
                onUpdateSettings={handleUpdateSettings}
                onSignIn={handleSignIn}
                onSignOut={handleSignOut}
                onImportStarter={handleImportStarter}
                onExportJson={handleExportJson}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Tab Bar (56px height; total mobile sticky = 52 + 56 = 108px <= 15% cap) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0B0F17]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe">
        <div className="grid grid-cols-5 h-[56px]">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'text-teal-600 dark:text-teal-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
                <span className="text-[10px] font-medium leading-none whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Quiet Toast Feedback */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium shadow-lg whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SetLedgerApp />
    </ErrorBoundary>
  );
}
