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

// DOM references
const canvas = document.getElementById("game-canvas");
const gemsText = document.getElementById("gems-text");
const timerText = document.getElementById("timer-text");
const hudTimer = document.getElementById("hud-timer");
const hudLevelText = document.getElementById("hud-level-text");
const btnHudLevel = document.getElementById("btn-hud-level");
const toastEl = document.getElementById("toast");

const startOverlay = document.getElementById("start-overlay");
const endOverlay = document.getElementById("end-overlay");
const loadTrack = document.getElementById("load-track");
const loadFill = document.getElementById("load-fill");
const btnPlay = document.getElementById("btn-play");
const btnPrimaryEnd = document.getElementById("btn-primary-end");
const btnSecondaryEnd = document.getElementById("btn-secondary-end");
const btnRestart = document.getElementById("btn-restart");
const btnMute = document.getElementById("btn-mute");
const iconSoundOn = document.getElementById("icon-sound-on");
const iconSoundOff = document.getElementById("icon-sound-off");
const lvlBtn1 = document.getElementById("select-lvl-1");
const lvlBtn2 = document.getElementById("select-lvl-2");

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
let cachedSphereScene = null;
const cachedLevels = {}; // id -> { data, scene }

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
// Particle Effects (Golden Impact Sparks + Gem Shards + Mag Pad Plumes)
// ---------------------------------------------------------------------------
const shardGeo = new THREE.OctahedronGeometry(0.11, 0);
const sparkGeo = new THREE.BoxGeometry(0.032, 0.032, 0.24);
const ringWaveGeo = new THREE.TorusGeometry(0.85, 0.045, 10, 32);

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

