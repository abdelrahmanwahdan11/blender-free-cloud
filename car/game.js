import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import * as CANNON from "cannon-es";
import { CarAudio } from "./audio.js";

// Constants
const ROAD_WIDTH = 12.6;          // 3 lanes × 4.2m
const LANES = [-4.2, 0.0, 4.2];
const BARRIER_X = 6.72;
const WALL_LIMIT_X = 5.16;        // car touches neon barrier face smoothly here
const SEG_LEN = 16.0;
const SEG_COUNT = 18;             // 288m endless horizon pool
const POOL_LEN = SEG_LEN * SEG_COUNT;

const STORE_BEST_SPEED = "apex_hw_best_speed_v1";
const STORE_BEST_DIST = "apex_hw_best_dist_v1";
const STORE_BEST_SCORE = "apex_hw_best_score_v1";

// DOM
const shakeRoot = document.getElementById("shake-root");
const canvas = document.getElementById("car-canvas");
const impactVignette = document.getElementById("impact-vignette");
const speedVal = document.getElementById("speed-val");
const distVal = document.getElementById("dist-val");
const scoreVal = document.getElementById("score-val");
const nitroFill = document.getElementById("nitro-fill");
const bestSpeedMini = document.getElementById("best-speed-mini");
const toastEl = document.getElementById("toast");

const startOverlay = document.getElementById("start-overlay");
const loadTrack = document.getElementById("load-track");
const loadFill = document.getElementById("load-fill");
const btnPlay = document.getElementById("btn-play");
const btnMute = document.getElementById("btn-mute");
const btnReset = document.getElementById("btn-reset");
const iconSoundOn = document.getElementById("icon-sound-on");
const iconSoundOff = document.getElementById("icon-sound-off");
const btnLeft = document.getElementById("btn-left");
const btnRight = document.getElementById("btn-right");
const btnNitro = document.getElementById("btn-nitro");

const menuBestSpeed = document.getElementById("menu-best-speed");
const menuBestDist = document.getElementById("menu-best-dist");
const menuBestScore = document.getElementById("menu-best-score");

const audio = new CarAudio();

// Renderer
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: "high-performance",
});
const dpr = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(dpr);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.88;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// Night Highway Scene
const scene = new THREE.Scene();
scene.background = new THREE.Color("#060912");
scene.fog = new THREE.FogExp2("#060912", 0.0085);

// Custom Dark Neon PMREM Studio (sharp reflections on metallic crimson car paint!)
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.background = new THREE.Color("#080c15");
const addEnvPanel = (pos, size, color, intensity) => {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) });
  const box = new THREE.Mesh(new THREE.BoxGeometry(...size), m);
  box.position.set(...pos);
  envScene.add(box);
};
addEnvPanel([-16, 7, 0], [0.6, 4.5, 24], "#28c2ff", 2.4);
addEnvPanel([16, 7, 0], [0.6, 4.5, 24], "#ff8d30", 2.2);
addEnvPanel([0, 14, 0], [6, 0.5, 22], "#fff0dc", 1.3);
addEnvPanel([0, 5, -20], [16, 3.0, 0.6], "#ffaa52", 1.2);
scene.environment = pmrem.fromScene(envScene, 0.03).texture;
envScene.traverse((o) => {
  if (o.geometry) o.geometry.dispose();
  if (o.material) o.material.dispose();
});
pmrem.dispose();

// Camera (dynamic FOV boost on Nitro!)
const BASE_FOV = 58;
const NITRO_FOV = 78;
const camera = new THREE.PerspectiveCamera(BASE_FOV, window.innerWidth / window.innerHeight, 0.2, 320);
camera.position.set(0, 3.05, 7.6);

