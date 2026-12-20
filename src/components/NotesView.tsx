import { useMemo, useState } from 'react';
import {
  Cloud,
  Download,
  LogOut,
  Moon,
  Pin,
  Plus,
  Search,
  Sun,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { formatNum, localizeCategory, localizeUnit, t } from '../lib/i18n';
import {
  makeSafeId,
  pickText,
  type AppLanguage,
  type NoteCategory,
  type TrainingNote,
  type UserSettings,
  type WeightUnit,
} from '../types/workout';

interface NotesViewProps {
  notes: TrainingNote[];
  userId: string;
  isSignedIn: boolean;
  userEmail: string | null;
  settings: UserSettings;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onSaveNote: (note: TrainingNote, isNew: boolean) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onUpdateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onImportStarter: () => Promise<void>;
  onExportJson: () => void;
}

const CATEGORIES: Array<NoteCategory | 'all'> = [
  'all',
  'weight_goal',
  'form',
  'recovery',
  'raw_import',
  'general',
];

export function NotesView({
  notes,
  userId,
  isSignedIn,
  userEmail,
  settings,
  darkMode,
  onToggleDarkMode,
  onSaveNote,
  onDeleteNote,
  onUpdateSettings,
  onSignIn,
  onSignOut,
  onImportStarter,
  onExportJson,
}: NotesViewProps) {
  const lang = settings.language;
  const copy = t(lang);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<NoteCategory | 'all'>('all');
  const [editing, setEditing] = useState<{ note: TrainingNote; isNew: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...notes]
      .filter((n) => {
        if (category !== 'all' && n.category !== category) return false;
        if (!q) return true;
        const displayTitle = pickText(lang, n.title, n.titleFa).toLowerCase();
        const displayBody = pickText(lang, n.body, n.bodyFa).toLowerCase();
        return (
          displayTitle.includes(q) ||
          displayBody.includes(q) ||
          n.linkedExercise.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAtMs - a.updatedAtMs;
      });
  }, [notes, search, category, lang]);

  const openNew = () => {
    const now = Date.now();
    setEditing({
      isNew: true,
      note: {
        id: makeSafeId('note'),
        userId,
        title: '',
        titleFa: '',
        body: '',
        bodyFa: '',
        category: 'general',
        linkedExercise: '',
        pinned: false,
        createdAtMs: now,
        updatedAtMs: now,
      },
    });
  };

  const editingTitle = editing
    ? lang === 'fa'
      ? editing.note.titleFa ?? ''
      : editing.note.title
    : '';
  const editingBody = editing
    ? lang === 'fa'
      ? editing.note.bodyFa ?? ''
      : editing.note.body
    : '';

  const handleSave = async () => {
    if (!editing) return;
    const trimmedTitle = editingTitle.trim();
    if (!trimmedTitle) return;
    setSaving(true);
    try {
      const nextNote: TrainingNote =
        lang === 'fa'
          ? {
              ...editing.note,
              titleFa: trimmedTitle,
              bodyFa: editingBody,
              title: editing.note.title.trim() || trimmedTitle,
              body: editing.note.body || editingBody,
              updatedAtMs: Date.now(),
            }
          : {
              ...editing.note,
              title: trimmedTitle,
              body: editingBody,
              updatedAtMs: Date.now(),
            };
      await onSaveNote(nextNote, editing.isNew);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {copy.notesTitle}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{copy.notesSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold min-h-[44px] whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {copy.newNote}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Notes Column */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={copy.searchNotes}
                className="w-full ps-9 pe-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#121826] text-sm focus:border-teal-500 focus:outline-none min-h-[44px]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl overflow-x-auto">
              {CATEGORIES.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCategory(id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    category === id
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {id === 'all' ? copy.all : localizeCategory(id, lang)}
                </button>
              ))}
            </div>
          </div>

          {filteredNotes.length === 0 ? (
            <div className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center text-sm text-slate-500">
              {copy.noMatchingNotes}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredNotes.map((note) => {
                const title = pickText(lang, note.title, note.titleFa);
                const body = pickText(lang, note.body, note.bodyFa);
                return (
                  <article
                    key={note.id}
                    className="bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span>{localizeCategory(note.category, lang)}</span>
                          {note.linkedExercise && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{note.linkedExercise}</span>
                            </>
                          )}
                          {note.pinned && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-teal-700 dark:text-teal-400 font-medium">
                                {copy.pinned}
                              </span>
                            </>
                          )}
                        </div>
                        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                          {title}
                        </h2>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label={note.pinned ? copy.pinned : copy.pin}
                          onClick={() => void onSaveNote({ ...note, pinned: !note.pinned }, false)}
                          className={`p-2 rounded-lg transition-colors ${
                            note.pinned
                              ? 'text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/40'
                              : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                          }`}
                        >
                          <Pin className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditing({ note: { ...note }, isNew: false })}
                          className="px-2.5 py-1.5 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          {copy.editRoutine}
                        </button>
                        {confirmDeleteId === note.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              void onDeleteNote(note.id);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold whitespace-nowrap"
                          >
                            {copy.confirm}
                          </button>
                        ) : (
                          <button
                            type="button"
                            aria-label={copy.deleteRoutine}
                            onClick={() => {
                              setConfirmDeleteId(note.id);
                              window.setTimeout(
                                () => setConfirmDeleteId((cur) => (cur === note.id ? null : cur)),
                                3000
                              );
                            }}
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed max-h-[260px] overflow-y-auto">
                      {body}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Preferences & Cloud Sync Rail */}
        <aside className="lg:col-span-4 bg-white dark:bg-[#121826] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Cloud className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>{isSignedIn ? copy.cloudSynced : copy.localMode}</span>
            </div>
            {isSignedIn ? (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{userEmail}</p>
                {!settings.seedImported && (
                  <button
                    type="button"
                    onClick={() => void onImportStarter()}
                    className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold min-h-[42px]"
                  >
                    <UploadCloud className="w-4 h-4" />
                    {copy.importStarter}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[42px]"
                >
                  <LogOut className="w-4 h-4" />
                  {copy.signOut}
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {copy.localModeHint}
                </p>
                <button
                  type="button"
                  onClick={() => void onSignIn()}
                  className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold min-h-[42px]"
                >
                  {copy.signIn}
                </button>
              </div>
            )}
          </div>

          <div className="space-y-4 border-t border-slate-100 dark:border-slate-800 pt-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {copy.unitLabel}
              </span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                {(['kg', 'lb'] as WeightUnit[]).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => void onUpdateSettings({ unit: u })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      settings.unit === u
                        ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    {localizeUnit(u, lang)}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {copy.languageLabel}
              </span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                {(['en', 'fa'] as AppLanguage[]).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => void onUpdateSettings({ language: l })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                      lang === l
                        ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    {l === 'en' ? 'EN' : 'فارسی'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {copy.restDefaultLabel}
              </span>
              <select
                value={settings.defaultRestSec}
                onChange={(e) =>
                  void onUpdateSettings({ defaultRestSec: Number(e.target.value) })
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-xs font-mono tabular-nums min-h-[36px]"
              >
                <option value={0}>{copy.off}</option>
                {[45, 60, 90, 120, 180].map((sec) => (
                  <option key={sec} value={sec}>
                    {formatNum(sec, lang)}
                    {copy.secSuffix}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {copy.themeLabel}
              </span>
              <button
                type="button"
                onClick={onToggleDarkMode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium min-h-[36px]"
              >
                {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {darkMode ? copy.light : copy.dark}
              </button>
            </div>
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
            <button
              type="button"
              onClick={onExportJson}
              className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[42px]"
            >
              <Download className="w-4 h-4" />
              {copy.exportBackup}
            </button>
          </div>
        </aside>
      </div>

      {/* Note Editor Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-white dark:bg-[#121826] rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editing.isNew ? copy.newNote : copy.editNote}
              </h2>
              <button
                type="button"
                aria-label={copy.cancel}
                onClick={() => setEditing(null)}
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 overflow-y-auto">
              <input
                type="text"
                value={editingTitle}
                onChange={(e) => {
                  const val = e.target.value;
                  setEditing({
                    ...editing,
                    note:
                      lang === 'fa'
                        ? { ...editing.note, titleFa: val }
                        : { ...editing.note, title: val },
                  });
                }}
                placeholder={copy.noteTitlePlaceholder}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm min-h-[44px]"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={editing.note.category}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      note: { ...editing.note, category: e.target.value as NoteCategory },
                    })
                  }
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-xs min-h-[40px]"
                >
                  <option value="general">{copy.general}</option>
                  <option value="weight_goal">{copy.weightGoal}</option>
                  <option value="form">{copy.form}</option>
                  <option value="recovery">{copy.recovery}</option>
                  <option value="raw_import">{copy.rawImport}</option>
                </select>
                <input
                  type="text"
                  value={editing.note.linkedExercise}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      note: { ...editing.note, linkedExercise: e.target.value },
                    })
                  }
                  placeholder={copy.noteLinkedPlaceholder}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-xs min-h-[40px]"
                />
              </div>
              <textarea
                rows={7}
                value={editingBody}
                onChange={(e) => {
                  const val = e.target.value;
                  setEditing({
                    ...editing,
                    note:
                      lang === 'fa'
                        ? { ...editing.note, bodyFa: val }
                        : { ...editing.note, body: val },
                  });
                }}
                placeholder={copy.noteBodyPlaceholder}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-sm leading-relaxed focus:border-teal-500 focus:outline-none"
              />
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
                disabled={saving || !editingTitle.trim()}
                onClick={handleSave}
                className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold min-h-[44px]"
              >
                {saving ? copy.saving : copy.save}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
