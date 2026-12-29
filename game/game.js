import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import * as CANNON from "cannon-es";
import { GameAudio } from "./audio.js";

const LEVEL_CONFIGS = {
  1: {
    id: 1,
    label: "L1",
    name: "قاعة الرخام",
    glb: "assets/arena_level.glb",
    data: "assets/level_data.json",
    bestKey: "aura_orb_best_l1_v2",
  },
  2: {
    id: 2,
    label: "L2",
    name: "الجسر المعلّق",
    glb: "assets/level2_obstacles.glb",
    data: "assets/level2_data.json",
    bestKey: "aura_orb_best_l2_v2",
  },
};

const BALL_SPECS = {
  steel: {
    id: "steel",
    label: "فولاذ ثقيل",
    glb: "assets/ball_steel.glb",
    mass: 8.0,
    restitution: 0.2,
    gripBonus: 1.0,
    accelForce: 84.0,
    maxSpeed: 14.2,
    linearDampingAdd: -0.025,
    jumpVel: 8.8,
    sparkColor: "#ffd066",
  },
  rubber: {
    id: "rubber",
    label: "مطاط رياضي",
    glb: "assets/ball_rubber.glb",
    mass: 2.5,
    restitution: 0.78,
    gripBonus: 1.8,
    accelForce: 54.0,
    maxSpeed: 14.6,
    linearDampingAdd: 0.02,
    jumpVel: 10.2,
    sparkColor: "#ffaa5c",
  },
  glass: {
    id: "glass",
    label: "زجاج بلوري",
    glb: "assets/ball_glass.glb",
    mass: 4.0,
    restitution: 0.36,
    gripBonus: 0.85,
    accelForce: 62.0,
    maxSpeed: 18.6,
    linearDampingAdd: -0.035,
    jumpVel: 9.4,
    sparkColor: "#70ecff",
  },
};

const FLOOR_SPECS = {
  ice: {
    id: "ice",
    label: "جليد مصقول",
    friction: 0.015,
    restitution: 0.14,
    linearDamping: 0.03,
    angularDamping: 0.04,
    accelMult: 0.62,
    speedBonus: 2.2,
    repeat: 1.25,
    envMapIntensity: 1.05,
    normalScale: 0.85,
    roughness: 0.82,
    metalness: 0.12,
    tint: "#e6f7ff",
    trailColor: "#9ee8ff",
    texPrefix: "assets/textures/ice",
  },
  marble: {
    id: "marble",
    label: "رخام فاخر",
    friction: 0.25,
    restitution: 0.22,
    linearDamping: 0.14,
    angularDamping: 0.2,
    accelMult: 1.0,
    speedBonus: 0.0,
    repeat: 1.25,
    envMapIntensity: 0.45,
    normalScale: 0.8,
    roughness: 1.0,
    metalness: 0.08,
    tint: "#ffffff",
    trailColor: "#ffe09a",
    texPrefix: "assets/textures/marble",
  },
  wood: {
    id: "wood",
    label: "خشب محفور",
    friction: 0.65,
    restitution: 0.16,
    linearDamping: 0.22,
    angularDamping: 0.3,
    accelMult: 1.15,
    speedBonus: -0.4,
    repeat: 1.35,
    envMapIntensity: 0.48,
    normalScale: 1.55,
    roughness: 1.0,
    metalness: 0.0,
    tint: "#ffffff",
    trailColor: "#c89b6e",
    texPrefix: "assets/textures/wood",
  },
  turf: {
    id: "turf",
    label: "مطاط / رمل خشن",
    friction: 0.98,
    restitution: 0.1,
    linearDamping: 0.45,
    angularDamping: 0.48,
    accelMult: 0.78,
    speedBonus: -1.8,
    repeat: 1.85,
    envMapIntensity: 0.22,
    normalScale: 1.85,
    roughness: 1.0,
    metalness: 0.0,
    tint: "#f2ecd8",
    trailColor: "#bfa97c",
    texPrefix: "assets/textures/turf",
  },
};

const STORAGE_BALL_KEY = "aura_orb_ball_v1";
const STORAGE_FLOOR_KEY = "aura_orb_floor_v1";

// DOM references
const canvas = document.getElementById("game-canvas");
const gemsText = document.getElementById("gems-text");
const timerText = document.getElementById("timer-text");
const hudTimer = document.getElementById("hud-timer");
const hudLevelText = document.getElementById("hud-level-text");
const btnHudLevel = document.getElementById("btn-hud-level");
const toastEl = document.getElementById("toast");

const startOverlay = document.getElementById("start-overlay");
const settingsOverlay = document.getElementById("settings-overlay");
const endOverlay = document.getElementById("end-overlay");
const loadTrack = document.getElementById("load-track");
const loadFill = document.getElementById("load-fill");
const btnPlay = document.getElementById("btn-play");
const btnSettings = document.getElementById("btn-settings");
const btnCloseSettings = document.getElementById("btn-close-settings");
const btnApplySettings = document.getElementById("btn-apply-settings");
const btnPrimaryEnd = document.getElementById("btn-primary-end");
const btnSecondaryEnd = document.getElementById("btn-secondary-end");
const btnRestart = document.getElementById("btn-restart");
const btnMute = document.getElementById("btn-mute");
const iconSoundOn = document.getElementById("icon-sound-on");
const iconSoundOff = document.getElementById("icon-sound-off");
const lvlBtn1 = document.getElementById("select-lvl-1");
const lvlBtn2 = document.getElementById("select-lvl-2");
const ballButtons = Array.from(document.querySelectorAll("[data-ball]"));
const floorButtons = Array.from(document.querySelectorAll("[data-floor]"));

const specMass = document.getElementById("spec-mass");
const specFriction = document.getElementById("spec-friction");
const specRestitution = document.getElementById("spec-restitution");
const specDamping = document.getElementById("spec-damping");

const endKicker = document.getElementById("end-kicker");
const endTitle = document.getElementById("end-title");
const endSubtitle = document.getElementById("end-subtitle");
const endGems = document.getElementById("end-gems");
const endTime = document.getElementById("end-time");
const endBest = document.getElementById("end-best");
const endScore = document.getElementById("end-score");

const joystickZone = document.getElementById("joystick-zone");
const joystickKnob = document.getElementById("joystick-knob");
const jumpBtn = document.getElementById("jump-btn");

const audio = new GameAudio();

// Renderer
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: "high-performance",
});
const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.84;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// Scene & Studio Atmosphere
const scene = new THREE.Scene();
scene.background = new THREE.Color("#06080d");
scene.fog = new THREE.FogExp2("#06080d", 0.015);

// Custom Dark Luxury Studio PMREM Environment (eliminates milky white RoomEnvironment blowout!)
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.background = new THREE.Color("#0a0d14");
const addEnvPanel = (pos, size, color, intensity) => {
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
  mesh.position.set(...pos);
  envScene.add(mesh);
};
// Crisp showroom studio light ribbons reflected cleanly in chrome, gold & dark marble!
addEnvPanel([-16, 8, 2], [0.6, 5, 22], "#2cbcff", 2.4);    // cyan left neon strip
addEnvPanel([16, 8, -2], [0.6, 5, 22], "#ffae3d", 2.2);    // warm gold right neon strip
addEnvPanel([0, 16, 0], [10, 0.5, 16], "#fff4e4", 1.35);   // soft overhead key strip
addEnvPanel([0, 6, -18], [14, 3.5, 0.6], "#8fd4ff", 1.1);  // cool horizon back accent
addEnvPanel([0, 6, 18], [14, 3.0, 0.6], "#ffdfa8", 0.75);  // warm front fill card
scene.environment = pmrem.fromScene(envScene, 0.035).texture;
envScene.traverse((o) => {
  if (o.geometry) o.geometry.dispose();
  if (o.material) o.material.dispose();
});
pmrem.dispose();

// Camera
const camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.1, 180);
camera.position.set(0, 6.2, 19.0);

