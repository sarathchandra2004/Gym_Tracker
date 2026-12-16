import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const POP_DURATION = 600; // ms
const FACING_DURATION = 500; // ms

let ready = false;
let scene, camera, renderer, controls, humanoid;
let subgroupMeshes = {};
let skinMaterial, restMaterial, trainedMaterial;
let animating = false;
let facingTween = null;
const popMeshes = new Set();

function cssColor(varName, fallbackHex) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  return new THREE.Color(v || fallbackHex);
}

function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function addMuscle(key, mesh) {
  mesh.userData.subgroup = key;
  mesh.material = restMaterial;
  (subgroupMeshes[key] = subgroupMeshes[key] || []).push(mesh);
  humanoid.add(mesh);
}

function addMirroredMuscle(key, makeGeometry, x, y, z) {
  [1, -1].forEach((side) => {
    const mesh = new THREE.Mesh(makeGeometry(), restMaterial);
    mesh.position.set(side * x, y, z);
    addMuscle(key, mesh);
  });
}

function addSkin(geometry, x, y, z, rotation) {
  const mesh = new THREE.Mesh(geometry, skinMaterial);
  mesh.position.set(x, y, z);
  if (rotation) mesh.rotation.copy(rotation);
  humanoid.add(mesh);
  return mesh;
}

function buildHumanoid() {
  humanoid = new THREE.Group();
  subgroupMeshes = {};

  // ---- Skin base (neutral, never recolored) ----
  addSkin(new THREE.SphereGeometry(0.1, 20, 16), 0, 1.68, 0); // head
  addSkin(new THREE.CylinderGeometry(0.045, 0.05, 0.08, 12), 0, 1.58, 0); // neck
  addSkin(new THREE.CapsuleGeometry(0.16, 0.57, 4, 12), 0, 1.235, 0); // torso core
  addSkin(new THREE.BoxGeometry(0.32, 0.2, 0.2), 0, 0.92, 0); // pelvis
  [1, -1].forEach((side) => {
    addSkin(new THREE.CapsuleGeometry(0.06, 0.37, 4, 10), side * 0.27, 1.335, 0); // upper arm
    addSkin(new THREE.CapsuleGeometry(0.05, 0.33, 4, 10), side * 0.27, 0.985, 0); // forearm
    addSkin(new THREE.SphereGeometry(0.055, 12, 10), side * 0.27, 0.76, 0); // hand
    addSkin(new THREE.CapsuleGeometry(0.09, 0.42, 4, 10), side * 0.11, 0.71, 0); // thigh
    addSkin(new THREE.CapsuleGeometry(0.065, 0.38, 4, 10), side * 0.1, 0.31, 0); // shin
    addSkin(new THREE.BoxGeometry(0.09, 0.06, 0.22), side * 0.1, 0.05, 0.05); // foot
  });

  // ---- Chest ----
  addMirroredMuscle("upper chest", () => new THREE.BoxGeometry(0.14, 0.09, 0.07), 0.13, 1.44, 0.13);
  addMirroredMuscle("mid chest", () => new THREE.BoxGeometry(0.15, 0.09, 0.08), 0.14, 1.33, 0.14);
  addMirroredMuscle("lower chest", () => new THREE.BoxGeometry(0.13, 0.08, 0.07), 0.12, 1.23, 0.12);

  // ---- Shoulders ----
  addMirroredMuscle("front delts", () => new THREE.SphereGeometry(0.075, 14, 12), 0.23, 1.52, 0.1);
  addMirroredMuscle("side delts", () => new THREE.SphereGeometry(0.075, 14, 12), 0.28, 1.52, 0);
  addMirroredMuscle("rear delts", () => new THREE.SphereGeometry(0.075, 14, 12), 0.23, 1.52, -0.1);

  // ---- Back ----
  addMirroredMuscle("lats", () => new THREE.BoxGeometry(0.1, 0.22, 0.08), 0.17, 1.18, -0.13);
  addMuscle("middle back", (() => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.06), restMaterial);
    m.position.set(0, 1.4, -0.14);
    return m;
  })());
  addMuscle("lower back", (() => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.06), restMaterial);
    m.position.set(0, 1.0, -0.13);
    return m;
  })());

  // ---- Core ----
  addMuscle("upper abs", (() => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.06), restMaterial);
    m.position.set(0, 1.26, 0.14);
    return m;
  })());
  addMuscle("lower abs", (() => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.06), restMaterial);
    m.position.set(0, 1.12, 0.13);
    return m;
  })());
  addMirroredMuscle("obliques", () => new THREE.BoxGeometry(0.07, 0.18, 0.07), 0.17, 1.18, 0.07);

  // ---- Legs ----
  addMirroredMuscle("quadriceps", () => new THREE.CapsuleGeometry(0.06, 0.3, 4, 10), 0.11, 0.72, 0.09);
  addMirroredMuscle("hamstrings", () => new THREE.CapsuleGeometry(0.06, 0.3, 4, 10), 0.11, 0.7, -0.09);
  addMirroredMuscle("glutes", () => new THREE.SphereGeometry(0.09, 14, 12), 0.1, 0.9, -0.12);
  addMirroredMuscle("calves", () => new THREE.CapsuleGeometry(0.055, 0.22, 4, 10), 0.1, 0.32, -0.04);

  // ---- Biceps (front of upper arm) ----
  addMirroredMuscle("biceps long head", () => new THREE.SphereGeometry(0.045, 12, 10), 0.285, 1.4, 0.075);
  addMirroredMuscle("biceps short head", () => new THREE.SphereGeometry(0.045, 12, 10), 0.255, 1.4, 0.08);
  addMirroredMuscle("brachialis", () => new THREE.SphereGeometry(0.04, 12, 10), 0.27, 1.22, 0.06);

  // ---- Triceps (back of upper arm) ----
  addMirroredMuscle("triceps long head", () => new THREE.CapsuleGeometry(0.045, 0.18, 4, 10), 0.265, 1.37, -0.07);
  addMirroredMuscle("triceps lateral head", () => new THREE.SphereGeometry(0.04, 12, 10), 0.3, 1.3, -0.06);
  addMirroredMuscle("triceps medial head", () => new THREE.SphereGeometry(0.035, 12, 10), 0.26, 1.18, -0.05);

  scene.add(humanoid);
}

