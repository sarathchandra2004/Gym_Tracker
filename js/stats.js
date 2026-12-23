import { MUSCLE_SUBGROUPS, HISTORY_MILESTONES } from "./constants.js";
import { state, getMergedExercises, findExercise } from "./state.js";
import { todayStr, shiftDate, formatDateLabel } from "./utils.js";

// ---------- Derived stats ----------
export function findLastEntry(exerciseId) {
  const dates = Object.keys(state.logs).sort((a, b) => (a < b ? 1 : -1));
  for (const date of dates) {
    const entry = (state.logs[date] || []).find((e) => e.exerciseId === exerciseId);
    if (entry) return { entry, date };
  }
  return null;
}

export function computeHistoryMilestones(exerciseId, beforeDate, excludeEntryId) {
  const beforeMs = new Date(beforeDate + "T00:00:00").getTime();
  const dayMs = 86400000;
  const entries = [];
  Object.keys(state.logs).forEach((date) => {
    (state.logs[date] || [])
      .filter((e) => e.exerciseId === exerciseId && e.id !== excludeEntryId)
      .forEach((e) => entries.push({ date, entry: e }));
  });

  const results = [];
  HISTORY_MILESTONES.forEach(({ label, days, tolerance }) => {
    const targetMs = beforeMs - days * dayMs;
    let best = null;
    let bestDiff = Infinity;
    entries.forEach(({ date, entry }) => {
      const diffDays = Math.abs((new Date(date + "T00:00:00").getTime() - targetMs) / dayMs);
      if (diffDays <= tolerance && diffDays < bestDiff) {
        bestDiff = diffDays;
        best = { date, entry };
      }
    });
    if (best) {
      const summary = best.entry.sets
        .map((s) => (s.weight ? `${s.reps}@${s.weight}kg` : `${s.reps}`))
        .join(", ");
      results.push({ label, date: best.date, summary });
    }
  });
  return results;
}

export function maxWeightForExercise(exerciseId, excludeEntryId) {
  let max = 0;
  Object.values(state.logs).forEach((entries) => {
    entries
      .filter((e) => e.exerciseId === exerciseId && e.id !== excludeEntryId)
      .forEach((e) => {
        e.sets.forEach((s) => {
          if ((s.weight || 0) > max) max = s.weight;
        });
      });
  });
  return max;
}

export function computeStreak() {
  let streak = 0;
  let d = todayStr();
  if (!(state.logs[d] && state.logs[d].length)) {
    d = shiftDate(d, -1);
  }
  while (state.logs[d] && state.logs[d].length) {
    streak++;
    d = shiftDate(d, -1);
  }
  return streak;
}

export function computeHeatmapData(days) {
  const cells = [];
  let d = todayStr();
  for (let i = 0; i < days; i++) {
    const entries = state.logs[d] || [];
    const kcal = entries.reduce((s, e) => s + e.calories, 0);
    cells.unshift({ date: d, kcal, trained: entries.length > 0 });
    d = shiftDate(d, -1);
  }
  const nonZero = cells.filter((c) => c.kcal > 0).map((c) => c.kcal).sort((a, b) => a - b);
  const t1 = nonZero[Math.floor(nonZero.length / 3)] || 0;
  const t2 = nonZero[Math.floor((nonZero.length * 2) / 3)] || 0;
  cells.forEach((c) => {
    if (!c.trained) c.level = 0;
    else if (c.kcal <= t1) c.level = 1;
    else if (c.kcal <= t2) c.level = 2;
    else c.level = 3;
  });
  return cells;
}

export function computeSummary(days) {
  let totalCals = 0, totalVolume = 0, workoutDays = 0, exerciseCount = 0;
  let d = todayStr();
  for (let i = 0; i < days; i++) {
    const entries = state.logs[d] || [];
    if (entries.length) workoutDays++;
    entries.forEach((e) => {
      totalCals += e.calories;
      exerciseCount++;
      e.sets.forEach((s) => {
        totalVolume += s.reps * (s.weight || 0);
      });
    });
    d = shiftDate(d, -1);
  }
  return { totalCals, totalVolume: Math.round(totalVolume), workoutDays, exerciseCount };
}

