// The backup file: every progress key with the shape its value must have. Nothing here touches the DOM or storage.

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isBoolean = (v) => typeof v === 'boolean';
const isText = (v) => typeof v === 'string';
const isNumber = (v) => Number.isFinite(v);
const mapOf = (check) => (v) => isObject(v) && Object.values(v).every(check);
const listOf = (check) => (v) => Array.isArray(v) && v.every(check);

const isDrill = (v) => isObject(v) && mapOf(isText)(v.notes) && mapOf(isBoolean)(v.rubric) && isBoolean(v.done)
  && (v.elapsedMs === undefined || (isNumber(v.elapsedMs) && v.elapsedMs >= 0));
const isCheck = (v) => isObject(v) && Number.isInteger(v.pick) && isBoolean(v.correct);

export const PROGRESS_KEYS = {
  fde_role: isText,
  fde_onboarded: isBoolean,
  fde_target: (v) => v === null || isText(v),
  fde_tasks: mapOf(isBoolean),
  fde_lessons: mapOf(isBoolean),
  fde_quiz_answers: mapOf(isNumber),
  fde_diag_done: isBoolean,
  fde_practiced: mapOf(isBoolean),
  fde_studied: mapOf(isBoolean),
  fde_sims: mapOf(isNumber),
  fde_activity: listOf(isText),
  fde_projects: mapOf(mapOf(isBoolean)),
  fde_drills: mapOf(isDrill),
  fde_stories: mapOf(mapOf(isText)),
  fde_stories_awarded: mapOf(isBoolean),
  fde_resources: mapOf(isBoolean),
  fde_checks: mapOf(isCheck)
};

// Old or damaged entries are left out, so every backup can be restored.
export const isSaved = (key, value) => value !== undefined && PROGRESS_KEYS[key](value);

const APP = 'fde-from-scratch';
const VERSION = 1;

export function makeBackup(progress, now = new Date()) {
  const saved = Object.fromEntries(Object.keys(PROGRESS_KEYS).filter((k) => isSaved(k, progress[k])).map((k) => [k, progress[k]]));
  return JSON.stringify({ app: APP, version: VERSION, savedAt: now.toISOString(), progress: saved }, null, 2);
}

// Returns { savedAt, progress }, or throws an Error with a message for the learner. Nothing is half accepted.
export function parseBackup(text, roles) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('This file is not a backup: it is not valid JSON.'); }
  if (!isObject(data) || data.app !== APP || !isObject(data.progress)) throw new Error('This file is not a backup from this guide.');
  if (data.version !== VERSION) throw new Error('This backup was made by another version of the guide.');
  const progress = {};
  for (const [key, check] of Object.entries(PROGRESS_KEYS)) {
    if (!Object.hasOwn(data.progress, key)) continue;
    const value = data.progress[key];
    if (!check(value) || (key === 'fde_role' && !roles.includes(value))) throw new Error(`This backup is damaged: ${key} has the wrong shape.`);
    progress[key] = value;
  }
  const savedAt = new Date(data.savedAt);
  return { savedAt: Number.isNaN(savedAt.getTime()) ? null : savedAt, progress };
}

// One line that says how much is in a set of progress, to compare before a restore.
export function describeProgress(progress) {
  const size = (key, done = Boolean) => Object.values(progress[key] || {}).filter(done).length;
  const parts = [
    [size('fde_tasks'), 'milestone'],
    [size('fde_lessons'), 'lesson'],
    [Object.values(progress.fde_projects || {}).reduce((n, p) => n + Object.values(p).filter(Boolean).length, 0), 'project criterion', 'project criteria'],
    [size('fde_drills', (d) => d.done || Object.values(d.notes).some((note) => note.trim())), 'drill'],
    [size('fde_stories', (story) => Object.values(story).some((field) => field.trim())), 'story', 'stories'],
    [size('fde_practiced') + size('fde_studied') + size('fde_sims', () => true) + size('fde_checks', () => true) + size('fde_resources'), 'other item']
  ].filter(([n]) => n).map(([n, one, many = `${one}s`]) => `${n} ${n === 1 ? one : many}`);
  return parts.join(', ') || 'no progress';
}