// Post-Processing (EffectComposer + Selective UnrealBloomPass + OutputPass)
let composer = null;
let bloomPass = null;
try {
  composer = new EffectComposer(renderer);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(window.innerWidth, window.innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.26, // refined subtle glow strength
    0.40, // crisp tight radius
    1.35  // high threshold: ONLY emissive gems, LEDs, mag pads & energy seams bloom!
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
} catch (err) {
  console.warn("Post-processing unavailable, falling back to direct render:", err);
  composer = null;
}

// Studio Lights + Real-Time Soft Shadows (balanced for deep obsidian marble contrast)
const hemi = new THREE.HemisphereLight("#8cc8f5", "#24190e", 0.24);
scene.add(hemi);

const dirKey = new THREE.DirectionalLight("#ffe8c8", 1.35);
dirKey.position.set(-12, 22, 14);
dirKey.castShadow = true;
dirKey.shadow.mapSize.set(2048, 2048);
dirKey.shadow.camera.near = 2;
dirKey.shadow.camera.far = 85;
dirKey.shadow.camera.left = -22;
dirKey.shadow.camera.right = 22;
dirKey.shadow.camera.top = 26;
dirKey.shadow.camera.bottom = -26;
dirKey.shadow.bias = -0.0005;
dirKey.shadow.normalBias = 0.03;
scene.add(dirKey);

const rimCyan = new THREE.DirectionalLight("#26b8ff", 0.92);
rimCyan.position.set(-16, 10, -12);
scene.add(rimCyan);

const rimGold = new THREE.DirectionalLight("#ffa22b", 0.82);
rimGold.position.set(16, 10, -10);
scene.add(rimGold);

// Soft circular radial ambient motes (placed FAR outside the arena — ZERO stray grey squares!)
function createSoftGlowTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, "rgba(255, 255, 255, 1.0)");
  g.addColorStop(0.35, "rgba(180, 230, 255, 0.55)");
  g.addColorStop(1, "rgba(120, 190, 255, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

{
  const count = 120;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 24 + Math.random() * 34; // kept well away from camera & arena!
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = -3 + Math.random() * 24;
    pos[i * 3 + 2] = Math.sin(a) * r;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    map: createSoftGlowTexture(),
    color: "#9ed8ff",
    size: 0.45,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  scene.add(new THREE.Points(geo, mat));
}

// Persistent Groups & Dynamic State
const arenaContainer = new THREE.Group();
scene.add(arenaContainer);
const dynamicFxGroup = new THREE.Group();
scene.add(dynamicFxGroup);

const gltfLoader = new GLTFLoader();
const textureLoader = new THREE.TextureLoader();
const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const cachedBalls = {}; // ballId -> THREE.Group
const cachedFloorMats = {}; // floorId -> THREE.MeshStandardMaterial
const cachedLevels = {}; // id -> { data, scene, floorMeshes }

const savedBall = localStorage.getItem(STORAGE_BALL_KEY);
const savedFloor = localStorage.getItem(STORAGE_FLOOR_KEY);
let currentBallType = BALL_SPECS[savedBall] ? savedBall : "steel";
let currentFloorType = FLOOR_SPECS[savedFloor] ? savedFloor : "marble";
let settingsOpen = false;
let contactMaterials = {}; // floor | wood | glass | metal | hammer -> CANNON.ContactMaterial
let slideSpawnAccum = 0;

let currentLevelId = 1;
let totalCampaignScore = 0;
let levelData = null;
let physicsWorld = null;
let playerBody = null;
let playerMesh = null;
let playerRadius = 0.5;
let gems = [];
let particles = [];
let pendulums = [];
let seesaws = [];
let magPads = [];
let goalBeacon = null;
let goalLight = null;
let goalRing = null;

let gameState = "loading"; // loading | menu | playing | stage_clear | won | lost
let timeLeft = 65;
let lastTickSec = 10;
let collectedCount = 0;
let grounded = false;
let lastGroundedAt = -10;
let jumpBufferAt = -10;
let toastTimeout = null;
let autoAdvanceTimer = null;
let orbitAngle = 0;
let simTime = 0;

// Smooth chase camera & shake state
let camInitialized = false;
let camBank = 0;
let shakeIntensity = 0;
const camSmoothLook = new THREE.Vector3();

// Input state
const joyInput = { x: 0, y: 0, active: false, pointerId: null };
const keys = { up: false, down: false, left: false, right: false };

function showToast(msg, duration = 2200) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toastEl.classList.remove("show"), duration);
}

function addShake(amount) {
  shakeIntensity = Math.min(0.65, shakeIntensity + amount);
}

// ---------------------------------------------------------------------------
// Particle Effects (Golden/Crystal Sparks + Gem Shards + Slide Trails + Waves)
// ---------------------------------------------------------------------------
const shardGeo = new THREE.OctahedronGeometry(0.11, 0);
const sparkGeo = new THREE.BoxGeometry(0.032, 0.032, 0.24);
const ringWaveGeo = new THREE.TorusGeometry(0.85, 0.045, 10, 32);
const slideDustGeo = new THREE.SphereGeometry(0.09, 6, 6);

function spawnBurst(pos, colorHex = "#4cc4ff", count = 16) {
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 3 === 0 ? "#ffd97d" : colorHex,
      transparent: true,
      opacity: 1,
    });
    const mesh = new THREE.Mesh(shardGeo, mat);
    mesh.position.copy(pos);
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.8 + Math.random() * 4.5;
    dynamicFxGroup.add(mesh);
    particles.push({
      kind: "shard",
      mesh,
      vel: new THREE.Vector3(Math.cos(angle) * speed, 2.8 + Math.random() * 4.5, Math.sin(angle) * speed),
      life: 0.55 + Math.random() * 0.35,
      age: 0,
    });
  }
}

function spawnGoldenSparks(pos, normalVec, intensity = 1.0, primaryColor = "#ffd066") {
  const count = Math.min(22, Math.max(6, Math.round(intensity * 10)));
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: Math.random() > 0.32 ? primaryColor : "#fff6dc",
      transparent: true,
      opacity: 1,
    });
    const mesh = new THREE.Mesh(sparkGeo, mat);
    mesh.position.copy(pos);
    const spread = new THREE.Vector3(
      (Math.random() - 0.5) * 1.6,
      0.35 + Math.random() * 1.1,
      (Math.random() - 0.5) * 1.6
    );
    if (normalVec) spread.addScaledVector(normalVec, 0.9);
    spread.normalize();
    const speed = (3.0 + Math.random() * 6.0) * Math.min(1.6, Math.max(0.6, intensity));
    const vel = spread.multiplyScalar(speed);
    mesh.lookAt(mesh.position.clone().add(vel));
    dynamicFxGroup.add(mesh);
    particles.push({
      kind: "spark",
      mesh,
      vel,
      life: 0.28 + Math.random() * 0.28,
      age: 0,
    });
  }
}

function spawnSlideTrail(pos, velVec, colorHex, isFrost = false) {
  if (particles.length > 160) return;
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: isFrost ? 0.62 : 0.44,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(slideDustGeo, mat);
  mesh.position.set(
    pos.x + (Math.random() - 0.5) * 0.28,
    pos.y - playerRadius + 0.08,
    pos.z + (Math.random() - 0.5) * 0.28
  );
  const sc = isFrost ? 0.75 + Math.random() * 0.8 : 0.55 + Math.random() * 0.65;
  mesh.scale.setScalar(sc);
  dynamicFxGroup.add(mesh);
  particles.push({
    kind: "dust",
    mesh,
    vel: new THREE.Vector3(
      -velVec.x * 0.14 + (Math.random() - 0.5) * 1.2,
      isFrost ? 0.9 + Math.random() * 1.1 : 0.5 + Math.random() * 0.9,
      -velVec.z * 0.14 + (Math.random() - 0.5) * 1.2
    ),
    life: isFrost ? 0.42 + Math.random() * 0.26 : 0.34 + Math.random() * 0.22,
    age: 0,
    startOpacity: mat.opacity,
  });
}

function spawnPadWave(pos, colorHex) {
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.95,
  });
  const mesh = new THREE.Mesh(ringWaveGeo, mat);
  mesh.position.copy(pos);
  mesh.rotation.x = Math.PI / 2;
  dynamicFxGroup.add(mesh);
  particles.push({
    kind: "wave",
    mesh,
    vel: new THREE.Vector3(0, 2.2, 0),
    life: 0.52,
    age: 0,
  });
}

