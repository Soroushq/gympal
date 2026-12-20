import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Minus,
  Plus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatNum, localizeMuscle, localizeUnit, t } from '../lib/i18n';
import {
  isSoundEnabled,
  playCardShuffle,
  playRepDing,
  playSetConfirmChime,
  playWeightTick,
  setSoundEnabled,
} from '../lib/soundEffects';
import {
  computeSetOutcome,
  formatWeight,
  fromDisplayWeight,
  pickText,
  toDisplayWeight,
  type AppLanguage,
  type LoggedSet,
  type SessionExercise,
  type WeightUnit,
  type WorkoutSession,
} from '../types/workout';

interface GuidedSetLoggerProps {
  exercises: SessionExercise[];
  prevByExerciseKey: Map<
    string,
    { session: WorkoutSession; exercise: SessionExercise; bestWeight: number; bestReps: number }
  >;
  unit: WeightUnit;
  language: AppLanguage;
  onUpdateSet: (exIdx: number, setIdx: number, patch: Partial<LoggedSet>) => void;
  onAddSet: (exIdx: number) => void;
  onOpenFinish?: () => void;
}

interface FlatSetItem {
  exIdx: number;
  setIdx: number;
  ex: SessionExercise;
  set: LoggedSet;
  prevSet: LoggedSet | null;
}

type ShufflePhase = 'idle' | 'out-next' | 'out-prev' | 'in-next' | 'in-prev';

