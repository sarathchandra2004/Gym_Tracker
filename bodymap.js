/*
 * Flat-illustration human anatomy map (front + back), built from hand-authored
 * SVG paths — no 3D primitives, no external assets. Each limb/torso segment is
 * one smooth tapered shape that overlaps its neighbor at the joint (shoulder,
 * elbow, hip, knee) so the figure reads as one continuous body, not stacked
 * parts. Muscle regions are separate <path data-sub="..."> elements layered on
 * top; app.js toggles a "trained" class on the ones matching logged workouts.
 */
(function () {
  const M = 100; // horizontal mirror axis (viewBox is 200 wide)
  const mirror = (d) => d.replace(/-?\d+(\.\d+)?/g, (n) => {
    const v = parseFloat(n);
    return String(Math.round((2 * M - v) * 100) / 100);
  });

  // ---- shared base silhouette (identical for front & back) ----
  const BASE = [
    { cls: "bm-skin", tag: "ellipse", attrs: 'cx="100" cy="40" rx="23" ry="27"' }, // head
    { cls: "bm-skin", d: "M88,64 Q100,60 112,64 L114,84 Q100,90 86,84 Z" }, // neck
    { // torso silhouette (chest+abdomen), shoulders to hips
      cls: "bm-skin",
      d: "M38,110 C36,95 55,82 86,84 L114,84 C145,82 164,95 162,110 C165,140 162,175 156,205 C152,222 148,232 140,244 C132,252 118,258 100,258 C82,258 68,252 60,244 C52,232 48,222 44,205 C38,175 35,140 38,110 Z",
    },
    { cls: "bm-skin", d: "M150,100 C165,98 178,108 182,128 C185,152 183,176 178,198 C176,206 170,210 162,210 C154,210 148,204 148,196 C146,172 146,148 148,126 C149,114 149,106 150,100 Z", mirror: true }, // upper arm
    { cls: "bm-skin", d: "M162,200 C172,202 178,210 178,222 C178,246 175,270 170,290 C168,298 162,302 156,302 C150,302 146,296 146,288 C148,266 150,244 152,222 C153,212 156,204 162,200 Z", mirror: true }, // forearm
    { cls: "bm-skin", d: "M156,296 C168,296 176,304 176,316 C176,328 166,336 154,334 C144,332 140,322 142,312 C144,302 150,296 156,296 Z", mirror: true }, // hand
    { cls: "bm-skin", d: "M128,248 C142,250 150,262 150,280 C150,310 146,340 140,366 C138,374 130,378 122,378 C114,378 108,372 108,364 C110,336 114,308 116,282 C118,266 120,254 128,248 Z", mirror: true }, // thigh
    { cls: "bm-skin", d: "M122,368 C132,370 138,378 138,390 C138,414 135,438 130,456 C128,464 122,468 116,468 C110,468 106,462 107,454 C110,432 113,410 114,392 C115,380 116,372 122,368 Z", mirror: true }, // shin
    { cls: "bm-skin", d: "M108,458 C122,456 136,458 140,466 C142,472 138,478 128,479 L106,479 C100,478 98,472 100,466 C102,460 104,459 108,458 Z", mirror: true }, // foot
  ];

  // ---- front-only muscle regions ----
  const FRONT_MUSCLES = [
    { sub: "front delts", d: "M140,100 Q153,94 166,102 Q168,112 160,120 Q148,124 140,116 Q136,108 140,100 Z", mirror: true },
    { sub: "side delts", d: "M168,106 Q180,104 183,116 Q182,128 170,128 Q166,118 168,106 Z", mirror: true },
    { sub: "upper chest", d: "M104,108 Q130,100 156,108 L155,126 Q130,120 105,126 Z", mirror: true },
    { sub: "mid chest", d: "M105,128 Q130,122 155,128 L154,148 Q130,144 104,148 Z", mirror: true },
    { sub: "lower chest", d: "M104,150 Q128,146 152,150 L148,168 Q128,164 106,168 Z", mirror: true },
    { sub: "obliques", d: "M150,172 Q162,170 164,190 Q166,210 160,226 Q152,224 150,208 Q148,188 150,172 Z", mirror: true },
    { sub: "upper abs", d: "M100,172 Q118,172 118,190 Q118,206 100,208 Q82,206 82,190 Q82,172 100,172 Z" },
    { sub: "lower abs", d: "M100,212 Q116,212 115,230 Q114,248 100,250 Q86,248 85,230 Q84,212 100,212 Z" },
    { sub: "quadriceps", d: "M129,256 Q146,260 146,282 Q145,312 140,360 Q136,372 124,372 Q114,368 113,350 Q112,310 116,282 Q119,264 129,256 Z", mirror: true },
    { sub: "biceps long head", d: "M150,114 Q163,112 163,140 Q163,170 160,188 Q152,190 149,170 Q147,140 150,114 Z", mirror: true },
    { sub: "biceps short head", d: "M164,112 Q178,110 180,135 Q180,160 175,176 Q166,178 164,155 Q162,130 164,112 Z", mirror: true },
    { sub: "brachialis", d: "M169,178 Q180,176 181,188 Q180,197 170,197 Q166,190 169,178 Z", mirror: true },
  ];

  // ---- back-only muscle regions ----
  const BACK_MUSCLES = [
    { sub: "rear delts", d: "M140,100 Q153,94 166,102 Q168,112 158,120 Q148,122 140,114 Q137,106 140,100 Z", mirror: true },
    { sub: "lats", d: "M142,110 Q168,112 170,140 Q171,170 160,200 Q150,206 144,195 Q138,160 138,130 Q138,116 142,110 Z", mirror: true },
    { sub: "middle back", d: "M100,96 Q120,98 118,122 Q117,142 100,146 Q83,142 82,122 Q80,98 100,96 Z" },
    { sub: "lower back", d: "M100,182 Q118,184 116,206 Q115,226 100,230 Q85,226 84,206 Q82,184 100,182 Z" },
    { sub: "triceps long head", d: "M150,110 Q164,108 165,128 Q165,145 158,150 Q150,148 149,128 Q148,116 150,110 Z", mirror: true },
    { sub: "triceps lateral head", d: "M166,127 Q180,125 181,150 Q181,170 172,177 Q164,175 164,152 Q164,135 166,127 Z", mirror: true },
    { sub: "triceps medial head", d: "M151,152 Q164,150 166,170 Q166,188 158,194 Q150,190 149,172 Q148,160 151,152 Z", mirror: true },
    { sub: "glutes", d: "M107,252 Q128,250 130,270 Q131,286 118,292 Q106,290 104,272 Q103,258 107,252 Z", mirror: true },
    { sub: "hamstrings", d: "M126,294 Q143,298 142,320 Q140,345 134,364 Q126,368 118,362 Q113,340 114,318 Q115,300 126,294 Z", mirror: true },
    { sub: "calves", d: "M124,384 Q137,388 136,410 Q135,432 128,452 Q120,454 114,448 Q110,426 111,406 Q112,392 124,384 Z", mirror: true },
  ];

  // ---- purely decorative definition lines (not interactive) ----
  const FRONT_DECO = [
    "M88,88 Q75,92 64,98",
    "M112,88 Q125,92 136,98",
    "M100,92 L100,170",
    "M86,190 L114,190",
    "M88,212 L112,212",
  ];
  const BACK_DECO = [
    "M100,96 L100,232",
    "M90,110 Q80,130 85,155",
    "M110,110 Q120,130 115,155",
    "M100,258 L100,290",
  ];

  function shapeMarkup(shape, cls) {
    if (shape.tag === "ellipse") {
      return `<${shape.tag} class="${cls}" ${shape.attrs}></${shape.tag}>`;
    }
    const subAttr = shape.sub ? ` data-sub="${shape.sub}" role="button" tabindex="0" aria-label="${shape.sub}"` : "";
    let out = `<path class="${cls}" d="${shape.d}"${subAttr}></path>`;
    if (shape.mirror) {
      out += `<path class="${cls}" d="${mirror(shape.d)}"${subAttr}></path>`;
    }
    return out;
  }

  function buildSvg() {
    const base = BASE.map((s) => shapeMarkup(s, s.cls)).join("");
    const front = FRONT_MUSCLES.map((s) => shapeMarkup(s, "bm-muscle")).join("")
      + FRONT_DECO.map((d) => `<path class="bm-deco" d="${d}"></path>`).join("");
    const back = BACK_MUSCLES.map((s) => shapeMarkup(s, "bm-muscle")).join("")
      + BACK_DECO.map((d) => `<path class="bm-deco" d="${d}"></path>`).join("");

    return `
      <svg viewBox="0 0 200 480" class="bm-figure-svg" role="img" aria-label="Human muscle map">
        <defs>
          <linearGradient id="bmLight" x1="0%" y1="0%" x2="70%" y2="100%">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.16"></stop>
            <stop offset="55%" stop-color="#ffffff" stop-opacity="0"></stop>
          </linearGradient>
        </defs>
        <g class="bm-base-group">${base}</g>
        <rect x="0" y="0" width="200" height="480" fill="url(#bmLight)" class="bm-light-overlay"></rect>
        <g class="bm-overlay bm-overlay-front">${front}</g>
        <g class="bm-overlay bm-overlay-back">${back}</g>
      </svg>
    `;
  }

  let container = null;
  let svgEl = null;
  let onMuscleClick = null;

  function init(el) {
    if (!el) return;
    container = el;
    container.innerHTML = buildSvg();
    svgEl = container.querySelector(".bm-figure-svg");
    container.addEventListener("click", (e) => {
      const region = e.target.closest("[data-sub]");
      if (region && typeof onMuscleClick === "function") onMuscleClick(region.dataset.sub);
    });
    container.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const region = e.target.closest("[data-sub]");
      if (region && typeof onMuscleClick === "function") {
        e.preventDefault();
        onMuscleClick(region.dataset.sub);
      }
    });
  }

  function updateMaterials(flat, newlyTrainedKeys) {
    if (!svgEl) return;
    svgEl.querySelectorAll("[data-sub]").forEach((el) => {
      el.classList.toggle("trained", !!flat[el.dataset.sub]);
    });
    (newlyTrainedKeys || []).forEach((key) => {
      svgEl.querySelectorAll(`[data-sub="${key}"]`).forEach((el) => {
        el.classList.remove("bm-pop");
        void el.getBoundingClientRect();
        el.classList.add("bm-pop");
      });
    });
  }

  function setFacing(dir) {
    if (!svgEl) return;
    svgEl.classList.toggle("view-back", dir === "back");
  }

  function isReady() {
    return !!svgEl;
  }

  window.BodyMap = {
    init,
    updateMaterials,
    setFacing,
    isReady,
    setMuscleClickHandler(fn) {
      onMuscleClick = fn;
    },
  };
})();
