/*
 * Realistic 3D muscular anatomy body map (front + back), rendered with
 * Three.js from a real anatomical mesh instead of hand-built shapes.
 *
 * Model source: "Écorché" (https://github.com/Charleeh/ecorche), a static
 * human figure with one named mesh per anatomical structure, merged from two
 * open anatomy datasets — BodyParts3D (DBCLS, Japan) and Z-Anatomy. Licensed
 * CC BY-SA 4.0: free to use/modify/ship, attribution required, derivatives
 * must stay under the same license (satisfied by this being a public repo).
 * Vendored at assets/anatomy/ecorche.meshopt.glb + structures.json.
 *
 * The asset has 634 structures (skeleton + deep muscles + superficial
 * muscles) individually named and tagged with anatomical metadata. This
 * file maps each relevant muscle mesh to one of the app's 22 tracked
 * MUSCLE_SUBGROUPS, hides the skeleton and any deep muscle not needed for
 * that mapping, and gives every remaining mesh its own flat silver-gray
 * material so individual muscles can be recolored to the mint "trained"
 * accent independently. Because this is real 3D geometry (not a flat
 * front/back drawing), front and back views are the SAME model seen from
 * opposite sides — "Front"/"Back" simply rotates the figure 180°.
 *
 * Known gap: the asset has one "rectus abdominis" mesh per side, with no
 * upper/lower split, so "upper abs" and "lower abs" both drive the same
 * mesh (documented rather than invented geometry, same honesty standard as
 * the rest of this mapping).
 *
 * Head: "Écorché" literally means "flayed" — this asset has skeleton +
 * muscle only, no skin layer anywhere, including the face. Leaving the real
 * facial-muscle meshes (orbicularis oculi, masseter, etc.) visible reads as
 * a dissection, not a fitness figure, and the skull bones they sit on are
 * already culled by the general skeleton hide, leaving a gap. So the real
 * facial muscles + eye tissue are hidden (FACE_HIDE_STEMS below) and
 * replaced with one plain ellipsoid sized from the hidden skull bones'
 * bounding box — a smooth, featureless head cap, not a geometry edit to
 * the source model.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

const MODEL_URL = "assets/anatomy/ecorche.meshopt.glb";

// app MUSCLE_SUBGROUPS string -> structure name(s) with the "Left "/"Right "
// prefix stripped (every stem exists on both sides; both sides always drive
// the same subgroup, matching how the rest of the app treats muscles as
// bilateral groups rather than per-side).
const SUBGROUP_STEMS = {
  "upper chest": ["Clavicular part of pectoralis major"],
  "mid chest": ["Sternocostal part of pectoralis major"],
  "lower chest": ["Abdominal part of pectoralis major"],
  obliques: ["external oblique"],
  "upper abs": ["rectus abdominis"],
  "lower abs": ["rectus abdominis"],
  "biceps long head": ["Long head of biceps brachii"],
  "biceps short head": ["Short head of biceps brachii"],
  brachialis: ["brachialis"],
  "triceps lateral head": ["Lateral head of triceps brachii"],
  "triceps medial head": ["Medial head of triceps brachii"],
  "triceps long head": ["Long head of triceps brachii"],
  "front delts": ["Clavicular part of deltoid"],
  "side delts": ["Acromial part of deltoid"],
  "rear delts": ["Spinal part of deltoid"],
  quadriceps: ["rectus femoris", "vastus lateralis", "vastus medialis", "vastus intermedius"],
  calves: ["Lateral head of gastrocnemius", "Medial head of gastrocnemius", "soleus"],
  "middle back": ["Ascending part of trapezius", "Descending part of trapezius", "Transverse part of trapezius"],
  lats: ["latissimus dorsi"],
  "lower back": ["posterior layer of thoracolumbar fascia"],
  glutes: ["gluteus maximus", "gluteus medius", "gluteus minimus"],
  hamstrings: ["Long head of biceps femoris", "Short head of biceps femoris", "semitendinosus", "semimembranosus"],
};

// These stems are tagged "deep muscles" in the asset (mostly covered by a
// superficial muscle) but are still part of a tracked subgroup's visible
// mass, so they stay visible/colorable despite the general deep-muscle cull.
const DEEP_EXCEPTIONS = new Set(["vastus intermedius", "gluteus minimus", "short head of biceps femoris"]);
// (compared case-insensitively below — source mesh names mix capitalization
// depending on where in the string "Left"/"Right" was embedded)

// Real facial-expression/mastication muscles — hidden in favor of the
// smooth head cap (see file header). All "superficial muscles" layer, so
// not already caught by the deep-muscle cull.
const FACE_HIDE_STEMS = new Set(
  [
    "frontalis",
    "orbicularis oris",
    "orbital part of orbicularis oculi",
    "palpebral part of orbicularis oculi",
    "zygomaticus major",
    "zygomaticus minor",
    "risorius",
    "depressor anguli oris",
    "depressor labii inferioris",
    "levator labii superioris",
    "corrugator supercilii",
    "procerus",
    "nasalis",
    "mentalis",
    "superficial part of masseter",
    "temporalis",
  ].map((s) => s.toLowerCase())
);

// Skull bones (always hidden via the general "skeleton" layer cull) whose
// combined bounding box sizes and places the head cap.
const SKULL_STEMS = new Set(
  [
    "frontal bone",
    "occipital bone",
    "sphenoid bone",
    "ethmoid",
    "vomer",
    "parietal bone",
    "temporal bone",
    "zygomatic bone",
    "maxilla",
    "palatine bone",
    "lacrimal bone",
    "nasal bone",
    "inferior nasal concha",
    "mandible",
  ].map((s) => s.toLowerCase())
);

// Deterministic per-mesh lightness offset so adjacent muscles read as
// distinct masses instead of one flat painted surface.
function hashStem(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}
function jitterFor(stemLower) {
  return ((hashStem(stemLower) % 1000) / 1000) * 0.07 - 0.035; // +/-3.5% lightness
}

// stem -> array of subgroups (almost always length 1; "rectus abdominis" is
// the one mesh shared by both "upper abs" and "lower abs" — see file header).
const STEM_TO_SUBGROUPS = {};
Object.entries(SUBGROUP_STEMS).forEach(([sub, stems]) => {
  stems.forEach((s) => {
    const key = s.toLowerCase();
    (STEM_TO_SUBGROUPS[key] || (STEM_TO_SUBGROUPS[key] = [])).push(sub);
  });
});

function stemOf(name) {
  // "Left"/"Right" appears either as a prefix ("Left gluteus maximus") or
  // embedded mid-name ("Clavicular part of left pectoralis major") — strip
  // it as a whole word wherever it occurs, not just at the start.
  return String(name || "")
    .replace(/\b(left|right)\b\s*/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