export function GuidedSetLogger({
  exercises,
  prevByExerciseKey,
  unit,
  language,
  onUpdateSet,
  onAddSet,
}: GuidedSetLoggerProps) {
  const copy = t(language);
  const unitLabel = localizeUnit(unit, language);
  const isRtl = language === 'fa';
  const stepMainKg = unit === 'lb' ? fromDisplayWeight(5, 'lb') : 2.5;
  const stepFineKg = unit === 'lb' ? fromDisplayWeight(2.5, 'lb') : 1;

  const flatSets = useMemo<FlatSetItem[]>(() => {
    const out: FlatSetItem[] = [];
    exercises.forEach((ex, exIdx) => {
      const prevDone = prevByExerciseKey.get(ex.key)?.exercise.sets.filter((s) => s.completed) || [];
      ex.sets.forEach((set, setIdx) => {
        out.push({
          exIdx,
          setIdx,
          ex,
          set,
          prevSet: prevDone[setIdx] || null,
        });
      });
    });
    return out;
  }, [exercises, prevByExerciseKey]);

  const firstUnfinishedIdx = useMemo(() => {
    const found = flatSets.findIndex((item) => !item.set.completed);
    return found === -1 ? Math.max(0, flatSets.length - 1) : found;
  }, [flatSets]);

  const [cursor, setCursor] = useState<number>(firstUnfinishedIdx);
  const [showNoteInput, setShowNoteInput] = useState<boolean>(false);
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [shufflePhase, setShufflePhase] = useState<ShufflePhase>('idle');
  const [repPulse, setRepPulse] = useState<{ key: number; delta: number }>({ key: 0, delta: 0 });
  const [weightPulseKey, setWeightPulseKey] = useState<number>(0);

  // Pointer swipe state
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const pointerStartRef = useRef<{ x: number; y: number; id: number } | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  // Keep cursor bounded if sets are added/removed
  useEffect(() => {
    if (flatSets.length === 0) return;
    if (cursor >= flatSets.length) {
      setCursor(flatSets.length - 1);
    }
  }, [flatSets.length, cursor]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) window.clearTimeout(transitionTimerRef.current);
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    };
  }, []);

  const allCompleted = flatSets.length > 0 && flatSets.every((i) => i.set.completed);

  if (flatSets.length === 0) {
    return null;
  }

  const prevItem = cursor > 0 ? flatSets[cursor - 1] : null;
  const current = flatSets[cursor] || flatSets[0];
  const nextItem = cursor < flatSets.length - 1 ? flatSets[cursor + 1] : null;

  const displayW = toDisplayWeight(current.set.weight, unit);
  const isLastOfExercise = !nextItem || nextItem.exIdx !== current.exIdx;
  const isVeryLast = !nextItem;

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    if (next) {
      playRepDing(true);
    }
  };

  const shuffleTo = (targetIdx: number, direction: 'next' | 'prev', playShuffleAudio = true) => {
    if (targetIdx < 0 || targetIdx >= flatSets.length || targetIdx === cursor) return;
    if (shufflePhase !== 'idle') return;
    if (playShuffleAudio) playCardShuffle();
    setShowNoteInput(false);
    setDragOffset({ x: 0, y: 0 });
    setShufflePhase(direction === 'next' ? 'out-next' : 'out-prev');
    if (transitionTimerRef.current) window.clearTimeout(transitionTimerRef.current);
    transitionTimerRef.current = window.setTimeout(() => {
      setCursor(targetIdx);
      setShufflePhase(direction === 'next' ? 'in-next' : 'in-prev');
      transitionTimerRef.current = window.setTimeout(() => {
        setShufflePhase('idle');
      }, 280);
    }, 175);
  };

  const nudgeReps = (delta: number) => {
    const nextReps = Math.max(0, current.set.reps + delta);
    if (nextReps === current.set.reps && delta < 0) return;
    onUpdateSet(current.exIdx, current.setIdx, { reps: nextReps });
    playRepDing(delta > 0);
    setRepPulse((prev) => ({ key: prev.key + 1, delta }));
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => {
      setRepPulse((prev) => ({ ...prev, delta: 0 }));
    }, 520);
  };

  const nudgeWeight = (deltaKg: number) => {
    const nextWeight = Math.max(0, Math.round((current.set.weight + deltaKg) * 100) / 100);
    if (nextWeight === current.set.weight && deltaKg < 0) return;
    onUpdateSet(current.exIdx, current.setIdx, { weight: nextWeight });
    playWeightTick(deltaKg > 0);
    setWeightPulseKey((k) => k + 1);
  };

  const handleConfirm = () => {
    onUpdateSet(current.exIdx, current.setIdx, {
      completed: true,
      rir: current.set.rir === null ? 2 : current.set.rir,
    });
    playSetConfirmChime();
    if (nextItem) {
      shuffleTo(cursor + 1, 'next', false);
    }
  };

  // Pointer/Touch swipe handlers on the active set card
  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if (shufflePhase !== 'idle') return;
    const target = e.target as HTMLElement;
    if (target.closest('button, input, textarea, select')) return;
    pointerStartRef.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    setDragOffset({ x: Math.max(-130, Math.min(130, dx)), y: Math.max(-36, Math.min(36, dy * 0.35)) });
  };

  const endSwipe = (e: PointerEvent<HTMLElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId) return;
    pointerStartRef.current = null;
    setIsDragging(false);
    const dx = e.clientX - start.x;
    const swipeThreshold = 68;
    // In LTR: swipe left -> next, swipe right -> prev. Mirror in RTL.
    const nextSwipe = isRtl ? dx > swipeThreshold : dx < -swipeThreshold;
    const prevSwipe = isRtl ? dx < -swipeThreshold : dx > swipeThreshold;
    if (nextSwipe && nextItem) {
      shuffleTo(cursor + 1, 'next');
    } else if (prevSwipe && prevItem) {
      shuffleTo(cursor - 1, 'prev');
    } else {
      setDragOffset({ x: 0, y: 0 });
    }
  };

  const feedbackOptions: Array<{
    val: number;
    label: string;
    activeCls: string;
    idleCls: string;
  }> = [
    {
      val: 3,
      label: copy.fbEasy,
      activeCls: 'bg-emerald-600 border-emerald-600 text-white shadow-sm',
      idleCls:
        'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/60',
    },
    {
      val: 2,
      label: copy.fbOk,
      activeCls: 'bg-teal-600 border-teal-600 text-white shadow-sm',
      idleCls:
        'border-teal-200 dark:border-teal-900/70 bg-teal-50/60 dark:bg-teal-950/30 text-teal-800 dark:text-teal-300 hover:bg-teal-100/80 dark:hover:bg-teal-950/60',
    },
    {
      val: 0,
      label: copy.fbHard,
      activeCls: 'bg-amber-600 border-amber-600 text-white shadow-sm',
      idleCls:
        'border-amber-200 dark:border-amber-900/70 bg-amber-50/60 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100/80 dark:hover:bg-amber-950/60',
    },
  ];

  const quickCues = [
    copy.quickCuePause,
    copy.quickCueGrip,
    copy.quickCueDrop,
    copy.quickCueForm,
  ];

  const appendQuickCue = (cue: string) => {
    const existing = (current.set.note || '').trim();
    if (existing.toLowerCase().includes(cue.toLowerCase())) return;
    const nextNote = existing ? `${existing} · ${cue}` : cue;
    onUpdateSet(current.exIdx, current.setIdx, { note: nextNote });
  };

  const feedbackSummary = (rir: number | null) => {
    if (rir === -1) return copy.fbMissed;
    if (rir === 0 || rir === 1) return copy.fbHard;
    if (rir === 2) return copy.fbOk;
    if (rir !== null && rir >= 3) return copy.fbEasy;
    return '';
  };

  const currentOutcome = current.set.completed
    ? computeSetOutcome(current.set, current.prevSet)
    : null;

  const shuffleClass =
    shufflePhase === 'out-next'
      ? 'animate-shuffle-out-next'
      : shufflePhase === 'out-prev'
        ? 'animate-shuffle-out-prev'
        : shufflePhase === 'in-next'
          ? 'animate-shuffle-in-next'
          : shufflePhase === 'in-prev'
            ? 'animate-shuffle-in-prev'
            : '';

  const dragStyle =
    isDragging && shufflePhase === 'idle'
      ? {
          transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0) rotate(${dragOffset.x * 0.03}deg)`,
          transition: 'none',
        }
      : shufflePhase === 'idle'
        ? {
            transform: 'translate3d(0, 0, 0) rotate(0deg)',
            transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
          }
        : undefined;

  return (
    <div className="space-y-3">
      {/* Compact All-Sets Controls + Sound Toggle */}
      <div className="flex items-center justify-between gap-2 px-1">
        <button
          type="button"
          disabled={!prevItem}
          onClick={() => prevItem && shuffleTo(cursor - 1, 'prev')}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30 min-h-[38px]"
        >
          {isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          {copy.prev}
        </button>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
            {formatNum(cursor + 1, language)} {copy.setOfTotal} {formatNum(flatSets.length, language)}
          </span>
          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundOn ? copy.soundOn : copy.soundOff}
            title={soundOn ? copy.soundOn : copy.soundOff}
            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center transition-colors ${
              soundOn
                ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
            }`}
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>

        <button
          type="button"
          disabled={!nextItem}
          onClick={() => nextItem && shuffleTo(cursor + 1, 'next')}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30 min-h-[38px]"
        >
          {copy.nextSetLabel}
          {isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>
      </div>

      {/* All sets done celebration banner */}
      {allCompleted && (
        <div className="bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900 rounded-2xl px-4 py-3 text-center space-y-0.5">
          <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
            {copy.allSetsDoneTitle}
          </p>
          <p className="text-xs text-emerald-700 dark:text-emerald-300">{copy.allSetsDoneBody}</p>
        </div>
      )}

      {/* 1. PREVIOUS SET (Smaller, subdued, tap to shuffle back) */}
      {prevItem && (
        <button
          type="button"
          onClick={() => shuffleTo(cursor - 1, 'prev')}
          className="w-full text-start bg-white/75 dark:bg-[#121826]/70 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 transition-all hover:opacity-100 opacity-80 min-h-[54px] active:scale-[0.99]"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {copy.previousSetLabel} · {copy.setLabel} {formatNum(prevItem.setIdx + 1, language)}
            </p>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
              {pickText(language, prevItem.ex.name, prevItem.ex.nameFa)}
            </p>
          </div>
          <div className="text-end shrink-0 space-y-0.5">
            <p className="font-mono text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-200">
              {formatNum(formatWeight(prevItem.set.weight, unit), language)} {unitLabel} ×{' '}
              {formatNum(prevItem.set.reps, language)}
            </p>
            <p className="text-[11px] text-teal-700 dark:text-teal-400">
              {prevItem.set.completed ? copy.confirmedLabel : copy.tapToJump}
              {feedbackSummary(prevItem.set.rir) ? ` · ${feedbackSummary(prevItem.set.rir)}` : ''}
            </p>
          </div>
        </button>
      )}

      {/* 2. STACKED CARD DECK WRAPPER + SWIPEABLE CURRENT SET CARD */}
      <div className="relative pb-2.5">
        {/* Stacked shadow cards peeking behind to reinforce the shuffle deck feel */}
        {nextItem && (
          <div
            aria-hidden="true"
            className="absolute inset-x-3 bottom-0 top-3 rounded-3xl bg-slate-200/70 dark:bg-slate-800/70 border border-slate-300/60 dark:border-slate-700/60 pointer-events-none"
          />
        )}
        {cursor < flatSets.length - 2 && (
          <div
            aria-hidden="true"
            className="absolute inset-x-6 bottom-[-4px] top-5 rounded-3xl bg-slate-200/45 dark:bg-slate-800/40 pointer-events-none"
          />
        )}

        <section
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endSwipe}
          onPointerCancel={endSwipe}
          style={dragStyle}
          className={`relative z-10 touch-pan-y select-none cursor-grab active:cursor-grabbing bg-white dark:bg-[#121826] border-2 border-teal-500/70 dark:border-teal-500/60 rounded-3xl p-5 sm:p-6 space-y-5 shadow-md will-change-transform ${shuffleClass}`}
        >
          {/* Exercise Heading & Set Counter */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                {copy.currentSetLabel} · {copy.setLabel} {formatNum(current.setIdx + 1, language)}{' '}
                {copy.setOfTotal} {formatNum(current.ex.sets.length, language)}
              </p>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                {pickText(language, current.ex.name, current.ex.nameFa)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {localizeMuscle(current.ex.muscleGroup, language)} ·{' '}
                {current.ex.loadType === 'per_side'
                  ? copy.perSide
                  : current.ex.loadType === 'bodyweight'
                    ? copy.bodyweight
                    : copy.total}
                {current.prevSet && (
                  <>
                    {' '}
                    · {copy.lastTimeShort}:{' '}
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                      {formatNum(formatWeight(current.prevSet.weight, unit), language)} {unitLabel} ×{' '}
                      {formatNum(current.prevSet.reps, language)}
                    </span>
                  </>
                )}
              </p>
            </div>
            {current.set.completed && (
              <span className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <Check className="w-4 h-4" />
                {currentOutcome === 'heavier'
                  ? copy.outcomeHeavier
                  : currentOutcome === 'more_reps'
                    ? copy.outcomeMoreReps
                    : copy.confirmedLabel}
              </span>
            )}
          </div>

          {/* Big Weight & Reps Steppers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Weight Control */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {copy.weight} ({unitLabel})
                </span>
                <div className="flex items-center gap-1 text-[11px] font-mono tabular-nums">
                  <button
                    type="button"
                    onClick={() => nudgeWeight(-stepFineKg)}
                    className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition-transform"
                  >
                    −{formatNum(unit === 'lb' ? 2.5 : 1, language)}
                  </button>
                  <button
                    type="button"
                    onClick={() => nudgeWeight(stepFineKg)}
                    className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition-transform"
                  >
                    +{formatNum(unit === 'lb' ? 2.5 : 1, language)}
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0B0F17] p-1.5 gap-2">
                <button
                  type="button"
                  aria-label={`${copy.weight} -${unit === 'lb' ? 5 : 2.5}`}
                  onClick={() => nudgeWeight(-stepMainKg)}
                  className="w-14 h-14 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-800 dark:text-slate-100 active:scale-90 transition-transform shrink-0"
                >
                  <Minus className="w-5 h-5" />
                </button>
                <div className="relative flex-1 min-w-0 flex items-center justify-center">
                  <input
                    key={weightPulseKey}
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    min="0"
                    value={displayW === 0 ? '' : displayW}
                    placeholder="0"
                    onChange={(e) => {
                      const raw = e.target.value;
                      const kg = raw === '' ? 0 : fromDisplayWeight(Number(raw), unit);
                      onUpdateSet(current.exIdx, current.setIdx, { weight: Math.max(0, kg) });
                    }}
                    className={`w-full text-center font-mono text-3xl font-bold tabular-nums bg-transparent focus:outline-none text-slate-900 dark:text-slate-100 min-w-0 ${
                      weightPulseKey > 0 ? 'animate-rep-ding' : ''
                    }`}
                  />
                </div>
                <button
                  type="button"
                  aria-label={`${copy.weight} +${unit === 'lb' ? 5 : 2.5}`}
                  onClick={() => nudgeWeight(stepMainKg)}
                  className="w-14 h-14 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-800 dark:text-slate-100 active:scale-90 transition-transform shrink-0"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Reps Control with "Ding" Pop + Expanding Ring Ripple + Floating +1/-1 */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {copy.reps}
                </span>
                <div className="flex items-center gap-1 text-[11px] font-mono tabular-nums">
                  <button
                    type="button"
                    onClick={() => nudgeReps(-2)}
                    className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition-transform"
                  >
                    −{formatNum(2, language)}
                  </button>
                  <button
                    type="button"
                    onClick={() => nudgeReps(2)}
                    className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition-transform"
                  >
                    +{formatNum(2, language)}
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0B0F17] p-1.5 gap-2">
                <button
                  type="button"
                  aria-label={`${copy.reps} -1`}
                  onClick={() => nudgeReps(-1)}
                  className="w-14 h-14 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-800 dark:text-slate-100 active:scale-90 transition-transform shrink-0"
                >
                  <Minus className="w-5 h-5" />
                </button>

                <div className="relative flex-1 min-w-0 flex items-center justify-center overflow-visible">
                  {/* Expanding Ding Ripple Ring */}
                  {repPulse.key > 0 && repPulse.delta !== 0 && (
                    <span
                      key={`ring-${repPulse.key}`}
                      aria-hidden="true"
                      className={`pointer-events-none absolute w-12 h-12 rounded-full border-2 animate-ding-ripple ${
                        repPulse.delta > 0 ? 'border-teal-500' : 'border-amber-500'
                      }`}
                    />
                  )}
                  {/* Floating +1 / +2 / -1 */}
                  {repPulse.key > 0 && repPulse.delta !== 0 && (
                    <span
                      key={`float-${repPulse.key}`}
                      aria-hidden="true"
                      className={`pointer-events-none absolute -top-4 font-mono text-xs font-bold tabular-nums animate-ding-float ${
                        repPulse.delta > 0
                          ? 'text-teal-600 dark:text-teal-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {repPulse.delta > 0 ? '+' : '−'}
                      {formatNum(Math.abs(repPulse.delta), language)}
                    </span>
                  )}

                  <input
                    key={`rep-val-${repPulse.key}`}
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={current.set.reps === 0 ? '' : current.set.reps}
                    placeholder="0"
                    onChange={(e) => {
                      const next = Math.max(0, Math.round(Number(e.target.value) || 0));
                      onUpdateSet(current.exIdx, current.setIdx, { reps: next });
                    }}
                    className={`relative z-10 w-full text-center font-mono text-3xl font-bold tabular-nums bg-transparent focus:outline-none text-slate-900 dark:text-slate-100 min-w-0 ${
                      repPulse.key > 0 ? 'animate-rep-ding' : ''
                    }`}
                  />
                </div>

                <button
                  type="button"
                  aria-label={`${copy.reps} +1`}
                  onClick={() => nudgeReps(1)}
                  className="w-14 h-14 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-700 dark:text-teal-300 active:scale-90 transition-transform shrink-0"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          {/* Quick Feedback Buttons ("Was easy! / Was OK! / Was hard!") */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {copy.feedbackPrompt}
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateSet(current.exIdx, current.setIdx, {
                    rir: current.set.rir === -1 ? null : -1,
                  })
                }
                className={`text-[11px] font-medium px-2 py-0.5 rounded-lg transition-colors ${
                  current.set.rir === -1
                    ? 'bg-rose-600 text-white'
                    : 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                }`}
              >
                {copy.fbMissed}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {feedbackOptions.map((opt) => {
                const active =
                  opt.val === 0
                    ? current.set.rir === 0 || current.set.rir === 1
                    : opt.val === 3
                      ? current.set.rir !== null && current.set.rir >= 3
                      : current.set.rir === opt.val;
                return (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() =>
                      onUpdateSet(current.exIdx, current.setIdx, { rir: active ? null : opt.val })
                    }
                    className={`py-3 px-2 rounded-2xl border text-xs sm:text-sm font-semibold transition-all active:scale-[0.97] min-h-[48px] ${
                      active ? opt.activeCls : opt.idleCls
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Small Note + 1-Tap Quick Cue Chips */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowNoteInput((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-teal-600 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                {copy.setNoteToggle}
              </button>
              {quickCues.map((cue) => (
                <button
                  key={cue}
                  type="button"
                  onClick={() => appendQuickCue(cue)}
                  className="text-[11px] font-medium px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-400"
                >
                  + {cue}
                </button>
              ))}
            </div>

            {(showNoteInput || Boolean(current.set.note)) && (
              <input
                type="text"
                value={current.set.note || ''}
                onChange={(e) =>
                  onUpdateSet(current.exIdx, current.setIdx, { note: e.target.value })
                }
                placeholder={copy.setNotePlaceholder}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 focus:border-teal-500 focus:outline-none text-xs text-slate-800 dark:text-slate-100 min-h-[42px]"
              />
            )}
          </div>

          {/* Big Primary Confirm Button + Add Extra Set */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={handleConfirm}
              className="w-full min-h-[54px] rounded-2xl bg-teal-600 hover:bg-teal-700 active:scale-[0.98] text-white text-sm sm:text-base font-bold transition-all inline-flex items-center justify-center gap-2 shadow-sm"
            >
              <Check className="w-5 h-5" />
              {isVeryLast
                ? copy.confirmLastSet
                : isLastOfExercise
                  ? copy.confirmFinishExercise
                  : copy.confirmNextSet}
            </button>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                {copy.swipeHint}
              </span>
              <button
                type="button"
                onClick={() => onAddSet(current.exIdx)}
                className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 inline-flex items-center gap-1 min-h-[34px] shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                {copy.addExtraSet}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* 3. NEXT SET (Smaller, subdued, tap to shuffle ahead) */}
      {nextItem && (
        <button
          type="button"
          onClick={() => shuffleTo(cursor + 1, 'next')}
          className="w-full text-start bg-white/75 dark:bg-[#121826]/70 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 transition-all hover:opacity-100 opacity-80 min-h-[54px] active:scale-[0.99]"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {copy.nextSetLabel} · {copy.setLabel} {formatNum(nextItem.setIdx + 1, language)}
            </p>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
              {pickText(language, nextItem.ex.name, nextItem.ex.nameFa)}
            </p>
          </div>
          <div className="text-end shrink-0 space-y-0.5">
            <p className="font-mono text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-300">
              {formatNum(formatWeight(nextItem.set.weight, unit), language)} {unitLabel} ×{' '}
              {formatNum(nextItem.set.reps, language)}
            </p>
            <p className="text-[11px] text-slate-400">{copy.tapToJump}</p>
          </div>
        </button>
      )}
    </div>
  );
}