// Post-processing (selective UnrealBloomPass for headlights, taillights, neon barriers & sparks!)
let composer = null;
let bloomPass = null;
try {
  composer = new EffectComposer(renderer);
  composer.setPixelRatio(dpr);
  composer.setSize(window.innerWidth, window.innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.34,
    0.42,
    1.22
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
} catch (err) {
  console.warn("Composer unavailable:", err);
  composer = null;
}

// Highway Lighting
scene.add(new THREE.HemisphereLight("#6db8f5", "#24160e", 0.34));
const keyDir = new THREE.DirectionalLight("#ffe4c2", 1.35);
keyDir.position.set(-10, 22, 16);
keyDir.castShadow = true;
keyDir.shadow.mapSize.set(1024, 1024);
keyDir.shadow.camera.left = -16;
keyDir.shadow.camera.right = 16;
keyDir.shadow.camera.top = 24;
keyDir.shadow.camera.bottom = -16;
keyDir.shadow.bias = -0.0005;
scene.add(keyDir);

const rimL = new THREE.DirectionalLight("#2cc2ff", 0.9);
rimL.position.set(-18, 9, -6);
scene.add(rimL);
const rimR = new THREE.DirectionalLight("#ff8c2c", 0.85);
rimR.position.set(18, 9, -6);
scene.add(rimR);

// Soft atmospheric night horizon glow (radial gradient — zero hard disk edge!)
{
  const hc = document.createElement("canvas");
  hc.width = 256;
  hc.height = 256;
  const hctx = hc.getContext("2d");
  const grad = hctx.createRadialGradient(128, 128, 4, 128, 128, 124);
  grad.addColorStop(0.0, "rgba(255, 140, 62, 0.65)");
  grad.addColorStop(0.32, "rgba(255, 92, 38, 0.28)");
  grad.addColorStop(0.68, "rgba(42, 118, 185, 0.08)");
  grad.addColorStop(1.0, "rgba(6, 9, 18, 0.0)");
  hctx.fillStyle = grad;
  hctx.fillRect(0, 0, 256, 256);
  const hTex = new THREE.CanvasTexture(hc);
  hTex.colorSpace = THREE.SRGBColorSpace;
  const horizonGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 140),
    new THREE.MeshBasicMaterial({ map: hTex, transparent: true, fog: false, depthWrite: false })
  );
  horizonGlow.position.set(0, 16, -225);
  scene.add(horizonGlow);
}

// Procedural Wet Asphalt Road Texture
function createAsphaltTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#12161f";
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 16 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 7})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Slight tire track sheen darken
  ctx.fillStyle = "rgba(6,8,12,0.34)";
  for (const laneX of [85, 256, 427]) {
    ctx.fillRect(laneX - 42, 0, 22, 512);
    ctx.fillRect(laneX + 20, 0, 22, 512);
  }

  // Outer glowing shoulder lines
  ctx.fillStyle = "#3ac4ff";
  ctx.fillRect(10, 0, 8, 512);
  ctx.fillStyle = "#ff9638";
  ctx.fillRect(494, 0, 8, 512);

  // Dashed lane separators (3 lanes -> dividers at x=170 and x=341)
  ctx.fillStyle = "rgba(244, 241, 234, 0.78)";
  for (let y = 24; y < 512; y += 128) {
    ctx.fillRect(167, y, 7, 68);
    ctx.fillRect(338, y, 7, 68);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

// Speed lines (visible during Nitro!)
const speedLinesGroup = new THREE.Group();
const speedLines = [];
{
  const lineGeo = new THREE.BoxGeometry(0.04, 0.04, 5.5);
  for (let i = 0; i < 28; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? "#8de0ff" : "#ffc578",
      transparent: true,
      opacity: 0,
    });
    const m = new THREE.Mesh(lineGeo, mat);
    const side = i % 2 === 0 ? -1 : 1;
    m.position.set(
      side * (4.2 + Math.random() * 5.2),
      0.8 + Math.random() * 4.2,
      -Math.random() * 90
    );
    speedLinesGroup.add(m);
    speedLines.push(m);
  }
  scene.add(speedLinesGroup);
}

// Spark Particles Pool
const sparkGeo = new THREE.BoxGeometry(0.042, 0.042, 0.42);
const sparkGroup = new THREE.Group();
scene.add(sparkGroup);
const sparks = [];

function spawnGrindSparks(pos, sideDir, count = 8, intense = false) {
  if (sparks.length > 150) return;
  for (let i = 0; i < count; i++) {
    const isHot = Math.random() > 0.35;
    const mat = new THREE.MeshBasicMaterial({
      color: isHot ? "#ff9226" : "#fff0a8",
      transparent: true,
      opacity: 1,
    });
    const mesh = new THREE.Mesh(sparkGeo, mat);
    mesh.position.set(
      pos.x + (Math.random() - 0.5) * 0.16,
      pos.y + Math.random() * 0.36,
      pos.z + (Math.random() - 0.5) * 0.85
    );
    const speed = intense ? 9 + Math.random() * 14 : 6 + Math.random() * 9;
    const vel = new THREE.Vector3(
      sideDir * (2.6 + Math.random() * 4.8),
      2.2 + Math.random() * (intense ? 5.2 : 3.2),
      speed * 0.95
    );
    mesh.lookAt(mesh.position.clone().add(vel));
    sparkGroup.add(mesh);
    sparks.push({ mesh, vel, age: 0, life: 0.24 + Math.random() * 0.24 });
  }
}

// State
const gltfLoader = new GLTFLoader();
let gameState = "loading"; // loading | menu | playing
let playerCar = null;
let carWheels = { front: [], rear: [] };
let flameMeshes = [];
let roadSegments = [];
let obstaclePool = [];     // pooled traffic & barricades + physics bodies
let propsTemplates = {};

let physicsWorld = null;
let playerBody = null;
let matTrafficShared = null;