// ---------------------------------------------------------------------------
// Clear Level Scene Objects Cleanly
// ---------------------------------------------------------------------------
function clearCurrentLevel() {
  clearTimeout(autoAdvanceTimer);
  while (arenaContainer.children.length > 0) {
    arenaContainer.remove(arenaContainer.children[0]);
  }
  while (dynamicFxGroup.children.length > 0) {
    dynamicFxGroup.remove(dynamicFxGroup.children[0]);
  }
  gems = [];
  particles = [];
  pendulums = [];
  seesaws = [];
  magPads = [];
  goalBeacon = null;
  goalLight = null;
  goalRing = null;
}

// Enhance GLB materials for mobile 60fps & luxury reflections; collect swappable floor decks
function prepareArenaMaterials(root) {
  const floorMeshes = [];
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const matName = obj.material?.name || "";
    const isGlass = matName.includes("Glass") || obj.name.includes("Glass");
    const isLED = matName.includes("Glow") || matName.includes("Mag") || obj.name.includes("LED") || obj.name.includes("Ring") || obj.name.includes("Core");

    if (matName.includes("Marble") && (obj.name.includes("Floor") || obj.name.includes("Deck"))) {
      floorMeshes.push(obj);
    }

    if (isGlass) {
      obj.material = new THREE.MeshPhysicalMaterial({
        color: "#9be4fa",
        metalness: 0.08,
        roughness: 0.05,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        reflectivity: 0.95,
        ior: 1.5,
        envMapIntensity: 1.8,
        transparent: true,
        opacity: 0.30,
        depthWrite: false,
      });
      obj.castShadow = false;
      obj.receiveShadow = true;
    } else if (isLED) {
      obj.castShadow = false;
      obj.receiveShadow = false;
      if (obj.material && "emissiveIntensity" in obj.material) {
        obj.material.emissiveIntensity = Math.min(obj.material.emissiveIntensity || 1.6, 1.85);
      }
    } else {
      obj.castShadow = !obj.name.includes("Floor") && !obj.name.includes("Deck");
      obj.receiveShadow = true;
      if (obj.material && "envMapIntensity" in obj.material) {
        if (matName.includes("Chrome") || matName.includes("Gold")) {
          obj.material.envMapIntensity = 0.95;
        } else if (matName.includes("Marble")) {
          obj.material.envMapIntensity = 0.45;
        } else if (matName.includes("Wood")) {
          obj.material.envMapIntensity = 0.50;
        } else {
          obj.material.envMapIntensity = 0.80;
        }
      }
    }
  });
  return floorMeshes;
}

function createGems() {
  gems.forEach((g) => dynamicFxGroup.remove(g.group));
  gems = [];

  const gemGeo = new THREE.OctahedronGeometry(0.42, 0);
  const ringGeo = new THREE.TorusGeometry(0.58, 0.028, 10, 32);

  levelData.gems.forEach((gp, idx) => {
    const isGold = idx >= levelData.gems.length - 3;
    const color = isGold ? "#ffbf47" : "#35d0ff";
    const group = new THREE.Group();
    group.position.set(gp[0], gp[1], gp[2]);

    const gemMat = new THREE.MeshPhysicalMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.65,
      metalness: 0.25,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.94,
    });
    const gemMesh = new THREE.Mesh(gemGeo, gemMat);
    gemMesh.scale.set(0.85, 1.32, 0.85);
    group.add(gemMesh);

    const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.65 });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2;
    group.add(ringMesh);

    // Light only every other gem on mobile to keep shader uniform counts fast
    if (idx % 2 === 0 || isGold) {
      group.add(new THREE.PointLight(color, 1.6, 5.5, 2));
    }

    dynamicFxGroup.add(group);
    gems.push({ group, gemMesh, ringMesh, baseY: gp[1], phase: idx * 0.7, collected: false, color });
  });
}

function createGoalPortal() {
  if (goalBeacon) dynamicFxGroup.remove(goalBeacon);
  const [gx, gy, gz] = levelData.goal.position;
  goalBeacon = new THREE.Group();
  goalBeacon.position.set(gx, gy, gz);

  const ringMat = new THREE.MeshStandardMaterial({
    color: "#dfb568",
    emissive: "#dfb568",
    emissiveIntensity: 1.4,
    metalness: 1.0,
    roughness: 0.14,
  });
  goalRing = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.08, 16, 48), ringMat);
  goalRing.position.y = 0.74;
  goalBeacon.add(goalRing);

  goalLight = new THREE.PointLight("#dfb568", 2.8, 10, 1.8);
  goalLight.position.y = 0.8;
  goalBeacon.add(goalLight);

  dynamicFxGroup.add(goalBeacon);
}

// ---------------------------------------------------------------------------
// Advanced cannon-es Physics (Per-surface friction/restitution + Kinetic Obstacles)
// ---------------------------------------------------------------------------
function updatePhysicsSpecReadout() {
  const bSpec = BALL_SPECS[currentBallType];
  const fSpec = FLOOR_SPECS[currentFloorType];
  const effFriction = Math.min(1.8, fSpec.friction * bSpec.gripBonus);
  const effRest = Math.max(fSpec.restitution, bSpec.restitution);
  const effDamp = Math.max(0.015, Math.min(0.65, fSpec.linearDamping + bSpec.linearDampingAdd));

  if (specMass) specMass.textContent = `${bSpec.mass.toFixed(1)} kg`;
  if (specFriction) specFriction.textContent = effFriction.toFixed(3);
  if (specRestitution) specRestitution.textContent = effRest.toFixed(2);
  if (specDamping) specDamping.textContent = effDamp.toFixed(2);
}

function syncSelectorButtons() {
  ballButtons.forEach((btn) => btn.classList.toggle("active", btn.dataset.ball === currentBallType));
  floorButtons.forEach((btn) => btn.classList.toggle("active", btn.dataset.floor === currentFloorType));
  updatePhysicsSpecReadout();
}

function applyPhysicsProfile() {
  const bSpec = BALL_SPECS[currentBallType];
  const fSpec = FLOOR_SPECS[currentFloorType];
  updatePhysicsSpecReadout();
  if (!playerBody || !contactMaterials.floor) return;

  playerBody.mass = bSpec.mass;
  playerBody.updateMassProperties();
  playerBody.linearDamping = Math.max(0.015, Math.min(0.65, fSpec.linearDamping + bSpec.linearDampingAdd));
  playerBody.angularDamping = Math.max(0.02, Math.min(0.65, fSpec.angularDamping));

  // Main playable floor uses selected floor friction + ball grip multiplier
  contactMaterials.floor.friction = Math.min(1.8, fSpec.friction * bSpec.gripBonus);
  contactMaterials.floor.restitution = Math.max(fSpec.restitution, bSpec.restitution);

  // Side ramps, glass bridges, chrome rails & hammers also respect ball bounce & grip
  contactMaterials.wood.friction = Math.min(1.8, 0.72 * bSpec.gripBonus);
  contactMaterials.wood.restitution = Math.max(0.16, bSpec.restitution * 0.85);
  contactMaterials.glass.friction = Math.min(0.45, 0.08 * bSpec.gripBonus);
  contactMaterials.glass.restitution = Math.max(0.32, bSpec.restitution);
  contactMaterials.metal.friction = Math.min(0.8, 0.22 * bSpec.gripBonus);
  contactMaterials.metal.restitution = Math.max(0.55, bSpec.restitution + 0.14);
  contactMaterials.hammer.friction = 0.18;
  contactMaterials.hammer.restitution = Math.max(0.75, bSpec.restitution + 0.12);
}

