import { STORAGE_KEY } from "./constants.js";

let baseExercises = [];

export function setBaseExercises(list) {
  baseExercises = list;
}

function withDefaults(parsed) {
  parsed.exerciseOverrides = parsed.exerciseOverrides || {};
  parsed.customExercises = parsed.customExercises || [];
  parsed.hiddenExerciseIds = parsed.hiddenExerciseIds || [];
  parsed.routines = parsed.routines || [];
  parsed.settings = parsed.settings || {};
  parsed.settings.theme = parsed.settings.theme || "dark";
  parsed.settings.lastRestSeconds = parsed.settings.lastRestSeconds || 60;
  parsed.logs = parsed.logs || {};
  parsed.bodyWeightLog = parsed.bodyWeightLog || [];
  parsed.dayNotes = parsed.dayNotes || {};
  return parsed;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return withDefaults(JSON.parse(raw));
    }
  } catch (e) {}
  return withDefaults({
    settings: { bodyWeightKg: null },
    logs: {},
    exerciseOverrides: {},
    customExercises: [],
    hiddenExerciseIds: [],
    routines: [],
    bodyWeightLog: [],
    dayNotes: {},
  });
}

export let state = loadState();
document.documentElement.setAttribute("data-theme", state.settings.theme);

export function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function replaceState(parsed) {
  state = withDefaults(parsed);
}

// ---------- Exercise merging (base JSON + user edits/additions) ----------
export function getMergedExercises() {
  const fromBase = baseExercises
    .filter((e) => !state.hiddenExerciseIds.includes(e.id))
    .map((e) => ({ ...e, ...(state.exerciseOverrides[e.id] || {}) }));
  return [...fromBase, ...state.customExercises];
}

export function findExercise(id) {
  return getMergedExercises().find((e) => e.id === id);
}