// Driving physics variables
let roadSpeed = 42.0;      // m/s (~151 km/h initial cruise!)
let targetCruiseSpeed = 42.0;
let carX = 0.0;
let carVx = 0.0;
let steerAngle = 0.0;
let distMeters = 0;
let score = 0;
let combo = 0;
let comboTimer = 0;
let nitro = 100;           // 0..100
let nitroActive = false;
let scrapingSide = 0;      // -1 left, +1 right, 0 none
let lastVibeAt = 0;
let lastHitShakeAt = 0;
let camShake = 0;
let spawnCooldown = 1.1;
let toastTimer = null;

let bestSpeedKmh = parseFloat(localStorage.getItem(STORE_BEST_SPEED) || "0");
let bestDistKm = parseFloat(localStorage.getItem(STORE_BEST_DIST) || "0");
let bestScore = parseInt(localStorage.getItem(STORE_BEST_SCORE) || "0", 10);

// Input
const input = { left: false, right: false, nitro: false };

function showToast(msg, ms = 1600) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), ms);
}

function triggerImpactFeedback(strength = 1.0, vibePattern = [80, 30, 120]) {
  const now = performance.now();
  // Real device vibration (Android Chrome etc.)
  if (navigator.vibrate && now - lastVibeAt > 280) {
    lastVibeAt = now;
    try {
      navigator.vibrate(vibePattern);
    } catch (_e) {}
  }
  // Intense camera shake + CSS screen/HUD shake (gives crisp visceral impact on iPhone Safari too!)
  camShake = Math.min(0.92, Math.max(camShake, 0.42 * strength));
  if (now - lastHitShakeAt > 180) {
    lastHitShakeAt = now;
    shakeRoot.classList.remove("shake-hit");
    void shakeRoot.offsetWidth; // restart CSS shake cleanly
    shakeRoot.classList.add("shake-hit");
    impactVignette.classList.add("flash");
    setTimeout(() => impactVignette.classList.remove("flash"), 170);
  }
}

function updateRecordsDisplay() {
  const spd = Math.round(bestSpeedKmh);
  menuBestSpeed.textContent = `${spd} km/h`;
  menuBestDist.textContent = `${bestDistKm.toFixed(2)} km`;
  menuBestScore.textContent = bestScore.toLocaleString("en-US");
  bestSpeedMini.innerHTML = `أعلى: <span dir="ltr" style="unicode-bidi:isolate">${spd} km/h</span>`;
}

function enhanceCarMaterials(root, isPlayer = false) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mn = o.material?.name || "";
    const isLED = mn.includes("LED") || mn.includes("Neon") || mn.includes("Reflect");
    if (isLED) {
      o.castShadow = false;
      o.receiveShadow = false;
      if (o.material && "emissiveIntensity" in o.material) {
        o.material.emissiveIntensity = mn.includes("Taillight") ? 3.2 : mn.includes("Headlight") ? 2.8 : 2.1;
      }
    } else {
      o.castShadow = isPlayer || o.name.includes("Traffic") || o.name.includes("Barricade");
      o.receiveShadow = true;
      if (o.material && "envMapIntensity" in o.material) {
        if (mn.includes("Paint") || mn.includes("Silver") || mn.includes("Cobalt") || mn.includes("Glass") || mn.includes("Rim") || mn.includes("Chrome")) {
          o.material.envMapIntensity = isPlayer ? 1.25 : 0.9;
        } else {
          o.material.envMapIntensity = 0.45;
        }
      }
    }
  });
}

// Build dual exhaust Nitro flame cones right at car rear exhaust tips (Blender ±0.34, -2.26, 0.29 -> Three.js ±0.34, 0.29, +2.26)
function attachNitroFlames(carObj) {
  flameMeshes = [];
  const outerGeo = new THREE.ConeGeometry(0.11, 1.35, 10);
  outerGeo.rotateX(Math.PI / 2); // tip pointing along +Z backward!
  const innerGeo = new THREE.ConeGeometry(0.06, 0.85, 8);
  innerGeo.rotateX(Math.PI / 2);

  [-0.34, 0.34].forEach((exX) => {
    const outer = new THREE.Mesh(
      outerGeo,
      new THREE.MeshBasicMaterial({ color: "#ff6d1f", transparent: true, opacity: 0.9, depthWrite: false })
    );
    outer.position.set(exX, 0.29, 2.95);
    outer.visible = false;
    carObj.add(outer);

    const inner = new THREE.Mesh(
      innerGeo,
      new THREE.MeshBasicMaterial({ color: "#68e8ff", transparent: true, opacity: 0.95, depthWrite: false })
    );
    inner.position.set(exX, 0.29, 2.75);
    inner.visible = false;
    carObj.add(inner);

    flameMeshes.push(outer, inner);
  });

  // Forward glowing headlight beam cones on road surface
  const hlSpot = new THREE.SpotLight("#e8f6ff", 28, 42, Math.PI / 5.2, 0.65, 1.2);
  hlSpot.position.set(0, 0.65, -2.2);
  hlSpot.target.position.set(0, 0.0, -24);
  carObj.add(hlSpot);
  carObj.add(hlSpot.target);
}