function initPhysicsForLevel(arenaRoot) {
  physicsWorld = new CANNON.World({
    gravity: new CANNON.Vec3(0, -19.8, 0),
  });
  physicsWorld.broadphase = new CANNON.SAPBroadphase(physicsWorld);
  physicsWorld.allowSleep = false;

  const matBall = new CANNON.Material("player");
  const mats = {
    marble: new CANNON.Material("floor"),  // primary swappable arena floor
    wood: new CANNON.Material("wood"),     // ramps & dividers
    glass: new CANNON.Material("glass"),   // glass baffles & bridge
    metal: new CANNON.Material("metal"),   // chrome perimeter rails
    hammer: new CANNON.Material("hammer"), // pendulum hammers
  };

  contactMaterials = {
    floor: new CANNON.ContactMaterial(matBall, mats.marble, { friction: 0.25, restitution: 0.22 }),
    wood: new CANNON.ContactMaterial(matBall, mats.wood, { friction: 0.72, restitution: 0.16 }),
    glass: new CANNON.ContactMaterial(matBall, mats.glass, { friction: 0.08, restitution: 0.36 }),
    metal: new CANNON.ContactMaterial(matBall, mats.metal, { friction: 0.22, restitution: 0.68 }),
    hammer: new CANNON.ContactMaterial(matBall, mats.hammer, { friction: 0.18, restitution: 0.85 }),
  };
  Object.values(contactMaterials).forEach((cm) => physicsWorld.addContactMaterial(cm));

  playerRadius = levelData.playerRadius || 0.5;
  const bSpec = BALL_SPECS[currentBallType];
  playerBody = new CANNON.Body({
    mass: bSpec.mass,
    shape: new CANNON.Sphere(playerRadius),
    material: matBall,
    position: new CANNON.Vec3(...levelData.spawn),
    linearDamping: 0.14,
    angularDamping: 0.20,
  });
  physicsWorld.addBody(playerBody);
  applyPhysicsProfile();

  // Static arena colliders
  levelData.colliders.forEach((col) => {
    const body = new CANNON.Body({
      mass: 0,
      material: mats[col.material] || mats.marble,
      shape: new CANNON.Box(new CANNON.Vec3(col.size[0] / 2, col.size[1] / 2, col.size[2] / 2)),
      position: new CANNON.Vec3(...col.position),
      quaternion: new CANNON.Quaternion(...col.quaternion),
    });
    body.userData = { materialType: col.material || "metal", name: col.name };
    physicsWorld.addBody(body);
  });

  // Level 2 Dynamic Pendulum Hammers (kinematic bodies transferring real velocity!)
  pendulums = [];
  (levelData.pendulums || []).forEach((p) => {
    const meshNode = arenaRoot.getObjectByName(p.name) || null;
    const headBody = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.KINEMATIC,
      material: mats.hammer,
      shape: new CANNON.Box(new CANNON.Vec3(p.headSize[0] / 2, p.headSize[1] / 2, p.headSize[2] / 2)),
      position: new CANNON.Vec3(p.pivot[0], p.pivot[1] - p.armLength, p.pivot[2]),
    });
    headBody.userData = { materialType: "hammer", name: p.name };
    physicsWorld.addBody(headBody);
    pendulums.push({ ...p, meshNode, headBody });
  });

  // Level 2 Dynamic Weight-Reactive Seesaw Bridges (HingeConstraint — heavier steel tilts it harder!)
  seesaws = [];
  (levelData.seesawBridges || []).forEach((sb) => {
    const meshNode = arenaRoot.getObjectByName(sb.name) || null;
    const anchor = new CANNON.Body({
      mass: 0,
      position: new CANNON.Vec3(...sb.pivot),
    });
    physicsWorld.addBody(anchor);

    const bridgeBody = new CANNON.Body({
      mass: 20.0,
      material: mats.wood,
      shape: new CANNON.Box(new CANNON.Vec3(sb.size[0] / 2, sb.size[1] / 2, sb.size[2] / 2)),
      position: new CANNON.Vec3(...sb.pivot),
      angularDamping: 0.62,
      linearDamping: 0.0,
    });
    bridgeBody.userData = { materialType: "wood", name: sb.name };
    physicsWorld.addBody(bridgeBody);

    const hinge = new CANNON.HingeConstraint(anchor, bridgeBody, {
      pivotA: new CANNON.Vec3(0, 0, 0),
      axisA: new CANNON.Vec3(1, 0, 0),
      pivotB: new CANNON.Vec3(0, 0, 0),
      axisB: new CANNON.Vec3(1, 0, 0),
      collideConnected: false,
    });
    physicsWorld.addConstraint(hinge);
    seesaws.push({ ...sb, meshNode, bridgeBody });
  });

  // Level 2 Glowing Magnetic Boost & Jump Pads!
  magPads = [];
  (levelData.magPads || []).forEach((mp) => {
    const color = mp.kind === "jump" ? "#ffbe44" : "#35d4ff";
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(mp.radius * 0.92, 0.04, 10, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 })
    );
    ring.position.set(mp.position[0], mp.position[1] + 0.04, mp.position[2]);
    ring.rotation.x = Math.PI / 2;
    dynamicFxGroup.add(ring);

    const light = new THREE.PointLight(color, 2.2, 5.5, 2);
    light.position.set(mp.position[0], mp.position[1] + 0.35, mp.position[2]);
    dynamicFxGroup.add(light);

    magPads.push({ ...mp, ring, light, cooldownUntil: 0, color });
  });

  // Collision event: ball-modulated sound + crystal/gold sparks + camera shake + hammer knockback!
  playerBody.addEventListener("collide", (e) => {
    const impactVel = Math.abs(e.contact.getImpactVelocityAlongNormal());
    const rawMat = e.body.userData?.materialType || "metal";
    const matType = rawMat === "marble" ? currentFloorType : rawMat;
    const sparkColor = BALL_SPECS[currentBallType].sparkColor;

    if (impactVel > 1.2) {
      audio.playImpact(matType, impactVel, currentBallType);
      const sparkThresh = currentBallType === "glass" ? 1.85 : 2.75;
      if (impactVel > sparkThresh) {
        const cp = new THREE.Vector3(
          playerBody.position.x + e.contact.ri.x,
          playerBody.position.y + e.contact.ri.y,
          playerBody.position.z + e.contact.ri.z
        );
        const ni = e.contact.ni;
        const nVec = new THREE.Vector3(
          e.contact.bi === playerBody ? -ni.x : ni.x,
          e.contact.bi === playerBody ? -ni.y : ni.y,
          e.contact.bi === playerBody ? -ni.z : ni.z
        );
        spawnGoldenSparks(cp, nVec, impactVel / 5.2, sparkColor);
        addShake(Math.min(0.45, (impactVel - 1.9) * (currentBallType === "steel" ? 0.055 : 0.042)));
      }
      if (impactVel > 4.0 && navigator.vibrate) {
        navigator.vibrate(Math.min(30, Math.round(impactVel * 3.2)));
      }
    }

    // Extra physical knockback impulse on pendulum hammer contact
    if (matType === "hammer") {
      const pushX = e.body.velocity.x * (1.28 - Math.min(0.45, playerBody.mass * 0.04));
      if (Math.abs(pushX) > 0.5) {
        playerBody.velocity.x += pushX * 0.75;
        playerBody.velocity.y = Math.max(playerBody.velocity.y, 2.2);
      }
      addShake(0.32);
    }

    // Grounded normal check
    const ni = e.contact.ni;
    const upY = e.contact.bi === playerBody ? -ni.y : ni.y;
    if (upY > 0.42) {
      grounded = true;
      lastGroundedAt = performance.now() / 1000;
    }
  });
}