let container = null;
let renderer = null;
let scene = null;
let camera = null;
let pivotGroup = null;
let ready = false;
let loopRunning = false;
let onMuscleClick = null;

let restColor = new THREE.Color("#9DA5AF");
let accentColor = new THREE.Color("#70D6B1");

const clickableMeshes = [];
const popTweens = new Map(); // material -> { start }
const pending = { flat: null, newlyTrained: null, facing: "front" };
let facingTargetAngle = 0;
let hoveredMesh = null;
let modelCenter = new THREE.Vector3();
let modelSize = new THREE.Vector3(1, 2, 1);

const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();

function readCssColors() {
  const style = getComputedStyle(document.documentElement);
  const rest = style.getPropertyValue("--bm-muscle-rest").trim();
  const accent = style.getPropertyValue("--bm-accent").trim();
  if (rest) restColor = new THREE.Color(rest);
  if (accent) accentColor = new THREE.Color(accent);
}

function showFallback() {
  if (!container) return;
  container.innerHTML =
    '<p class="bm-3d-fallback">3D anatomy view unavailable on this device — use the muscle groups list below to track muscles.</p>';
}

function computeVisibleBounds(root) {
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  let any = false;
  root.traverse((obj) => {
    if (obj.isMesh && obj.visible && obj.geometry) {
      obj.geometry.computeBoundingBox();
      tmp.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
      if (!any) {
        box.copy(tmp);
        any = true;
      } else {
        box.union(tmp);
      }
    }
  });
  if (!any) box.set(new THREE.Vector3(-0.3, 0, -0.3), new THREE.Vector3(0.3, 1.8, 0.3));
  return box;
}