function initPhysics() {
  physicsWorld = new CANNON.World({ gravity: new CANNON.Vec3(0, 0, 0) });
  physicsWorld.broadphase = new CANNON.SAPBroadphase(physicsWorld);
  physicsWorld.allowSleep = false;

  const matCar = new CANNON.Material("playerCar");
  const matWall = new CANNON.Material("barrierWall");
  matTrafficShared = new CANNON.Material("traffic");

  physicsWorld.addContactMaterial(new CANNON.ContactMaterial(matCar, matWall, { friction: 0.08, restitution: 0.25 }));
  physicsWorld.addContactMaterial(new CANNON.ContactMaterial(matCar, matTrafficShared, { friction: 0.12, restitution: 0.32 }));

  playerBody = new CANNON.Body({
    mass: 1200,
    material: matCar,
    shape: new CANNON.Box(new CANNON.Vec3(1.14, 0.56, 2.18)),
    position: new CANNON.Vec3(0, 0.6, 0),
    linearFactor: new CANNON.Vec3(1, 0, 0),
    angularFactor: new CANNON.Vec3(0, 0, 0),
  });
  playerBody.userData = { kind: "player" };
  physicsWorld.addBody(playerBody);

  // Two continuous neon jersey barrier walls matching visual inner faces (±6.34m)
  [-BARRIER_X - 0.18, BARRIER_X + 0.18].forEach((wx, idx) => {
    const wall = new CANNON.Body({
      mass: 0,
      material: matWall,
      shape: new CANNON.Box(new CANNON.Vec3(0.55, 1.0, 40)),
      position: new CANNON.Vec3(wx, 0.6, 0),
    });
    wall.userData = { kind: "wall", side: idx === 0 ? -1 : 1 };
    physicsWorld.addBody(wall);
  });

  // Real cannon-es collision feedback -> intense shake, vibration, sparks, crunch audio & speed drop!
  playerBody.addEventListener("collide", (e) => {
    if (gameState !== "playing") return;
    const other = e.body.userData;
    if (!other) return;

    if (other.kind === "traffic") {
      if (other.entry && !other.entry.hitCooldown) {
        other.entry.hitCooldown = true;
        const sideDir = carX >= other.entry.x ? 1 : -1;
        carVx = sideDir * 11.5;
        roadSpeed = Math.max(24.0, roadSpeed * 0.72);
        combo = 0;
        nitroActive = false;
        audio.playCrash(1.15);
        triggerImpactFeedback(1.25, [80, 30, 120]);
        spawnGrindSparks(new THREE.Vector3(carX - sideDir * 1.15, 0.45, 0.2), sideDir, 22, true);
        showToast("احتكاك قوي! استمر بالسباق!", 1300);
      }
    } else if (other.kind === "wall") {
      scrapingSide = other.side;
      triggerImpactFeedback(0.75, [80, 30, 120]);
      spawnGrindSparks(new THREE.Vector3(other.side * (WALL_LIMIT_X + 1.05), 0.4, 0.2), -other.side, 12, false);
    }
  });
}

function buildEndlessRoadPool() {
  const asphaltTex = createAsphaltTexture();
  asphaltTex.repeat.set(1, 2);
  const roadGeo = new THREE.PlaneGeometry(ROAD_WIDTH + 1.0, SEG_LEN);
  roadGeo.rotateX(-Math.PI / 2);
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.46,
    metalness: 0.14,
    envMapIntensity: 0.55,
  });

  const shoulderGeo = new THREE.PlaneGeometry(36, SEG_LEN);
  shoulderGeo.rotateX(-Math.PI / 2);
  const shoulderMat = new THREE.MeshStandardMaterial({
    color: "#090c14",
    roughness: 0.92,
    metalness: 0.05,
  });

  const barrierTpl = propsTemplates.Barrier_Unit;
  const gantryTpl = propsTemplates.Overhead_Gantry;

  roadSegments = [];
  for (let i = 0; i < SEG_COUNT; i++) {
    const grp = new THREE.Group();
    grp.position.z = 16 - i * SEG_LEN;

    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    grp.add(roadMesh);

    const groundL = new THREE.Mesh(shoulderGeo, shoulderMat);
    groundL.position.set(-24.8, -0.04, 0);
    grp.add(groundL);
    const groundR = new THREE.Mesh(shoulderGeo, shoulderMat);
    groundR.position.set(24.8, -0.04, 0);
    grp.add(groundR);

    // 4 continuous barrier units (4m each) on BOTH left and right sides
    if (barrierTpl) {
      for (let b = 0; b < 4; b++) {
        const bz = -SEG_LEN / 2 + 2.0 + b * 4.0;
        const bl = barrierTpl.clone(true);
        bl.position.set(-BARRIER_X, 0, bz);
        grp.add(bl);

        const br = barrierTpl.clone(true);
        br.position.set(BARRIER_X, 0, bz);
        br.rotation.y = Math.PI;
        grp.add(br);
      }
    }

    // Periodic dramatic glowing Overhead Gantry arches
    if (gantryTpl && i % 3 === 1) {
      const g = gantryTpl.clone(true);
      g.position.set(0, 0, 0);
      grp.add(g);
    }

    scene.add(grp);
    roadSegments.push(grp);
  }
}