function updateDynamicObstacles(dt) {
  simTime += dt;

  // Swinging Pendulum Hammers
  for (const p of pendulums) {
    const angle = Math.sin(simTime * p.speed + p.phase) * p.amplitudeRad;
    const omega = Math.cos(simTime * p.speed + p.phase) * p.amplitudeRad * p.speed;

    if (p.meshNode) {
      p.meshNode.rotation.set(0, 0, angle);
    }
    const hx = p.pivot[0] + p.armLength * Math.sin(angle);
    const hy = p.pivot[1] - p.armLength * Math.cos(angle);
    const hz = p.pivot[2];
    p.headBody.position.set(hx, hy, hz);
    p.headBody.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 0, 1), angle);
    p.headBody.velocity.set(
      p.armLength * omega * Math.cos(angle),
      p.armLength * omega * Math.sin(angle),
      0
    );
  }

  // Weight-Reactive Swinging Seesaw Bridges (gentle restoring torque + clamp ±maxTiltRad)
  for (const sb of seesaws) {
    const b = sb.bridgeBody;
    const euler = new THREE.Euler().setFromQuaternion(
      new THREE.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w),
      "XYZ"
    );
    // Elastic self-centering restoring torque around X hinge
    b.torque.x += -euler.x * 165.0;
    if (Math.abs(euler.x) > sb.maxTiltRad) {
      euler.x = Math.sign(euler.x) * sb.maxTiltRad;
      const q = new THREE.Quaternion().setFromEuler(euler);
      b.quaternion.set(q.x, q.y, q.z, q.w);
      b.angularVelocity.x *= -0.15;
    }
    if (sb.meshNode) {
      sb.meshNode.position.copy(b.position);
      sb.meshNode.quaternion.copy(b.quaternion);
    }
  }

  // Magnetic Boost & Jump Pads (pulse glow + launch impulse!)
  const nowSec = performance.now() / 1000;
  for (const mp of magPads) {
    const pulse = 1.0 + 0.14 * Math.sin(nowSec * 5.0);
    mp.ring.scale.set(pulse, pulse, 1);
    mp.light.intensity = 1.8 + 0.9 * Math.sin(nowSec * 5.0);

    if (gameState === "playing" && playerBody && nowSec >= mp.cooldownUntil) {
      const dx = playerBody.position.x - mp.position[0];
      const dy = Math.abs(playerBody.position.y - mp.position[1]);
      const dz = playerBody.position.z - mp.position[2];
      if (Math.hypot(dx, dz) < mp.radius + 0.2 && dy < 0.85) {
        mp.cooldownUntil = nowSec + 0.65;
        playerBody.velocity.x += mp.impulse[0] * 0.55;
        playerBody.velocity.y = Math.max(playerBody.velocity.y, mp.impulse[1]);
        playerBody.velocity.z += mp.impulse[2];
        audio.playMagPad(mp.kind);
        spawnPadWave(new THREE.Vector3(...mp.position), mp.color);
        spawnGoldenSparks(new THREE.Vector3(...mp.position), new THREE.Vector3(0, 1, 0), 1.3);
        addShake(0.18);
        if (navigator.vibrate) navigator.vibrate(20);
        showToast(mp.kind === "jump" ? "منصة قفز هوائية!" : "دفعة مغناطيسية!", 1400);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Load & Switch Balls, Floors & Levels Cleanly
// ---------------------------------------------------------------------------
function configureBallScene(ballId, root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const matName = o.material?.name || "";
    const objName = o.name || "";

    if (ballId === "glass") {
      if (objName.includes("Crystal_Shell") || matName.includes("Orb_Glass")) {
        // Mobile-fast crisp clearcoat glass (avoids heavy multi-pass transmission stalls!)
        o.material = new THREE.MeshPhysicalMaterial({
          color: "#c8f2ff",
          metalness: 0.05,
          roughness: 0.03,
          clearcoat: 1.0,
          clearcoatRoughness: 0.02,
          reflectivity: 1.0,
          ior: 1.52,
          envMapIntensity: 1.9,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
        });
        o.castShadow = true;
        o.receiveShadow = false;
      } else if (objName.includes("Core") || matName.includes("Core_Glow")) {
        if (o.material && "emissiveIntensity" in o.material) {
          o.material.emissiveIntensity = 2.4;
        }
        o.castShadow = false;
        o.receiveShadow = false;
      } else {
        o.castShadow = false;
        o.receiveShadow = true;
        if (o.material && "envMapIntensity" in o.material) {
          o.material.envMapIntensity = 1.35;
        }
      }
    } else if (ballId === "steel") {
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.material && "envMapIntensity" in o.material) {
        o.material.envMapIntensity = 1.25;
      }
    } else {
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.material && "envMapIntensity" in o.material) {
        o.material.envMapIntensity = matName.includes("Seam") ? 0.95 : 0.65;
      }
      if (matName.includes("Seam") && o.material && "emissiveIntensity" in o.material) {
        o.material.emissiveIntensity = Math.min(o.material.emissiveIntensity || 0.4, 1.35);
      }
    }
  });
}

async function ensureBallLoaded(ballId) {
  if (cachedBalls[ballId]) return cachedBalls[ballId];
  const spec = BALL_SPECS[ballId];
  const gltf = await gltfLoader.loadAsync(spec.glb);
  configureBallScene(ballId, gltf.scene);
  cachedBalls[ballId] = gltf.scene;
  return gltf.scene;
}

function loadSeamlessTex(url, isColor, repeatVal) {
  return new Promise((resolve, reject) => {
    textureLoader.load(
      url,
      (tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatVal, repeatVal);
        tex.anisotropy = maxAniso;
        tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      reject
    );
  });
}

async function ensureFloorMaterial(floorId) {
  if (cachedFloorMats[floorId]) return cachedFloorMats[floorId];
  const fSpec = FLOOR_SPECS[floorId];
  const [map, normalMap, roughnessMap] = await Promise.all([
    loadSeamlessTex(`${fSpec.texPrefix}_albedo.webp`, true, fSpec.repeat),
    loadSeamlessTex(`${fSpec.texPrefix}_normal.webp`, false, fSpec.repeat),
    loadSeamlessTex(`${fSpec.texPrefix}_rough.webp`, false, fSpec.repeat),
  ]);
  const mat = new THREE.MeshStandardMaterial({
    name: `Floor_${floorId}`,
    color: new THREE.Color(fSpec.tint),
    map,
    normalMap,
    normalScale: new THREE.Vector2(fSpec.normalScale, fSpec.normalScale),
    roughnessMap,
    roughness: fSpec.roughness,
    metalness: fSpec.metalness,
    envMapIntensity: fSpec.envMapIntensity,
  });
  cachedFloorMats[floorId] = mat;
  return mat;
}

function applyFloorVisual(floorId) {
  const mat = cachedFloorMats[floorId];
  const entry = cachedLevels[currentLevelId];
  if (!mat || !entry) return;
  for (const m of entry.floorMeshes) {
    m.material = mat;
    m.material.needsUpdate = true;
  }
}

function applyBallVisual(ballId) {
  const template = cachedBalls[ballId];
  if (!template) return;
  const prevPos = playerMesh ? playerMesh.position.clone() : new THREE.Vector3(...(levelData?.spawn || [0, 1, 0]));
  const prevQuat = playerMesh ? playerMesh.quaternion.clone() : new THREE.Quaternion();
  if (playerMesh) scene.remove(playerMesh);
  playerMesh = template.clone(true);
  playerMesh.position.copy(prevPos);
  playerMesh.quaternion.copy(prevQuat);
  scene.add(playerMesh);
}

async function selectBall(ballId, announce = true) {
  if (!BALL_SPECS[ballId]) return;
  currentBallType = ballId;
  localStorage.setItem(STORAGE_BALL_KEY, ballId);
  syncSelectorButtons();
  await ensureBallLoaded(ballId);
  applyBallVisual(ballId);
  applyPhysicsProfile();
  if (announce) showToast(`الكرة: ${BALL_SPECS[ballId].label}`, 1600);
}

async function selectFloor(floorId, announce = true) {
  if (!FLOOR_SPECS[floorId]) return;
  currentFloorType = floorId;
  localStorage.setItem(STORAGE_FLOOR_KEY, floorId);
  syncSelectorButtons();
  await ensureFloorMaterial(floorId);
  applyFloorVisual(floorId);
  applyPhysicsProfile();
  if (announce) showToast(`الأرضية: ${FLOOR_SPECS[floorId].label}`, 1600);
}

async function ensureAssetsLoaded(levelId) {
  await Promise.all([
    ensureBallLoaded(currentBallType),
    ensureFloorMaterial(currentFloorType),
  ]);

  if (!cachedLevels[levelId]) {
    const cfg = LEVEL_CONFIGS[levelId];
    const resp = await fetch(cfg.data);
    if (!resp.ok) throw new Error(`HTTP ${resp.status} loading ${cfg.data}`);
    const data = await resp.json();
    const gltf = await gltfLoader.loadAsync(cfg.glb);
    const floorMeshes = prepareArenaMaterials(gltf.scene);
    cachedLevels[levelId] = { data, scene: gltf.scene, floorMeshes };
  }
}

function mountLevel(levelId, keepCampaignScore = false) {
  currentLevelId = levelId;
  if (!keepCampaignScore) totalCampaignScore = 0;
  hudLevelText.textContent = LEVEL_CONFIGS[levelId].label;
  lvlBtn1?.classList.toggle("active", levelId === 1);
  lvlBtn2?.classList.toggle("active", levelId === 2);

  clearCurrentLevel();
  const entry = cachedLevels[levelId];
  levelData = entry.data;
  arenaContainer.add(entry.scene);

  applyFloorVisual(currentFloorType);
  applyBallVisual(currentBallType);

  initPhysicsForLevel(entry.scene);
  createGems();
  createGoalPortal();
  updatePortalVisuals();
  resetPlayer(false);
  camInitialized = false;
  simTime = 0;
  syncSelectorButtons();
}