function computeBoundsForList(meshes) {
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  let any = false;
  meshes.forEach((obj) => {
    if (!obj.geometry) return;
    obj.geometry.computeBoundingBox();
    tmp.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
    if (!any) {
      box.copy(tmp);
      any = true;
    } else {
      box.union(tmp);
    }
  });
  return any ? box : null;
}

function frameCamera() {
  if (!camera || !container) return;
  const w = container.clientWidth || 300;
  const h = container.clientHeight || 500;
  const aspect = w / h || 0.5;
  const margin = 1.04;
  let halfHeight = (modelSize.y / 2) * margin;
  let halfWidth = halfHeight * aspect;
  const neededHalfWidth = (modelSize.x / 2) * margin;
  if (halfWidth < neededHalfWidth) {
    halfWidth = neededHalfWidth;
    halfHeight = halfWidth / aspect;
  }
  camera.left = -halfWidth;
  camera.right = halfWidth;
  camera.top = halfHeight;
  camera.bottom = -halfHeight;
  camera.near = 0.01;
  camera.far = 20;
  const dist = Math.max(modelSize.x, modelSize.z) * 3 + 2;
  camera.position.set(modelCenter.x, modelCenter.y, modelCenter.z + dist);
  camera.lookAt(modelCenter);
  camera.updateProjectionMatrix();
}

function renderOnce() {
  if (renderer && scene && camera) renderer.render(scene, camera);
}

function ensureLoop() {
  if (loopRunning) return;
  loopRunning = true;
  requestAnimationFrame(tick);
}

function tick() {
  let needsRender = false;

  if (pivotGroup) {
    const diff = facingTargetAngle - pivotGroup.rotation.y;
    if (Math.abs(diff) > 0.001) {
      pivotGroup.rotation.y += diff * 0.18;
      needsRender = true;
    } else if (pivotGroup.rotation.y !== facingTargetAngle) {
      pivotGroup.rotation.y = facingTargetAngle;
      needsRender = true;
    }
  }

  const now = performance.now();
  popTweens.forEach((info, mat) => {
    const t = (now - info.start) / 500;
    if (t >= 1) {
      mat.emissiveIntensity = 0;
      popTweens.delete(mat);
    } else {
      mat.emissiveIntensity = 0.8 * (1 - t);
    }
    needsRender = true;
  });

  if (needsRender) renderOnce();

  const stillAnimating = (pivotGroup && Math.abs(facingTargetAngle - pivotGroup.rotation.y) > 0.001) || popTweens.size > 0;
  if (stillAnimating) {
    requestAnimationFrame(tick);
  } else {
    loopRunning = false;
  }
}

function applyMaterialsNow(flat, newlyTrainedKeys) {
  const newlySet = new Set(newlyTrainedKeys || []);
  let animated = false;
  clickableMeshes.forEach((mesh) => {
    const subs = mesh.userData.subgroups;
    const trained = subs.some((sub) => !!flat[sub]);
    const mat = mesh.material;
    mat.color.copy(trained ? accentColor : restColor);
    mat.color.offsetHSL(0, 0, mesh.userData.colorJitter || 0);
    mesh.userData.trained = trained;
    mesh.userData.baseColor = mat.color.clone();
    if (mesh === hoveredMesh) applyHoverTint(mesh);
    if (trained && subs.some((sub) => newlySet.has(sub))) {
      mat.emissive.copy(accentColor);
      mat.emissiveIntensity = 0.8;
      popTweens.set(mat, { start: performance.now() });
      animated = true;
    } else if (!trained) {
      mat.emissive.set(0x000000);
      mat.emissiveIntensity = 0;
    }
  });
  if (animated) ensureLoop();
  renderOnce();
}

