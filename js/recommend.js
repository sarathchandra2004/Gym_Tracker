import { RECOMMENDED_FLOW, CATEGORY_ORDER } from "./constants.js";
import { state, getMergedExercises, findExercise } from "./state.js";
import { todayStr, capitalize, show } from "./utils.js";
import { openEntrySheet } from "./entrySheet.js";

// For every category trained today, walks its RECOMMENDED_FLOW and checks each step
// against whatever was actually logged today (not just the exercise that would've been
// suggested) — so doing Leg Press instead of the suggested Squat still satisfies the
// "primary quadriceps" step.
export function computeFlowStatus() {
  const todayEntries = state.logs[todayStr()] || [];
  const loggedToday = todayEntries.map((e) => findExercise(e.exerciseId)).filter(Boolean);
  const touchedCategories = new Set(loggedToday.map((ex) => ex.category));

  const results = [];
  CATEGORY_ORDER.forEach((cat) => {
    const flow = RECOMMENDED_FLOW[cat];
    if (!flow || !touchedCategories.has(cat)) return;

    const doneToday = loggedToday.filter((ex) => ex.category === cat);
    const steps = flow
      .map((step) => {
        const satisfied = doneToday.some((ex) => ex.subgroup === step.subgroup && ex.role === step.role);
        if (satisfied) return { step, satisfied: true };
        const candidate = getMergedExercises().find(
          (ex) =>
            ex.category === cat &&
            ex.subgroup === step.subgroup &&
            ex.role === step.role &&
            !doneToday.some((d) => d.id === ex.id)
        );
        return { step, satisfied: false, candidate };
      })
      .filter((s) => s.satisfied || s.candidate);

    if (!steps.length) return;
    results.push({ cat, steps, complete: steps.every((s) => s.satisfied) });
  });
  return results;
}

export function renderRecommendCard() {
  const section = document.getElementById("recommendSection");
  const list = document.getElementById("recommendList");
  if (!section || !list) return;

  const statuses = computeFlowStatus();
  show("recommendSection", statuses.length > 0);
  if (!statuses.length) {
    list.innerHTML = "";
    return;
  }

  list.innerHTML = statuses
    .map(({ cat, steps, complete }) => {
      if (complete) {
        return `
          <div class="recommend-cat recommend-cat-done">
            <span class="recommend-cat-name">${cat}</span>
            <span class="recommend-done-badge"><svg class="icon" aria-hidden="true"><use href="#icon-check"/></svg> Flow complete</span>
          </div>`;
      }
      const doneLines = steps
        .filter((s) => s.satisfied)
        .map(
          (s) => `
            <div class="recommend-step-done"><svg class="icon" aria-hidden="true"><use href="#icon-check"/></svg> ${capitalize(s.step.subgroup)} (${s.step.role}) — done today</div>`
        )
        .join("");
      const chips = steps
        .filter((s) => !s.satisfied)
        .map(
          (s) => `
            <button type="button" class="bm-chip recommend-chip" data-id="${s.candidate.id}">
              <span class="recommend-chip-sub">${capitalize(s.step.subgroup)}</span>
              ${s.candidate.name}
            </button>`
        )
        .join("");
      return `
        <div class="recommend-cat">
          <span class="recommend-cat-name">${cat}</span>
          ${doneLines ? `<div class="recommend-done-lines">${doneLines}</div>` : ""}
          <div class="bm-chip-row">${chips}</div>
        </div>`;
    })
    .join("");
}

export function wireRecommendCardEvents() {
  document.getElementById("recommendList").addEventListener("click", (e) => {
    const chip = e.target.closest(".recommend-chip");
    if (!chip) return;
    const ex = findExercise(chip.dataset.id);
    if (ex) openEntrySheet(ex);
  });
}
