export const STORAGE_KEY = "gymTrackerData";
export const SECONDS_PER_REP = 3; // typical time under tension per rep, used to scale calorie estimate with reps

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

// Realistic per-category training progression: primary (compound/mass-builder) moves
// before finisher (isolation/accessory) moves, ordered the way a session is usually run.
export const RECOMMENDED_FLOW = {
  Chest: [
    { role: "primary", subgroup: "mid chest" },
    { role: "primary", subgroup: "upper chest" },
    { role: "finisher", subgroup: "lower chest" },
    { role: "finisher", subgroup: "mid chest" },
  ],
  Back: [
    { role: "primary", subgroup: "lower back" },
    { role: "primary", subgroup: "lats" },
    { role: "primary", subgroup: "middle back" },
    { role: "finisher", subgroup: "lats" },
  ],
  Shoulders: [
    { role: "primary", subgroup: "front delts" },
    { role: "finisher", subgroup: "side delts" },
    { role: "finisher", subgroup: "rear delts" },
  ],
  Legs: [
    { role: "primary", subgroup: "quadriceps" },
    { role: "primary", subgroup: "hamstrings" },
    { role: "primary", subgroup: "glutes" },
    { role: "finisher", subgroup: "quadriceps" },
    { role: "finisher", subgroup: "calves" },
  ],
  Biceps: [
    { role: "primary", subgroup: "biceps long head" },
    { role: "primary", subgroup: "brachialis" },
    { role: "finisher", subgroup: "biceps short head" },
  ],
  Triceps: [
    { role: "primary", subgroup: "triceps lateral head" },
    { role: "finisher", subgroup: "triceps lateral head" },
  ],
  Core: [
    { role: "primary", subgroup: "upper abs" },
    { role: "primary", subgroup: "obliques" },
    { role: "primary", subgroup: "lower abs" },
    { role: "finisher", subgroup: "lower abs" },
  ],
};
export const HISTORY_MILESTONES = [
  { label: "1 week ago", days: 7, tolerance: 2 },
  { label: "2 weeks ago", days: 14, tolerance: 3 },
  { label: "1 month ago", days: 30, tolerance: 5 },
  { label: "3 months ago", days: 90, tolerance: 10 },
];