function buildObstaclePool() {
  const specs = [
    { key: "Traffic_Sedan", halfSize: [0.95, 0.72, 2.15], speedMin: 16, speedMax: 23, count: 4 },
    { key: "Traffic_SUV", halfSize: [1.04, 0.88, 2.30], speedMin: 13, speedMax: 19, count: 3 },
    { key: "Traffic_Sports", halfSize: [1.00, 0.65, 2.20], speedMin: 21, speedMax: 29, count: 3 },
    { key: "Road_Barricade", halfSize: [1.22, 0.62, 0.45], speedMin: 0, speedMax: 0, count: 3 },
  ];

  obstaclePool = [];

  for (const sp of specs) {
    const tpl = propsTemplates[sp.key];
    if (!tpl) continue;
    for (let i = 0; i < sp.count; i++) {
      const mesh = tpl.clone(true);
      mesh.visible = false;
      mesh.position.set(0, 0, -500);
      scene.add(mesh);

      const body = new CANNON.Body({
        mass: 0,
        type: CANNON.Body.KINEMATIC,
        material: matTrafficShared,
        shape: new CANNON.Box(new CANNON.Vec3(...sp.halfSize)),
        position: new CANNON.Vec3(0, sp.halfSize[1], -500),
      });
      const entry = {
        key: sp.key,
        mesh,
        body,
        halfSize: sp.halfSize,
        speedMin: sp.speedMin,
        speedMax: sp.speedMax,
        ownSpeed: 0,
        lane: 0,
        x: 0,
        z: -500,
        active: false,
        hitCooldown: false,
        nearMissed: false,
      };
      body.userData = { kind: "traffic", entry };
      physicsWorld.addBody(body);
      obstaclePool.push(entry);
    }
  }
}

function spawnTrafficWave() {
  // Always leave at least 1 lane wide open!
  const count = Math.random() < 0.42 ? 2 : 1;
  const available = [0, 1, 2];
  for (let i = 0; i < count; i++) {
    const pickIdx = Math.floor(Math.random() * available.length);
    const laneIdx = available.splice(pickIdx, 1)[0];
    const laneX = LANES[laneIdx];

    // Find an inactive pooled obstacle
    const candidates = obstaclePool.filter((o) => !o.active);
    if (!candidates.length) return;
    const entry = candidates[Math.floor(Math.random() * candidates.length)];

    // Avoid overlapping recently spawned vehicles in same lane
    const spawnZ = -215 - i * (6 + Math.random() * 14);
    const blocked = obstaclePool.some((o) => o.active && o.lane === laneIdx && Math.abs(o.z - spawnZ) < 22);
    if (blocked) continue;

    entry.active = true;
    entry.lane = laneIdx;
    entry.x = laneX;
    entry.z = spawnZ;
    entry.hitCooldown = false;
    entry.nearMissed = false;
    entry.ownSpeed = entry.speedMax > 0
      ? entry.speedMin + Math.random() * (entry.speedMax - entry.speedMin)
      : 0;
    entry.mesh.visible = true;
    entry.mesh.position.set(entry.x, 0, entry.z);
    entry.body.position.set(entry.x, entry.halfSize[1], entry.z);
  }
}