// Lift the mesh's color toward white AND add a self-lit emissive glow, so a
// hovered muscle reads as unmistakably "lit" regardless of its base color.
// Skipped for a material mid pop-tween (tick() owns emissive there) so the
// two effects never fight; outside of an active tween emissiveIntensity is
// always 0 (see applyMaterialsNow), so hover is free to claim it.
function applyHoverTint(mesh) {
  const base = mesh.userData.baseColor;
  if (!base) return;
  const lift = mesh.userData.trained ? 0.14 : 0.22;
  mesh.material.color.copy(base).offsetHSL(0, 0, lift);
  if (!popTweens.has(mesh.material)) {
    mesh.material.emissive.copy(accentColor);
    mesh.material.emissiveIntensity = mesh.userData.trained ? 0.25 : 0.45;
  }
}

function clearHoverTint(mesh) {
  const base = mesh.userData.baseColor;
  if (base) mesh.material.color.copy(base);
  if (!popTweens.has(mesh.material)) {
    mesh.material.emissive.set(0x000000);
    mesh.material.emissiveIntensity = 0;
  }
}

function setHovered(mesh) {
  if (mesh === hoveredMesh) return;
  if (hoveredMesh) clearHoverTint(hoveredMesh);
  hoveredMesh = mesh;
  if (hoveredMesh) applyHoverTint(hoveredMesh);
  renderOnce();
}

function onPointerMove(e) {
  if (!ready) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, camera);
  const hits = raycaster.intersectObjects(clickableMeshes, false);
  setHovered(hits.length ? hits[0].object : null);
}

function onPointerLeaveCanvas() {
  setHovered(null);
}

function onPointerClick(e) {
  if (!ready) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, camera);
  const hits = raycaster.intersectObjects(clickableMeshes, false);
  if (hits.length && typeof onMuscleClick === "function") {
    // A mesh can represent more than one subgroup (shared rectus abdominis
    // mesh for "upper abs"/"lower abs") — clicking always targets the first;
    // the other is still reachable via the muscle groups chip list.
    onMuscleClick(hits[0].object.userData.subgroups[0]);
  }
}