function refreshMaterialColors() {
  skinMaterial.color.copy(cssColor("--surface", "#1e242e"));
  restMaterial.color.copy(cssColor("--surface-2", "#262d39"));
  trainedMaterial.color.copy(cssColor("--accent", "#4fd1a5"));
  trainedMaterial.emissive.copy(cssColor("--accent", "#4fd1a5"));
}

function renderOnce() {
  if (renderer) renderer.render(scene, camera);
}

function tick() {
  let active = false;
  const camChanged = controls.update();
  if (camChanged) active = true;

  const now = performance.now();
  if (facingTween) {
    const t = Math.min(1, (now - facingTween.start) / FACING_DURATION);
    humanoid.rotation.y = THREE.MathUtils.lerp(facingTween.from, facingTween.to, easeInOutQuad(t));
    if (t >= 1) facingTween = null;
    else active = true;
  }

  popMeshes.forEach((mesh) => {
    const elapsed = now - mesh.userData.popStart;
    if (elapsed < POP_DURATION) {
      const t = elapsed / POP_DURATION;
      mesh.scale.setScalar(1 + Math.sin(t * Math.PI) * 0.18);
      active = true;
    } else {
      mesh.scale.setScalar(1);
      popMeshes.delete(mesh);
    }
  });

  renderer.render(scene, camera);
  if (active) requestAnimationFrame(tick);
  else animating = false;
}

function ensureAnimating() {
  if (!animating) {
    animating = true;
    requestAnimationFrame(tick);
  }
}

function init(container) {
  if (ready || !container) return;

  let testCtx;
  try {
    const testCanvas = document.createElement("canvas");
    testCtx = testCanvas.getContext("webgl") || testCanvas.getContext("experimental-webgl");
  } catch (e) {
    testCtx = null;
  }
  if (!testCtx) return;

  const width = container.clientWidth || 300;
  const height = container.clientHeight || 260;

  try {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 10);
    camera.position.set(0, 1.1, 2.5);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "none";
    container.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 0.9);
    key.position.set(1.5, 2.5, 2);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xffffff, 0.35);
    rim.position.set(-1.5, 1, -2);
    scene.add(rim);

    skinMaterial = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.05 });
    restMaterial = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.1 });
    trainedMaterial = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.1, emissiveIntensity: 0.35 });
    refreshMaterialColors();

    buildHumanoid();

    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.0, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.rotateSpeed = 0.6;
    controls.minPolarAngle = Math.PI / 2 - 0.35;
    controls.maxPolarAngle = Math.PI / 2 + 0.35;
    controls.addEventListener("start", ensureAnimating);
    controls.update();

    if (window.ResizeObserver) {
      new ResizeObserver(() => {
        const w = container.clientWidth || width;
        const h = container.clientHeight || height;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        renderOnce();
      }).observe(container);
    }

    ready = true;
    renderOnce();
  } catch (e) {
    ready = false;
  }
}

function updateMaterials(flat, newlyTrainedKeys) {
  if (!ready) return;
  refreshMaterialColors();
  Object.entries(subgroupMeshes).forEach(([key, meshes]) => {
    const isTrained = !!flat[key];
    meshes.forEach((m) => {
      m.material = isTrained ? trainedMaterial : restMaterial;
    });
  });
  (newlyTrainedKeys || []).forEach((key) => {
    (subgroupMeshes[key] || []).forEach((m) => {
      m.userData.popStart = performance.now();
      popMeshes.add(m);
    });
  });
  if (popMeshes.size) ensureAnimating();
  else renderOnce();
}

function setFacing(dir) {
  if (!ready) return;
  const target = dir === "back" ? Math.PI : 0;
  if (humanoid.rotation.y === target && !facingTween) return;
  facingTween = { from: humanoid.rotation.y, to: target, start: performance.now() };
  ensureAnimating();
}

function isReady() {
  return ready;
}

window.BodyMap3D = { init, updateMaterials, setFacing, isReady };