async function boot() {
  try {
    updateRecordsDisplay();
    loadFill.style.width = "30%";
    const [carGltf, propsGltf] = await Promise.all([
      gltfLoader.loadAsync("assets/race_car.glb"),
      gltfLoader.loadAsync("assets/highway_props.glb"),
    ]);
    loadFill.style.width = "75%";

    playerCar = carGltf.scene;
    enhanceCarMaterials(playerCar, true);
    attachNitroFlames(playerCar);
    scene.add(playerCar);

    // Separate independent rotating/steerable wheels from race_car.glb
    ["Wheel_FL", "Wheel_FR"].forEach((n) => {
      const w = playerCar.getObjectByName(n);
      if (w) {
        w.rotation.order = "YXZ";
        carWheels.front.push(w);
      }
    });
    ["Wheel_RL", "Wheel_RR"].forEach((n) => {
      const w = playerCar.getObjectByName(n);
      if (w) carWheels.rear.push(w);
    });

    // Extract named templates from highway_props.glb
    propsGltf.scene.children.forEach((child) => {
      enhanceCarMaterials(child, false);
      propsTemplates[child.name] = child;
    });

    initPhysics();
    buildEndlessRoadPool();
    buildObstaclePool();

    loadFill.style.width = "100%";
    loadTrack.style.display = "none";
    btnPlay.disabled = false;
    btnPlay.textContent = "انطلق الآن!";
    gameState = "menu";

    // Expose verification hook
    window.__APEX_HIGHWAY__ = {
      getState: () => ({
        gameState,
        speedKmh: Math.round(roadSpeed * 3.6),
        distKm: distMeters / 1000,
        score,
        combo,
        nitro: Math.round(nitro),
        carX,
        activeObstacles: obstaclePool.filter((o) => o.active).length,
      }),
      start: () => startGame(),
      triggerWallTest: (side = 1) => {
        scrapingSide = side;
        carX = side * WALL_LIMIT_X;
        audio.playCrash(0.95);
        triggerImpactFeedback(1.0, [80, 30, 120]);
        spawnGrindSparks(new THREE.Vector3(side * (WALL_LIMIT_X + 1.05), 0.45, 0.2), -side, 22, true);
      },
      setNitro: (on) => { input.nitro = Boolean(on); },
    };
  } catch (err) {
    console.error("Failed to boot APEX HIGHWAY:", err);
    btnPlay.textContent = "تعذّر التحميل — افتح عبر HTTP";
    showToast("تأكد من تشغيل اللعبة عبر خادم HTTP أو GitHub Pages", 4500);
  }
}

function resetRun() {
  carX = 0;
  carVx = 0;
  steerAngle = 0;
  roadSpeed = 40.0;
  targetCruiseSpeed = 40.0;
  distMeters = 0;
  score = 0;
  combo = 0;
  comboTimer = 0;
  nitro = 100;
  nitroActive = false;
  scrapingSide = 0;
  spawnCooldown = 0.8;
  obstaclePool.forEach((o) => {
    o.active = false;
    o.z = -500;
    o.mesh.visible = false;
    o.body.position.set(0, o.halfSize[1], -500);
  });
  speedVal.textContent = "0";
  distVal.textContent = "0.00 km";
  scoreVal.textContent = "0";
}

function startGame() {
  audio.unlock();
  resetRun();
  gameState = "playing";
  startOverlay.classList.add("hidden");
  showToast("انطلق! تفادَ السيارات وشغّل النيترو!", 2200);
}

// Button & Keyboard Controls
function bindHold(el, key) {
  const down = (e) => {
    e.preventDefault();
    audio.unlock();
    input[key] = true;
    el.classList.add("pressed");
  };
  const up = (e) => {
    e.preventDefault();
    input[key] = false;
    el.classList.remove("pressed");
  };
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
  el.addEventListener("pointerleave", up);
}

bindHold(btnLeft, "left");
bindHold(btnRight, "right");
bindHold(btnNitro, "nitro");

window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === "a" || k === "arrowleft") input.left = true;
  if (k === "d" || k === "arrowright") input.right = true;
  if (k === "shift" || k === " " || k === "w" || k === "arrowup") {
    if (gameState === "menu" && k === " ") {
      e.preventDefault();
      startGame();
      return;
    }
    input.nitro = true;
  }
});
window.addEventListener("keyup", (e) => {
  const k = e.key.toLowerCase();
  if (k === "a" || k === "arrowleft") input.left = false;
  if (k === "d" || k === "arrowright") input.right = false;
  if (k === "shift" || k === " " || k === "w" || k === "arrowup") input.nitro = false;
});

btnPlay.addEventListener("click", startGame);
btnReset.addEventListener("click", () => {
  audio.unlock();
  resetRun();
  if (gameState === "menu") startGame();
  else showToast("تم تصفير المسافة والنقاط", 1300);
});
btnMute.addEventListener("click", () => {
  audio.unlock();
  const next = !audio.muted;
  audio.setMuted(next);
  iconSoundOn.style.display = next ? "none" : "block";
  iconSoundOff.style.display = next ? "block" : "none";
});

window.addEventListener("resize", () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  if (composer) composer.setSize(w, h);
  if (bloomPass) bloomPass.resolution.set(w, h);
});

// Register Network-First PWA Service Worker
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("game/sw.js", { updateViaCache: "none" })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  });
}