export function computeProgressSeries(exerciseId) {
  const points = [];
  Object.keys(state.logs)
    .sort()
    .forEach((date) => {
      (state.logs[date] || [])
        .filter((e) => e.exerciseId === exerciseId)
        .forEach((e) => {
          const maxWeight = Math.max(0, ...e.sets.map((s) => s.weight || 0));
          if (maxWeight > 0) points.push({ date, weight: maxWeight });
        });
    });
  return points.slice(-15);
}

export function computeBodyWeightSeries() {
  return state.bodyWeightLog
    .slice()
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .slice(-15)
    .map((e) => ({ date: e.date, value: e.kg }));
}

export function computeVolumeSeries(days) {
  const points = [];
  let d = todayStr();
  for (let i = 0; i < days; i++) {
    const entries = state.logs[d] || [];
    const volume = entries.reduce(
      (sum, e) => sum + e.sets.reduce((s, set) => s + set.reps * (set.weight || 0), 0),
      0
    );
    if (volume > 0) points.unshift({ date: d, value: Math.round(volume) });
    d = shiftDate(d, -1);
  }
  return points.slice(-15);
}

export function computeMuscleCoverage(days) {
  const coverage = {};
  Object.entries(MUSCLE_SUBGROUPS).forEach(([cat, subs]) => {
    coverage[cat] = {};
    subs.forEach((s) => (coverage[cat][s] = false));
  });
  let d = todayStr();
  for (let i = 0; i < days; i++) {
    (state.logs[d] || []).forEach((entry) => {
      const ex = findExercise(entry.exerciseId);
      if (ex && coverage[ex.category] && ex.subgroup in coverage[ex.category]) {
        coverage[ex.category][ex.subgroup] = true;
      }
    });
    d = shiftDate(d, -1);
  }
  return coverage;
}

export function computeSuggestedExercises() {
  const coverage = computeMuscleCoverage(7);
  const untrained = [];
  Object.entries(coverage).forEach(([cat, subs]) => {
    Object.entries(subs).forEach(([sub, trained]) => {
      if (!trained) untrained.push({ cat, sub });
    });
  });
  const pool = untrained.length ? untrained : Object.keys(MUSCLE_SUBGROUPS).map((cat) => ({ cat, sub: null }));
  const picked = [];
  pool.slice(0, 8).forEach(({ cat, sub }) => {
    const match = getMergedExercises().find((ex) => ex.category === cat && (!sub || ex.subgroup === sub));
    if (match && !picked.includes(match.id)) picked.push(match.id);
  });
  return { exerciseIds: picked, truncated: pool.length > 8, totalAreas: pool.length };
}

export function exercisesWithHistory() {
  const ids = new Set();
  Object.values(state.logs).forEach((entries) => {
    entries.forEach((e) => {
      if (e.sets.some((s) => (s.weight || 0) > 0)) ids.add(e.exerciseId);
    });
  });
  return [...ids].map((id) => findExercise(id)).filter(Boolean);
}

// ---------- Stats overlay ----------
let summaryPeriodDays = 7;

export function renderStatsOverlay() {
  document.getElementById("streakLine").innerHTML =
    `<svg class="icon" aria-hidden="true" style="color:var(--accent)"><use href="#icon-flame"/></svg> ${computeStreak()} day streak`;
  renderHeatmap();
  renderSummary(summaryPeriodDays);
  renderVolumeChart();
  populateProgressSelect();
  renderBodyWeightChart();
}

export function renderHeatmap() {
  const cells = computeHeatmapData(70);
  const grid = document.getElementById("heatmapGrid");
  grid.innerHTML = "";
  cells.forEach((c) => {
    const div = document.createElement("div");
    div.className = `heatmap-cell level-${c.level}`;
    div.title = `${c.date} · ${c.kcal} kcal`;
    grid.appendChild(div);
  });
}

export function renderSummary(days) {
  summaryPeriodDays = days;
  document.getElementById("summaryWeekBtn").classList.toggle("active", days === 7);
  document.getElementById("summaryMonthBtn").classList.toggle("active", days === 30);
  const s = computeSummary(days);
  document.getElementById("summaryGrid").innerHTML = `
    <div class="stat-tile"><div class="st-label">Calories</div><div class="st-value">${s.totalCals}</div></div>
    <div class="stat-tile"><div class="st-label">Volume (kg)</div><div class="st-value">${s.totalVolume}</div></div>
    <div class="stat-tile"><div class="st-label">Workout days</div><div class="st-value">${s.workoutDays}</div></div>
    <div class="stat-tile"><div class="st-label">Exercises logged</div><div class="st-value">${s.exerciseCount}</div></div>
  `;
  renderMuscleCoverage(days);
}