function resetPlayer(keepTimer = false) {
  if (!playerBody || !levelData) return;
  playerBody.position.set(...levelData.spawn);
  playerBody.velocity.set(0, 0, 0);
  playerBody.angularVelocity.set(0, 0, 0);
  playerBody.quaternion.set(0, 0, 0, 1);
  if (!keepTimer) {
    collectedCount = 0;
    timeLeft = levelData.timeLimitSeconds || 65;
    lastTickSec = 10;
    createGems();
    updatePortalVisuals();
    updateHUD();
  }
}

function updatePortalVisuals() {
  if (!goalRing || !goalLight || !levelData) return;
  const unlocked = collectedCount >= levelData.gems.length;
  const col = unlocked ? "#38ffb4" : "#dfb568";
  goalRing.material.color.set(col);
  goalRing.material.emissive.set(col);
  goalRing.material.emissiveIntensity = unlocked ? 2.6 : 1.0;
  goalLight.color.set(col);
  goalLight.intensity = unlocked ? 5.8 : 2.6;
}

function updateHUD() {
  const total = levelData ? levelData.gems.length : 12;
  gemsText.textContent = `${collectedCount} / ${total}`;
  timerText.textContent = `${Math.max(0, timeLeft).toFixed(1)}s`;
  hudTimer.classList.toggle("timer-low", timeLeft <= 10 && gameState === "playing");
}

async function startLevel(levelId, keepCampaignScore = false) {
  audio.unlock();
  clearTimeout(autoAdvanceTimer);
  try {
    await ensureAssetsLoaded(levelId);
    mountLevel(levelId, keepCampaignScore);
    gameState = "playing";
    startOverlay.classList.add("hidden");
    endOverlay.classList.add("hidden");
    showToast(
      levelId === 1
        ? "المرحلة 1: اجمع الجواهر الـ 12 واعبر البوابة!"
        : "المرحلة 2: احذر المطارق واستخدم منصات القفز!",
      2800
    );
  } catch (err) {
    console.error("Failed to start level:", err);
    showToast("تعذّر تحميل المرحلة — تأكد من الاتصال", 3500);
  }
}

function finishGame(won) {
  audio.updateRoll(0, false);
  const cfg = LEVEL_CONFIGS[currentLevelId];
  const total = levelData.gems.length;
  const elapsed = Math.max(0, (levelData.timeLimitSeconds || 65) - timeLeft);
  const stageScore = won ? Math.round(collectedCount * 100 + timeLeft * 40) : collectedCount * 100;
  if (won) totalCampaignScore += stageScore;

  let best = parseFloat(localStorage.getItem(cfg.bestKey) || "0");
  if (won && (!best || elapsed < best)) {
    best = elapsed;
    localStorage.setItem(cfg.bestKey, best.toFixed(2));
  }

  endGems.textContent = `${collectedCount} / ${total}`;
  endTime.textContent = `${elapsed.toFixed(1)}s`;
  endBest.textContent = best ? `${best.toFixed(1)}s` : "—";
  endScore.textContent = (won ? totalCampaignScore : stageScore).toLocaleString("en-US");

  if (won && currentLevelId === 1) {
    gameState = "stage_clear";
    audio.playLevelClear();
    if (navigator.vibrate) navigator.vibrate([25, 40, 60]);
    endKicker.textContent = "LEVEL 1 CLEAR";
    endTitle.textContent = "إنجاز رائع! جاهز للمرحلة 2؟";
    endSubtitle.textContent = "سيبدأ الجسر المعلّق (مطارق متأرجحة + منصات قفز مغناطيسية) تلقائيًا...";
    btnPrimaryEnd.textContent = "ابدأ المرحلة 2 الآن";
    btnSecondaryEnd.textContent = "إعادة المرحلة 1";
    endOverlay.classList.remove("hidden");

    // Preload Level 2 & auto-advance smoothly after 3.5s
    ensureAssetsLoaded(2).catch(() => {});
    autoAdvanceTimer = setTimeout(() => {
      if (gameState === "stage_clear") startLevel(2, true);
    }, 3500);
  } else if (won && currentLevelId === 2) {
    gameState = "won";
    audio.playWin();
    if (navigator.vibrate) navigator.vibrate([30, 40, 30, 60]);
    endKicker.textContent = "CHAMPION";
    endTitle.textContent = "أتممت جميع المراحل!";
    endSubtitle.textContent = `أنهيت تحدي AURA ORB بمجموع ${totalCampaignScore.toLocaleString("en-US")} نقطة.`;
    btnPrimaryEnd.textContent = "إعادة من المرحلة 1";
    btnSecondaryEnd.textContent = "إعادة المرحلة 2";
    endOverlay.classList.remove("hidden");
  } else {
    gameState = "lost";
    audio.playLose();
    endKicker.textContent = "TIME UP";
    endTitle.textContent = "انتهى الوقت";
    endSubtitle.textContent = "حاول مجددًا وحقق زمنًا أسرع!";
    btnPrimaryEnd.textContent = `إعادة المرحلة ${currentLevelId}`;
    btnSecondaryEnd.textContent = currentLevelId === 1 ? "جرّب المرحلة 2" : "المرحلة 1";
    endOverlay.classList.remove("hidden");
  }
}

function tryJump() {
  audio.unlock();
  if (gameState !== "playing") return;
  jumpBufferAt = performance.now() / 1000;
}

// Multi-Touch Virtual Joystick (iOS Safari + Android Chrome)
const maxJoyRadius = 42;
function setKnobVisual(dx, dy) {
  joystickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
}

function updateJoystickFromPointer(e) {
  const rect = joystickZone.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let dx = e.clientX - cx;
  let dy = e.clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > maxJoyRadius) {
    dx = (dx / dist) * maxJoyRadius;
    dy = (dy / dist) * maxJoyRadius;
  }
  setKnobVisual(dx, dy);
  if (dist / maxJoyRadius < 0.08) {
    joyInput.x = 0;
    joyInput.y = 0;
  } else {
    joyInput.x = dx / maxJoyRadius;
    joyInput.y = dy / maxJoyRadius;
  }
}

joystickZone.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  audio.unlock();
  joyInput.active = true;
  joyInput.pointerId = e.pointerId;
  joystickZone.setPointerCapture(e.pointerId);
  updateJoystickFromPointer(e);
});
joystickZone.addEventListener("pointermove", (e) => {
  if (!joyInput.active || e.pointerId !== joyInput.pointerId) return;
  e.preventDefault();
  updateJoystickFromPointer(e);
});
const endJoystick = (e) => {
  if (e.pointerId !== joyInput.pointerId) return;
  joyInput.active = false;
  joyInput.pointerId = null;
  joyInput.x = 0;
  joyInput.y = 0;
  setKnobVisual(0, 0);
};
joystickZone.addEventListener("pointerup", endJoystick);
joystickZone.addEventListener("pointercancel", endJoystick);

jumpBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  jumpBtn.classList.add("pressed");
  tryJump();
});
const releaseJump = () => jumpBtn.classList.remove("pressed");
jumpBtn.addEventListener("pointerup", releaseJump);
jumpBtn.addEventListener("pointercancel", releaseJump);
jumpBtn.addEventListener("pointerleave", releaseJump);

// Desktop Keyboard
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === "w" || k === "arrowup") keys.up = true;
  if (k === "s" || k === "arrowdown") keys.down = true;
  if (k === "a" || k === "arrowleft") keys.left = true;
  if (k === "d" || k === "arrowright") keys.right = true;
  if (k === " ") {
    e.preventDefault();
    if (gameState === "menu") startLevel(currentLevelId, false);
    else if (gameState === "stage_clear") startLevel(2, true);
    else tryJump();
  }
  if (k === "escape" && settingsOpen) {
    setSettingsOpen(false);
    return;
  }
  if (k === "r" && gameState === "playing" && !settingsOpen) {
    resetPlayer(false);
    showToast("تمت إعادة المحاولة");
  }
});
window.addEventListener("keyup", (e) => {
  const k = e.key.toLowerCase();
  if (k === "w" || k === "arrowup") keys.up = false;
  if (k === "s" || k === "arrowdown") keys.down = false;
  if (k === "a" || k === "arrowleft") keys.left = false;
  if (k === "d" || k === "arrowright") keys.right = false;
});