function onModelLoaded(gltf) {
  const inner = gltf.scene;
  pivotGroup = new THREE.Group();
  scene.add(pivotGroup);
  pivotGroup.add(inner);

  const skullMeshes = [];

  inner.traverse((obj) => {
    if (!obj.isMesh) return;
    const data = obj.userData || {};
    const layer = data.layer;
    const tissue = data.tissue;
    const name = data.name || obj.name;
    const stemLower = stemOf(name).toLowerCase();

    if (SKULL_STEMS.has(stemLower)) skullMeshes.push(obj);

    if (layer === "skeleton") {
      obj.visible = false;
      return;
    }
    if (tissue === "eye" || FACE_HIDE_STEMS.has(stemLower)) {
      obj.visible = false;
      return;
    }
    const subgroups = STEM_TO_SUBGROUPS[stemLower];
    if (layer === "deep muscles" && !DEEP_EXCEPTIONS.has(stemLower)) {
      obj.visible = false;
      return;
    }
    const jitter = jitterFor(stemLower);
    const mat = new THREE.MeshStandardMaterial({
      color: restColor.clone(),
      roughness: 0.52 + jitter * 0.4,
      metalness: 0.05,
    });
    mat.color.offsetHSL(0, 0, jitter);
    obj.material = mat;
    if (subgroups) {
      obj.userData.subgroups = subgroups;
      obj.userData.colorJitter = jitter;
      obj.userData.trained = false;
      obj.userData.baseColor = mat.color.clone();
      clickableMeshes.push(obj);
    }
  });

  // matrixWorld is only kept up to date by the render loop / explicit calls;
  // right after load it's still identity, which silently drops the model's
  // root scale (glTF units -> meters) and produces a wildly oversized box.
  inner.updateMatrixWorld(true);

  const skullBox = computeBoundsForList(skullMeshes);
  if (skullBox) {
    const headCenter = skullBox.getCenter(new THREE.Vector3());
    const headSize = skullBox.getSize(new THREE.Vector3());
    const margin = 1.12;
    const dropExtra = headSize.y * 0.18; // stretch the chin down to meet the neck with no gap
    const headMat = new THREE.MeshStandardMaterial({
      color: restColor.clone(),
      roughness: 0.58,
      metalness: 0.04,
    });
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 40, 32), headMat);
    headMesh.scale.set(headSize.x * margin, headSize.y * margin + dropExtra, headSize.z * margin);
    headMesh.position.set(headCenter.x, headCenter.y - dropExtra * 0.4, headCenter.z);
    inner.add(headMesh);
    inner.updateMatrixWorld(true); // re-sync so the new head mesh is included below
  }

  const box = computeVisibleBounds(inner);
  const center = box.getCenter(new THREE.Vector3());
  inner.position.set(-center.x, 0, -center.z);
  pivotGroup.position.set(center.x, 0, center.z);
  modelCenter = center.clone();
  modelSize = box.getSize(new THREE.Vector3());

  frameCamera();
  ready = true;
  facingTargetAngle = pending.facing === "back" ? Math.PI : 0;
  if (pending.flat) applyMaterialsNow(pending.flat, pending.newlyTrained || []);
  renderOnce();
  if (facingTargetAngle !== 0) ensureLoop();
  if (typeof window.renderBodyMap === "function") window.renderBodyMap();
}

function resize() {
  if (!renderer || !container) return;
  const w = container.clientWidth;
  const h = container.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, true);
  if (ready) frameCamera();
  renderOnce();
}

function init(el) {
  if (!el || renderer) return;
  container = el;
  readCssColors();

  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10);

  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch (e) {
    console.error("BodyMap: WebGL unavailable", e);
    showFallback();
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.cursor = "pointer";
  container.innerHTML = "";
  container.appendChild(renderer.domElement);

  // Studio three-point setup. Camera sits on +Z looking at the origin, so
  // world +X reads as screen-right — key light goes on -X for "upper-left".
  scene.add(new THREE.AmbientLight(0xffffff, 0.65));
  const key = new THREE.DirectionalLight(0xffffff, 1.05);
  key.position.set(-1.3, 2.4, 2.4);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.42);
  fill.position.set(1.6, 0.8, -1.0);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffffff, 0.35);
  rim.position.set(0, 1.6, -2.4);
  scene.add(rim);

  renderer.domElement.addEventListener("click", onPointerClick);
  renderer.domElement.addEventListener("pointermove", onPointerMove);
  renderer.domElement.addEventListener("pointerleave", onPointerLeaveCanvas);

  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => resize()).observe(container);
  } else {
    window.addEventListener("resize", resize);
  }
  resize();

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.load(
    MODEL_URL,
    (gltf) => {
      onModelLoaded(gltf);
      resize();
    },
    undefined,
    (err) => {
      console.error("BodyMap: model failed to load", err);
      showFallback();
    }
  );
}

function updateMaterials(flat, newlyTrainedKeys) {
  pending.flat = flat;
  pending.newlyTrained = newlyTrainedKeys;
  if (!ready) return;
  applyMaterialsNow(flat, newlyTrainedKeys);
}

function setFacing(dir) {
  pending.facing = dir;
  if (!ready) return;
  setHovered(null); // rotating flips which muscles are under the pointer
  facingTargetAngle = dir === "back" ? Math.PI : 0;
  ensureLoop();
}

function isReady() {
  return ready;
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
