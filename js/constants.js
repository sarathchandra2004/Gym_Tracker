export const STORAGE_KEY = "gymTrackerData";
export const REST_SECONDS_PER_SET = 45; // typical rest between strength sets
export const SECONDS_PER_REP = 3; // typical time under tension per rep

export const FALLBACK_IMAGE = "assets/icon-192.png";
export const CATEGORY_ORDER = ["Chest", "Back", "Legs", "Shoulders", "Biceps", "Triceps", "Core", "Full Body", "Cardio"];
export const MUSCLE_SUBGROUPS = {
  Chest: ["upper chest", "mid chest", "lower chest"],
  Back: ["lats", "middle back", "lower back"],
  Shoulders: ["front delts", "side delts", "rear delts"],
  Legs: ["quadriceps", "hamstrings", "glutes", "calves"],
  Biceps: ["biceps long head", "biceps short head", "brachialis"],
  Triceps: ["triceps lateral head", "triceps medial head", "triceps long head"],
  Core: ["upper abs", "lower abs", "obliques"],
};
export const PLAN_TODAY_OPTIONS = ["Chest", "Triceps", "Biceps", "Shoulders", "Back", "Lats", "Legs"];
export const HISTORY_MILESTONES = [
  { label: "1 week ago", days: 7, tolerance: 2 },
  { label: "2 weeks ago", days: 14, tolerance: 3 },
  { label: "1 month ago", days: 30, tolerance: 5 },
  { label: "3 months ago", days: 90, tolerance: 10 },
];