function setSettingsOpen(open) {
  settingsOpen = Boolean(open);
  settingsOverlay?.classList.toggle("hidden", !settingsOpen);
  if (settingsOpen) {
    audio.updateRoll(0, false, currentBallType, currentFloorType);
    syncSelectorButtons();
  }
}

btnSettings?.addEventListener("click", () => {
  audio.unlock();
  setSettingsOpen(!settingsOpen);
});
btnCloseSettings?.addEventListener("click", () => setSettingsOpen(false));
btnApplySettings?.addEventListener("click", () => setSettingsOpen(false));
settingsOverlay?.addEventListener("click", (e) => {
  if (e.target === settingsOverlay) setSettingsOpen(false);
});

ballButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    audio.unlock();
    selectBall(btn.dataset.ball, gameState === "playing" || settingsOpen);
  });
});

floorButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    audio.unlock();
    selectFloor(btn.dataset.floor, gameState === "playing" || settingsOpen);
  });
});

// UI Buttons & Level Selection
lvlBtn1.addEventListener("click", async () => {
  lvlBtn1.classList.add("active");
  lvlBtn2.classList.remove("active");
  currentLevelId = 1;
  await ensureAssetsLoaded(1);
  mountLevel(1, false);
});
lvlBtn2.addEventListener("click", async () => {
  lvlBtn2.classList.add("active");
  lvlBtn1.classList.remove("active");
  currentLevelId = 2;
  btnPlay.disabled = true;
  btnPlay.textContent = "جاري تجهيز المرحلة 2...";
  await ensureAssetsLoaded(2);
  mountLevel(2, false);
  btnPlay.disabled = false;
  btnPlay.textContent = "إلعب الآن";
});

btnHudLevel.addEventListener("click", () => {
  setSettingsOpen(false);
  const next = currentLevelId === 1 ? 2 : 1;
  startLevel(next, false);
});

btnPlay.addEventListener("click", () => startLevel(currentLevelId, false));

btnPrimaryEnd.addEventListener("click", () => {
  if (gameState === "stage_clear") startLevel(2, true);
  else if (gameState === "won") startLevel(1, false);
  else startLevel(currentLevelId, false);
});

btnSecondaryEnd.addEventListener("click", () => {
  if (gameState === "stage_clear") startLevel(1, false);
  else if (gameState === "won") startLevel(2, false);
  else startLevel(currentLevelId === 1 ? 2 : 1, false);
});

btnRestart.addEventListener("click", () => {
  audio.unlock();
  setSettingsOpen(false);
  startLevel(currentLevelId, false);
});

btnMute.addEventListener("click", () => {
  audio.unlock();
  const nextMuted = !audio.muted;
  audio.setMuted(nextMuted);
  iconSoundOn.style.display = nextMuted ? "none" : "block";
  iconSoundOff.style.display = nextMuted ? "block" : "none";
});

// Resize Handler
window.addEventListener("resize", () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  if (composer) composer.setSize(w, h);
  if (bloomPass) bloomPass.resolution.set(w, h);
});

// Initial Boot: preload active ball/floor + Level 1, then silently warm up remaining packs!
async function boot() {
  try {
    syncSelectorButtons();
    loadFill.style.width = "25%";
    await ensureAssetsLoaded(1);
    loadFill.style.width = "70%";
    mountLevel(1, false);
    // Warm up Level 2 + remaining balls & floors silently in the background
    ensureAssetsLoaded(2).catch(() => {});
    Object.keys(BALL_SPECS).forEach((b) => ensureBallLoaded(b).catch(() => {}));
    Object.keys(FLOOR_SPECS).forEach((f) => ensureFloorMaterial(f).catch(() => {}));
    loadFill.style.width = "100%";
    loadTrack.style.display = "none";
    btnPlay.disabled = false;
    btnPlay.textContent = "إلعب الآن";
    gameState = "menu";

    window.__AURA_ORB__ = {
      getState: () => ({
        gameState,
        settingsOpen,
        level: currentLevelId,
        ballType: currentBallType,
        floorType: currentFloorType,
        mass: playerBody ? playerBody.mass : null,
        friction: contactMaterials.floor ? contactMaterials.floor.friction : null,
        restitution: contactMaterials.floor ? contactMaterials.floor.restitution : null,
        linearDamping: playerBody ? playerBody.linearDamping : null,
        collectedCount,
        totalGems: levelData ? levelData.gems.length : 0,
        timeLeft,
        totalCampaignScore,
        pos: playerBody ? [playerBody.position.x, playerBody.position.y, playerBody.position.z] : null,
      }),
      switchLevel: (id) => startLevel(id, false),
      switchBall: (id) => selectBall(id, false),
      switchFloor: (id) => selectFloor(id, false),
      setSettingsOpen,
    };
  } catch (err) {
    console.error("Boot failed:", err);
    btnPlay.textContent = "تعذّر التحميل — افتح عبر HTTP";
    showToast("تأكد من تشغيل اللعبة عبر خادم HTTP أو GitHub Pages", 5000);
  }
}

// Register PWA Service Worker (Network-First cache busting!)
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("game/sw.js", { updateViaCache: "none" })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  });
}