function spawnGoldenSparks(pos, normalVec, intensity = 1.0) {
  const count = Math.min(22, Math.max(6, Math.round(intensity * 10)));
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: Math.random() > 0.3 ? "#ffd066" : "#fff2c2",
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

// Enhance GLB materials for mobile 60fps & luxury reflections
function prepareArenaMaterials(root) {
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const matName = obj.material?.name || "";
    const isGlass = matName.includes("Glass") || obj.name.includes("Glass");
    const isLED = matName.includes("Glow") || matName.includes("Mag") || obj.name.includes("LED") || obj.name.includes("Ring") || obj.name.includes("Core");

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
function initPhysicsForLevel(arenaRoot) {
  physicsWorld = new CANNON.World({
    gravity: new CANNON.Vec3(0, -19.8, 0),
  });
  physicsWorld.broadphase = new CANNON.SAPBroadphase(physicsWorld);
  physicsWorld.allowSleep = false;

  const matBall = new CANNON.Material("player");
  const mats = {
    marble: new CANNON.Material("marble"), // smooth low-friction luxury glide
    wood: new CANNON.Material("wood"),     // high traction grip on ramps/bridges
    glass: new CANNON.Material("glass"),   // ultra-slick drift surface
    metal: new CANNON.Material("metal"),   // crisp elastic rebound
    hammer: new CANNON.Material("hammer"), // lively knockback
  };

  physicsWorld.addContactMaterial(new CANNON.ContactMaterial(matBall, mats.marble, { friction: 0.15, restitution: 0.22 }));
  physicsWorld.addContactMaterial(new CANNON.ContactMaterial(matBall, mats.wood,   { friction: 0.88, restitution: 0.16 }));
  physicsWorld.addContactMaterial(new CANNON.ContactMaterial(matBall, mats.glass,  { friction: 0.08, restitution: 0.36 }));
  physicsWorld.addContactMaterial(new CANNON.ContactMaterial(matBall, mats.metal,  { friction: 0.20, restitution: 0.72 }));
  physicsWorld.addContactMaterial(new CANNON.ContactMaterial(matBall, mats.hammer, { friction: 0.18, restitution: 0.85 }));

  playerRadius = levelData.playerRadius || 0.5;
  playerBody = new CANNON.Body({
    mass: 1.4,
    shape: new CANNON.Sphere(playerRadius),
    material: matBall,
    position: new CANNON.Vec3(...levelData.spawn),
    linearDamping: 0.14,
    angularDamping: 0.20,
  });
  physicsWorld.addBody(playerBody);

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

  // Level 2 Dynamic Weight-Reactive Seesaw Bridges (HingeConstraint!)
  seesaws = [];
  (levelData.seesawBridges || []).forEach((sb) => {
    const meshNode = arenaRoot.getObjectByName(sb.name) || null;
    const anchor = new CANNON.Body({
      mass: 0,
      position: new CANNON.Vec3(...sb.pivot),
    });
    physicsWorld.addBody(anchor);

    const bridgeBody = new CANNON.Body({
      mass: 22.0,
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

  // Collision event: sound + golden sparks + camera shake + hammer knockback!
  playerBody.addEventListener("collide", (e) => {
    const impactVel = Math.abs(e.contact.getImpactVelocityAlongNormal());
    const matType = e.body.userData?.materialType || "metal";

    if (impactVel > 1.25) {
      audio.playImpact(matType, impactVel);
      if (impactVel > 2.8) {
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
        spawnGoldenSparks(cp, nVec, impactVel / 5.5);
        addShake(Math.min(0.45, (impactVel - 2.0) * 0.045));
      }
      if (impactVel > 4.0 && navigator.vibrate) {
        navigator.vibrate(Math.min(30, Math.round(impactVel * 3.2)));
      }
    }

    // Extra physical knockback impulse on pendulum hammer contact
    if (matType === "hammer") {
      const pushX = e.body.velocity.x * 1.15;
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
// Load & Switch Levels Cleanly
// ---------------------------------------------------------------------------
async function ensureAssetsLoaded(levelId) {
  if (!cachedSphereScene) {
    const sphereGltf = await gltfLoader.loadAsync("assets/player_sphere.glb");
    cachedSphereScene = sphereGltf.scene;
    cachedSphereScene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.material && "envMapIntensity" in o.material) {
        o.material.envMapIntensity = 1.05;
      }
    });
  }

  if (!cachedLevels[levelId]) {
    const cfg = LEVEL_CONFIGS[levelId];
    const resp = await fetch(cfg.data);
    if (!resp.ok) throw new Error(`HTTP ${resp.status} loading ${cfg.data}`);
    const data = await resp.json();
    const gltf = await gltfLoader.loadAsync(cfg.glb);
    prepareArenaMaterials(gltf.scene);
    cachedLevels[levelId] = { data, scene: gltf.scene };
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

  if (playerMesh) scene.remove(playerMesh);
  playerMesh = cachedSphereScene.clone(true);
  playerMesh.position.set(...levelData.spawn);
  scene.add(playerMesh);

  initPhysicsForLevel(entry.scene);
  createGems();
  createGoalPortal();
  updatePortalVisuals();
  resetPlayer(false);
  camInitialized = false;
  simTime = 0;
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
  if (k === "r" && gameState === "playing") {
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

// Initial Boot: preload both Level 1 & Level 2 assets for instant zero-lag transitions!
async function boot() {
  try {
    loadFill.style.width = "25%";
    await ensureAssetsLoaded(1);
    loadFill.style.width = "70%";
    mountLevel(1, false);
    // Warm up Level 2 silently in the background
    ensureAssetsLoaded(2).catch(() => {});
    loadFill.style.width = "100%";
    loadTrack.style.display = "none";
    btnPlay.disabled = false;
    btnPlay.textContent = "إلعب الآن";
    gameState = "menu";

    window.__AURA_ORB__ = {
      getState: () => ({
        gameState,
        level: currentLevelId,
        collectedCount,
        totalGems: levelData ? levelData.gems.length : 0,
        timeLeft,
        totalCampaignScore,
        pos: playerBody ? [playerBody.position.x, playerBody.position.y, playerBody.position.z] : null,
      }),
      switchLevel: (id) => startLevel(id, false),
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

  if (gameState === "playing" && physicsWorld && playerBody) {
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

    const accel = 28.0;
    const fx = (tmpRight.x * inX + tmpForward.x * -inY) * accel;
    const fz = (tmpRight.z * inX + tmpForward.z * -inY) * accel;
    playerBody.applyForce(new CANNON.Vec3(fx, 0, fz), playerBody.position);

    const canJump = grounded || nowSec - lastGroundedAt <= 0.16;
    const wantsJump = nowSec - jumpBufferAt <= 0.15;
    if (canJump && wantsJump) {
      playerBody.velocity.y = Math.max(playerBody.velocity.y, 0) + 9.4;
      grounded = false;
      lastGroundedAt = -10;
      jumpBufferAt = -10;
      audio.playJump();
      spawnGoldenSparks(
        new THREE.Vector3(playerBody.position.x, playerBody.position.y - 0.45, playerBody.position.z),
        new THREE.Vector3(0, 1, 0),
        0.7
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
    const maxSpeed = 15.0;
    if (hSpeed > maxSpeed) {
      const s = maxSpeed / hSpeed;
      playerBody.velocity.x *= s;
      playerBody.velocity.z *= s;
    }
    audio.updateRoll(hSpeed, nowSec - lastGroundedAt < 0.1);

    playerMesh.position.copy(playerBody.position);
    playerMesh.quaternion.copy(playerBody.quaternion);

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
        spawnGoldenSparks(g.group.position, new THREE.Vector3(0, 1, 0), 1.0);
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

  // Animate shards, golden sparks & pad pulse waves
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