export function renderMuscleCoverage(days) {
  const coverage = computeMuscleCoverage(days);
  const container = document.getElementById("muscleCoverageGrid");
  container.innerHTML = Object.entries(coverage)
    .map(([cat, subs]) => {
      const chips = Object.entries(subs)
        .map(
          ([sub, trained]) =>
            `<span class="muscle-chip ${trained ? "trained" : ""}">${trained ? '<svg class="icon" aria-hidden="true"><use href="#icon-check"/></svg> ' : ""}${sub}</span>`
        )
        .join("");
      return `<div class="muscle-cat-block"><div class="muscle-cat-label">${cat}</div><div class="muscle-chip-row">${chips}</div></div>`;
    })
    .join("");
}

export function populateProgressSelect() {
  const select = document.getElementById("progressExerciseSelect");
  const exercises = exercisesWithHistory();
  select.innerHTML = exercises.map((ex) => `<option value="${ex.id}">${ex.name}</option>`).join("");
  if (!exercises.length) {
    document.getElementById("progressPr").textContent = "";
    document.getElementById("progressChart").innerHTML =
      '<p class="chart-empty">Log some weighted sets to see progress here.</p>';
    return;
  }
  renderProgressChart(select.value);
}

export function buildLineChartSVG(points, formatTooltip) {
  const w = 300, h = 140, padX = 10, padY = 16;
  const values = points.map((p) => p.value);
  const minV = Math.min(...values);
  const maxV = Math.max(...values);
  const range = maxV - minV || 1;
  const stepX = (w - padX * 2) / (points.length - 1);
  const coords = points.map((p, i) => ({
    x: padX + i * stepX,
    y: h - padY - ((p.value - minV) / range) * (h - padY * 2),
    p,
  }));
  const linePath = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const circles = coords
    .map(
      (c) =>
        `<circle cx="${c.x}" cy="${c.y}" r="4" fill="var(--accent)"><title>${formatTooltip(c.p)}</title></circle>`
    )
    .join("");

  return `
    <svg viewBox="0 0 ${w} ${h}">
      <polyline points="${linePath}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      ${circles}
    </svg>
    <div class="hint" style="margin:4px 0 0; display:flex; justify-content:space-between;">
      <span>${formatDateLabel(points[0].date)}</span><span>${formatDateLabel(points[points.length - 1].date)}</span>
    </div>
  `;
}

export function renderProgressChart(exerciseId) {
  const pr = maxWeightForExercise(exerciseId);
  document.getElementById("progressPr").textContent = pr > 0 ? `PR: ${pr}kg` : "";
  const points = computeProgressSeries(exerciseId).map((p) => ({ date: p.date, value: p.weight }));
  const container = document.getElementById("progressChart");
  if (points.length < 2) {
    container.innerHTML = '<p class="chart-empty">Log this exercise a couple more times to see a trend.</p>';
    return;
  }
  container.innerHTML = buildLineChartSVG(points, (p) => `${p.date}: ${p.value}kg`);
}

export function renderBodyWeightChart() {
  const container = document.getElementById("bodyWeightChart");
  if (!container) return;
  const points = computeBodyWeightSeries();
  const currentEl = document.getElementById("bodyWeightCurrent");
  if (currentEl) {
    const current = state.bodyWeightLog.length ? state.bodyWeightLog[state.bodyWeightLog.length - 1] : null;
    currentEl.textContent = current ? `Current: ${current.kg}kg` : "";
  }
  if (points.length < 2) {
    container.innerHTML = '<p class="chart-empty">Log your weight (in Settings) a couple more times to see a trend.</p>';
    return;
  }
  container.innerHTML = buildLineChartSVG(points, (p) => `${p.date}: ${p.value}kg`);
}

export function renderVolumeChart() {
  const container = document.getElementById("volumeChart");
  if (!container) return;
  const points = computeVolumeSeries(60);
  if (points.length < 2) {
    container.innerHTML = '<p class="chart-empty">Log a couple more weighted workouts to see a volume trend.</p>';
    return;
  }
  container.innerHTML = buildLineChartSVG(points, (p) => `${p.date}: ${p.value}kg volume`);
}