// Main Render & Physics Loop
const clock = new THREE.Clock();
let accumulator = 0;
const FIXED_DT = 1 / 60;
const tmpForward = new THREE.Vector3();
const tmpRight = new THREE.Vector3();
const tmpMoveDir = new THREE.Vector3();
const tmpVelDir = new THREE.Vector3();
const camTarget = new THREE.Vector3();
const camDesired = new THREE.Vector3();
const camLookDesired = new THREE.Vector3();
const shakeOffset = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const nowSec = performance.now() / 1000;

  if (gameState === "menu" && levelData) {
    orbitAngle += dt * 0.30;
    const rad = currentLevelId === 2 ? 22.5 : 16.5;
    camera.position.set(
      Math.sin(orbitAngle) * rad,
      8.0 + Math.sin(orbitAngle * 1.4) * 1.0,
      Math.cos(orbitAngle) * rad * 0.9
    );
    camera.lookAt(0, 1.0, -1.0);
    updateDynamicObstacles(dt);
  }

  if (gameState === "playing" && !settingsOpen && physicsWorld && playerBody) {
    const bSpec = BALL_SPECS[currentBallType];
    const fSpec = FLOOR_SPECS[currentFloorType];

    let inX = joyInput.x;
    let inY = joyInput.y;
    if (keys.left) inX -= 1;
    if (keys.right) inX += 1;
    if (keys.up) inY -= 1;
    if (keys.down) inY += 1;
    const mag = Math.hypot(inX, inY);
    if (mag > 1) {
      inX /= mag;
      inY /= mag;
    }

    camera.getWorldDirection(tmpForward);
    tmpForward.y = 0;
    if (tmpForward.lengthSq() < 1e-4) tmpForward.set(0, 0, -1);
    tmpForward.normalize();
    tmpRight.crossVectors(tmpForward, THREE.Object3D.DEFAULT_UP).normalize();

    // Force scaled by ball inertia/mass AND floor traction (ice drifts wide, wood bites hard, turf drags!)
    const accel = bSpec.accelForce * fSpec.accelMult;
    tmpMoveDir.set(tmpRight.x * inX + tmpForward.x * -inY, 0, tmpRight.z * inX + tmpForward.z * -inY);
    const fx = tmpMoveDir.x * accel;
    const fz = tmpMoveDir.z * accel;
    playerBody.applyForce(new CANNON.Vec3(fx, 0, fz), playerBody.position);

    const canJump = grounded || nowSec - lastGroundedAt <= 0.16;
    const wantsJump = nowSec - jumpBufferAt <= 0.15;
    if (canJump && wantsJump) {
      playerBody.velocity.y = Math.max(playerBody.velocity.y, 0) + bSpec.jumpVel;
      grounded = false;
      lastGroundedAt = -10;
      jumpBufferAt = -10;
      audio.playJump(currentBallType);
      spawnGoldenSparks(
        new THREE.Vector3(playerBody.position.x, playerBody.position.y - 0.45, playerBody.position.z),
        new THREE.Vector3(0, 1, 0),
        0.7,
        bSpec.sparkColor
      );
      if (navigator.vibrate) navigator.vibrate(14);
    }

    grounded = false;
    accumulator += dt;
    while (accumulator >= FIXED_DT) {
      updateDynamicObstacles(FIXED_DT);
      physicsWorld.step(FIXED_DT);
      accumulator -= FIXED_DT;
    }

    const hSpeed = Math.hypot(playerBody.velocity.x, playerBody.velocity.z);
    const maxSpeed = Math.max(9.5, bSpec.maxSpeed + fSpec.speedBonus);
    if (hSpeed > maxSpeed) {
      const s = maxSpeed / hSpeed;
      playerBody.velocity.x *= s;
      playerBody.velocity.z *= s;
    }
    const isGroundedNow = nowSec - lastGroundedAt < 0.11;
    audio.updateRoll(hSpeed, isGroundedNow, currentBallType, currentFloorType);

    playerMesh.position.copy(playerBody.position);
    playerMesh.quaternion.copy(playerBody.quaternion);

    // Slide / Drift Visual Trail Feedback (frost mist on Ice, glide sparks on Marble, sand dust on Turf!)
    if (isGroundedNow && hSpeed > 2.2) {
      let drifting = false;
      if (mag > 0.15 && hSpeed > 3.5) {
        tmpVelDir.set(playerBody.velocity.x / hSpeed, 0, playerBody.velocity.z / hSpeed);
        const dirLen = tmpMoveDir.length();
        if (dirLen > 0.05 && tmpVelDir.dot(tmpMoveDir.divideScalar(dirLen)) < 0.72) {
          drifting = true;
        }
      }
      let spawnRate = 0;
      if (currentFloorType === "ice" && hSpeed > 2.8) spawnRate = drifting ? 58 : 26;
      else if (currentFloorType === "marble" && (hSpeed > 5.0 || drifting)) spawnRate = drifting ? 38 : 14;
      else if (currentFloorType === "turf" && hSpeed > 2.2) spawnRate = drifting ? 34 : 16;
      else if (currentFloorType === "wood" && drifting && hSpeed > 4.2) spawnRate = 22;

      if (spawnRate > 0) {
        slideSpawnAccum += dt * spawnRate;
        while (slideSpawnAccum >= 1) {
          slideSpawnAccum -= 1;
          spawnSlideTrail(
            playerMesh.position,
            playerBody.velocity,
            fSpec.trailColor,
            currentFloorType === "ice"
          );
          if (drifting && (currentFloorType === "ice" || currentFloorType === "marble") && Math.random() < 0.35) {
            spawnGoldenSparks(
              new THREE.Vector3(playerMesh.position.x, playerMesh.position.y - playerRadius + 0.06, playerMesh.position.z),
              new THREE.Vector3(-playerBody.velocity.x * 0.1, 0.7, -playerBody.velocity.z * 0.1),
              0.42,
              currentFloorType === "ice" ? "#9ef0ff" : bSpec.sparkColor
            );
          }
        }
      }
    }

    if (playerBody.position.y < (levelData.fallResetY ?? -6.5)) {
      resetPlayer(true);
      showToast("عدت إلى نقطة البداية!");
      addShake(0.2);
    }

    // Gems pickup
    for (const g of gems) {
      if (g.collected) continue;
      if (playerMesh.position.distanceTo(g.group.position) < 1.22) {
        g.collected = true;
        g.group.visible = false;
        collectedCount++;
        audio.playGem(collectedCount - 1);
        spawnBurst(g.group.position, g.color, 20);
        spawnGoldenSparks(g.group.position, new THREE.Vector3(0, 1, 0), 1.0, bSpec.sparkColor);
        addShake(0.08);
        if (navigator.vibrate) navigator.vibrate(18);
        updatePortalVisuals();
        updateHUD();
        if (collectedCount === levelData.gems.length) {
          showToast("اكتملت الجواهر! اعبر البوابة الخضراء!", 3000);
        }
      }
    }

    // Goal Portal check
    const goalPos = new THREE.Vector3(...levelData.goal.position);
    const distGoal = Math.hypot(playerMesh.position.x - goalPos.x, playerMesh.position.z - goalPos.z);
    const dyGoal = Math.abs(playerMesh.position.y - goalPos.y);
    if (distGoal < levelData.goal.radius && dyGoal < 2.2) {
      if (collectedCount >= levelData.gems.length) {
        finishGame(true);
      } else if (nowSec % 3 < dt) {
        showToast(`اجمع ${levelData.gems.length - collectedCount} جوهرة لفتح البوابة!`);
      }
    }

    // Countdown timer
    timeLeft = Math.max(0, timeLeft - dt);
    if (timeLeft <= 10 && Math.ceil(timeLeft) < lastTickSec && timeLeft > 0) {
      lastTickSec = Math.ceil(timeLeft);
      audio.playTick();
    }
    updateHUD();
    if (timeLeft <= 0) {
      finishGame(false);
    }

    // Smooth Cinematic Third-Person Chase Camera (closer detail + velocity look-ahead + turn bank + impact shake!)
    camTarget.copy(playerMesh.position);
    const velX = playerBody.velocity.x;
    const velZ = playerBody.velocity.z;
    const dynamicDist = 6.2 + Math.min(2.0, hSpeed * 0.14);
    const dynamicHeight = 3.45 + Math.min(1.0, hSpeed * 0.06);

    camDesired.set(
      camTarget.x * 0.82 - velX * 0.12,
      camTarget.y + dynamicHeight,
      camTarget.z + dynamicDist
    );
    camera.position.lerp(camDesired, 1 - Math.exp(-7.0 * dt));

    camLookDesired.set(
      camTarget.x + velX * 0.22,
      camTarget.y + 0.55,
      camTarget.z - 2.2 + velZ * 0.15
    );
    if (!camInitialized) {
      camSmoothLook.copy(camLookDesired);
      camInitialized = true;
    } else {
      camSmoothLook.lerp(camLookDesired, 1 - Math.exp(-8.5 * dt));
    }

    // Apply decaying impact camera shake
    if (shakeIntensity > 0.002) {
      shakeOffset.set(
        (Math.random() - 0.5) * shakeIntensity,
        (Math.random() - 0.5) * shakeIntensity,
        (Math.random() - 0.5) * shakeIntensity * 0.5
      );
      shakeIntensity *= Math.exp(-10.5 * dt);
    } else {
      shakeOffset.set(0, 0, 0);
      shakeIntensity = 0;
    }

    camera.lookAt(camSmoothLook.clone().add(shakeOffset));
    // Subtle dynamic lateral roll bank on turns!
    const targetBank = THREE.MathUtils.clamp(-velX * 0.007 - inX * 0.032, -0.065, 0.065);
    camBank = THREE.MathUtils.lerp(camBank, targetBank, 1 - Math.exp(-6.5 * dt));
    camera.rotateZ(camBank);
  }

  // Animate gems & goal portal continuously
  for (const g of gems) {
    if (g.collected) continue;
    g.gemMesh.rotation.y += dt * 1.9;
    g.ringMesh.rotation.z += dt * 1.3;
    g.group.position.y = g.baseY + Math.sin(nowSec * 2.6 + g.phase) * 0.16;
  }
  if (goalRing) {
    const unlocked = levelData && collectedCount >= levelData.gems.length;
    goalRing.rotation.z += dt * (unlocked ? 2.8 : 0.75);
  }

  // Animate shards, sparks, slide dust & pad pulse waves
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) {
      dynamicFxGroup.remove(p.mesh);
      p.mesh.material.dispose();
      particles.splice(i, 1);
      continue;
    }
    const progress = p.age / p.life;
    if (p.kind === "wave") {
      p.mesh.position.addScaledVector(p.vel, dt);
      const sc = 1 + progress * 1.9;
      p.mesh.scale.set(sc, sc, 1);
      p.mesh.material.opacity = (1 - progress) * 0.9;
    } else if (p.kind === "dust") {
      p.vel.y -= 1.2 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.multiplyScalar(1 + dt * 1.8);
      p.mesh.material.opacity = (1 - progress) * (p.startOpacity || 0.45);
    } else {
      p.vel.y -= (p.kind === "spark" ? 15.0 : 11.5) * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.kind === "spark") {
        p.mesh.lookAt(p.mesh.position.clone().add(p.vel));
      } else {
        p.mesh.rotation.x += dt * 6;
        p.mesh.rotation.y += dt * 5;
      }
      p.mesh.material.opacity = 1 - progress;
    }
  }

  if (composer) composer.render();
  else renderer.render(scene, camera);
}

boot();
animate();