// Main Game Loop
const clock = new THREE.Clock();
let sparkAccum = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const nowSec = performance.now() / 1000;

  if (gameState === "menu" && playerCar) {
    // Cinematic rolling night-highway preview behind start overlay
    const cruise = 24.0;
    for (const seg of roadSegments) {
      seg.position.z += cruise * dt;
      if (seg.position.z > 28) seg.position.z -= POOL_LEN;
    }
    carWheels.front.forEach((w) => { w.rotation.x -= cruise * dt * 2.5; });
    carWheels.rear.forEach((w) => { w.rotation.x -= cruise * dt * 2.4; });
    const ang = nowSec * 0.45;
    camera.position.set(Math.sin(ang) * 4.2, 2.3 + Math.sin(ang * 1.3) * 0.25, 6.2 + Math.cos(ang) * 1.1);
    camera.lookAt(0, 0.7, -3.5);
  }

  if (gameState === "playing" && playerCar && physicsWorld) {
    // Progressive Endless Highway Speed Ramp (144 km/h -> 295 km/h base, up to 375 km/h Nitro!)
    targetCruiseSpeed = Math.min(82.0, 41.0 + (distMeters / 1000) * 6.5);

    nitroActive = input.nitro && nitro > 2.5;
    if (nitroActive) {
      nitro = Math.max(0, nitro - dt * 28.0);
    } else {
      nitro = Math.min(100, nitro + dt * 9.5);
    }

    const desiredSpeed = nitroActive ? targetCruiseSpeed + 22.0 : targetCruiseSpeed;
    const accelRate = desiredSpeed > roadSpeed ? (nitroActive ? 26.0 : 12.5) : 14.0;
    roadSpeed += Math.sign(desiredSpeed - roadSpeed) * Math.min(Math.abs(desiredSpeed - roadSpeed), accelRate * dt);

    // Steering & responsive lateral physics
    const steerDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const targetVx = steerDir * (nitroActive ? 15.8 : 13.4);
    carVx += (targetVx - carVx) * (1 - Math.exp(-11.5 * dt));
    carX += carVx * dt;

    // Continuous neon guardrail scrape detection & spark storm!
    scrapingSide = 0;
    if (carX > WALL_LIMIT_X) {
      carX = WALL_LIMIT_X;
      if (carVx > 0) carVx *= -0.18;
      scrapingSide = 1;
      roadSpeed = Math.max(24.0, roadSpeed - 6.5 * dt);
    } else if (carX < -WALL_LIMIT_X) {
      carX = -WALL_LIMIT_X;
      if (carVx < 0) carVx *= -0.18;
      scrapingSide = -1;
      roadSpeed = Math.max(24.0, roadSpeed - 6.5 * dt);
    }

    if (scrapingSide !== 0) {
      triggerImpactFeedback(0.68, [80, 30, 120]);
      sparkAccum += dt * 75;
      while (sparkAccum >= 1) {
        sparkAccum -= 1;
        spawnGrindSparks(
          new THREE.Vector3(scrapingSide * (WALL_LIMIT_X + 1.08), 0.38, (Math.random() - 0.5) * 1.4),
          -scrapingSide,
          1,
          false
        );
      }
    }

    // Sync player car physics body with XZ driving state
    playerBody.position.set(carX, 0.6, 0);
    playerBody.velocity.set(carVx, 0, 0);

    // Scroll endless pooled road segments
    const dz = roadSpeed * dt;
    for (const seg of roadSegments) {
      seg.position.z += dz;
      if (seg.position.z > 28) seg.position.z -= POOL_LEN;
    }

    // Spawn & advance pooled traffic / barricade obstacles
    spawnCooldown -= dt;
    if (spawnCooldown <= 0) {
      spawnTrafficWave();
      const densityFactor = Math.min(0.45, (distMeters / 1000) * 0.08);
      spawnCooldown = Math.max(0.56, 1.35 - densityFactor) + Math.random() * 0.45;
    }

    for (const o of obstaclePool) {
      if (!o.active) continue;
      const relSpeed = roadSpeed - o.ownSpeed;
      o.z += relSpeed * dt;
      o.mesh.position.set(o.x, 0, o.z);
      o.body.position.set(o.x, o.halfSize[1], o.z);
      o.body.velocity.set(0, 0, relSpeed);

      // Near-Miss Detection (lateral pass close to player without crashing!)
      if (!o.nearMissed && !o.hitCooldown && o.z > 1.2 && o.z < 5.5) {
        const latDist = Math.abs(carX - o.x);
        if (latDist >= 1.95 && latDist < 3.45) {
          o.nearMissed = true;
          combo++;
          comboTimer = 3.2;
          const pts = 150 * Math.min(8, combo);
          score += pts;
          nitro = Math.min(100, nitro + 14);
          audio.playNearMiss(combo);
          showToast(`تجاوز قريب! +${pts} (×${combo})`, 1150);
        }
      }

      if (o.z > 28) {
        o.active = false;
        o.z = -500;
        o.mesh.visible = false;
        o.body.position.set(0, o.halfSize[1], -500);
      }
    }

    physicsWorld.step(1 / 60, dt, 2);

    // Distance, combo decay & records
    distMeters += dz;
    score += Math.round(dz * (nitroActive ? 1.5 : 0.6));
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) combo = 0;
    }

    const speedKmh = roadSpeed * 3.6;
    const distKm = distMeters / 1000;
    if (speedKmh > bestSpeedKmh) {
      bestSpeedKmh = speedKmh;
      localStorage.setItem(STORE_BEST_SPEED, bestSpeedKmh.toFixed(1));
    }
    if (distKm > bestDistKm) {
      bestDistKm = distKm;
      localStorage.setItem(STORE_BEST_DIST, bestDistKm.toFixed(3));
    }
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem(STORE_BEST_SCORE, String(bestScore));
    }

    // Update Hero Car Transform, Independent Wheel Spin/Steering & Exhaust Flames
    playerCar.position.set(carX, 0, 0);
    steerAngle += (steerDir * 0.36 - steerAngle) * (1 - Math.exp(-12 * dt));
    playerCar.rotation.z = THREE.MathUtils.lerp(playerCar.rotation.z, -carVx * 0.0085, 1 - Math.exp(-10 * dt));
    playerCar.rotation.y = THREE.MathUtils.lerp(playerCar.rotation.y, -carVx * 0.011, 1 - Math.exp(-10 * dt));
    playerCar.rotation.x = THREE.MathUtils.lerp(playerCar.rotation.x, nitroActive ? 0.022 : 0, 1 - Math.exp(-8 * dt));

    carWheels.front.forEach((w) => {
      w.rotation.y = -steerAngle;
      w.rotation.x -= roadSpeed * dt * 2.8;
    });
    carWheels.rear.forEach((w) => {
      w.rotation.x -= roadSpeed * dt * 2.65;
    });

    flameMeshes.forEach((fm, idx) => {
      fm.visible = nitroActive;
      if (nitroActive) {
        const flick = 0.85 + Math.random() * 0.45;
        fm.scale.set(1, 1, idx % 2 === 0 ? flick * 1.15 : flick * 0.95);
      }
    });

    // Nitro FOV Warp + Speed Lines + Intense Shake
    const targetFov = nitroActive ? NITRO_FOV : BASE_FOV + Math.min(8, (roadSpeed - 40) * 0.16);
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-6.5 * dt));
    camera.updateProjectionMatrix();

    for (const l of speedLines) {
      l.material.opacity = nitroActive ? 0.52 : Math.max(0, (speedKmh - 245) / 220);
      if (l.material.opacity > 0.01) {
        l.position.z += roadSpeed * dt * 1.45;
        if (l.position.z > 12) l.position.z = -85 - Math.random() * 25;
      }
    }

    let shakeX = 0;
    let shakeY = 0;
    let shakeRoll = 0;
    if (camShake > 0.005) {
      shakeX = (Math.random() - 0.5) * camShake * 1.45;
      shakeY = (Math.random() - 0.5) * camShake * 0.85;
      shakeRoll = (Math.random() - 0.5) * camShake * 0.095;
      camShake *= Math.exp(-9.0 * dt);
    } else if (nitroActive) {
      shakeX = (Math.random() - 0.5) * 0.06;
      shakeY = (Math.random() - 0.5) * 0.04;
    }

    camera.position.x = THREE.MathUtils.lerp(camera.position.x, carX * 0.90, 1 - Math.exp(-8.5 * dt)) + shakeX;
    camera.position.y = 3.05 + shakeY;
    camera.position.z = nitroActive ? 8.15 : 8.75;
    camera.lookAt(carX * 0.86, 0.82, -14.0);
    camera.rotateZ(shakeRoll - carVx * 0.004);

    // Update Web Audio engine & scraping
    audio.update(roadSpeed / 58.0, nitroActive, scrapingSide !== 0, true);

    // HUD updates
    speedVal.textContent = String(Math.round(speedKmh));
    distVal.textContent = `${distKm.toFixed(2)} km`;
    scoreVal.textContent = score.toLocaleString("en-US");
    nitroFill.style.width = `${Math.round(nitro)}%`;
    bestSpeedMini.innerHTML = `أعلى: <span dir="ltr" style="unicode-bidi:isolate">${Math.round(bestSpeedKmh)} km/h</span>`;
  }

  // Update flying orange grinding sparks
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.age += dt;
    if (s.age >= s.life) {
      sparkGroup.remove(s.mesh);
      s.mesh.material.dispose();
      sparks.splice(i, 1);
      continue;
    }
    s.vel.y -= 18.0 * dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    if (s.mesh.position.y < 0.05) {
      s.mesh.position.y = 0.05;
      s.vel.y *= -0.45;
    }
    s.mesh.lookAt(s.mesh.position.clone().add(s.vel));
    s.mesh.material.opacity = 1 - s.age / s.life;
  }

  if (composer) composer.render();
  else renderer.render(scene, camera);
}

boot();
animate();
