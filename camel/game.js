import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as CANNON from "cannon-es";
import { DesertAudio } from "./audio.js";

// Constants
const WORLD_HALF = 148;
const STORE_SAVE_KEY = "ship_desert_save_v1";

// DOM
const canvas = document.getElementById("camel-canvas");
const stormHaze = document.getElementById("storm-haze");
const coinsVal = document.getElementById("coins-val");
const tripsVal = document.getElementById("trips-val");
const shopCoins = document.getElementById("shop-coins");
const barWater = document.getElementById("bar-water");
const barFood = document.getElementById("bar-food");
const barRest = document.getElementById("bar-rest");
const barHp = document.getElementById("bar-hp");
const valWater = document.getElementById("val-water");
const valFood = document.getElementById("val-food");
const valRest = document.getElementById("val-rest");
const valHp = document.getElementById("val-hp");
const timeChip = document.getElementById("time-chip");
const toastEl = document.getElementById("toast");
const contextPrompt = document.getElementById("context-prompt");

const minimapCanvas = document.getElementById("minimap");
const mmCtx = minimapCanvas.getContext("2d");

const startOverlay = document.getElementById("start-overlay");
const shopOverlay = document.getElementById("shop-overlay");
const gameoverOverlay = document.getElementById("gameover-overlay");
const loadTrack = document.getElementById("load-track");
const loadFill = document.getElementById("load-fill");
const btnPlay = document.getElementById("btn-play");
const btnShop = document.getElementById("btn-shop");
const btnCloseShop = document.getElementById("btn-close-shop");
const btnMute = document.getElementById("btn-mute");
const soundIcon = document.getElementById("sound-icon");
const btnReset = document.getElementById("btn-reset");
const btnRetry = document.getElementById("btn-retry");
const shopList = document.getElementById("shop-list");
const endTrips = document.getElementById("end-trips");
const endCoins = document.getElementById("end-coins");

const joystickZone = document.getElementById("joystick-zone");
const joystickKnob = document.getElementById("joystick-knob");
const btnJump = document.getElementById("btn-jump");
const btnSit = document.getElementById("btn-sit");
const sitLabel = document.getElementById("sit-label");
const btnVoice = document.getElementById("btn-voice");

const audio = new DesertAudio();

// Renderer
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.94;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// Scene & Atmosphere
const scene = new THREE.Scene();
scene.background = new THREE.Color("#e8b982");
scene.fog = new THREE.FogExp2("#e6b67d", 0.0065);

const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.2, 360);
camera.position.set(0, 6.2, 11.5);

// Lights
const hemiLight = new THREE.HemisphereLight("#ffebd2", "#8f5d2f", 0.65);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight("#fff1d0", 2.0);
sunLight.position.set(60, 85, 40);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.left = -28;
sunLight.shadow.camera.right = 28;
sunLight.shadow.camera.top = 28;
sunLight.shadow.camera.bottom = -28;
sunLight.shadow.bias = -0.0006;
scene.add(sunLight);
scene.add(sunLight.target);

// Night Stars + Crescent Moon Group
const starsGeo = new THREE.BufferGeometry();
const starCount = 320;
const starPos = new Float32Array(starCount * 3);
for (let i = 0; i < starCount; i++) {
  const th = Math.random() * Math.PI * 2;
  const ph = Math.acos(0.12 + Math.random() * 0.88);
  const r = 210;
  starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
  starPos[i * 3 + 1] = r * Math.cos(ph);
  starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
}
starsGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
const starsMat = new THREE.PointsMaterial({ color: "#fff6dc", size: 1.4, transparent: true, opacity: 0.0, fog: false });
scene.add(new THREE.Points(starsGeo, starsMat));

const moonMesh = new THREE.Mesh(
  new THREE.SphereGeometry(7.5, 20, 16),
  new THREE.MeshBasicMaterial({ color: "#fff2cc", transparent: true, opacity: 0.0, fog: false })
);
moonMesh.position.set(-110, 115, -155);
scene.add(moonMesh);

// Analytical Sand Dune Heightfield (synced between visuals & physics!)
function getTerrainHeight(x, z) {
  const dist0 = Math.hypot(x, z);
  const flatFactor = Math.min(1, Math.max(0.15, (dist0 - 12) / 36));
  const h =
    Math.sin(x * 0.042) * Math.cos(z * 0.036) * 4.2 +
    Math.sin((x + z) * 0.025) * 2.6 +
    Math.cos(x * 0.085 - z * 0.062) * 0.95;
  return h * flatFactor;
}

function getTerrainSlope(x, z) {
  const e = 0.6;
  const hx = (getTerrainHeight(x + e, z) - getTerrainHeight(x - e, z)) / (2 * e);
  const hz = (getTerrainHeight(x, z + e) - getTerrainHeight(x, z - e)) / (2 * e);
  return { hx, hz };
}

function createSandTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#cfa063";
  ctx.fillRect(0, 0, 512, 512);
  // Soft wind-blown sand ripples
  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.14) * 14 + Math.sin(y * 0.37) * 5;
    const r = Math.min(255, Math.max(0, 206 + wave));
    const g = Math.min(255, Math.max(0, 158 + wave * 0.85));
    const b = Math.min(255, Math.max(0, 96 + wave * 0.6));
    ctx.fillStyle = `rgb(${r|0},${g|0},${b|0})`;
    ctx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? "rgba(255,236,195,0.22)" : "rgba(128,84,38,0.20)";
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildDuneTerrain() {
  const size = 340;
  const segs = 76;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    pos.setY(i, getTerrainHeight(vx, vz));
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    map: createSandTexture(),
    roughness: 0.90,
    metalness: 0.02,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

// Golden Sand Dust & Storm Streaks
const dustGeo = new THREE.SphereGeometry(0.16, 6, 6);
const fxGroup = new THREE.Group();
scene.add(fxGroup);
const fxParticles = [];

function spawnSandDust(x, y, z, count = 4, color = "#e4be82", spread = 1.6) {
  if (fxParticles.length > 140) return;
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.62, depthWrite: false });
    const m = new THREE.Mesh(dustGeo, mat);
    m.position.set(x + (Math.random() - 0.5) * 0.9, y + 0.14, z + (Math.random() - 0.5) * 0.9);
    m.scale.setScalar(0.6 + Math.random() * 0.9);
    fxGroup.add(m);
    fxParticles.push({
      kind: "dust",
      mesh: m,
      vel: new THREE.Vector3((Math.random() - 0.5) * spread, 0.9 + Math.random() * 1.4, (Math.random() - 0.5) * spread),
      age: 0,
      life: 0.5 + Math.random() * 0.35,
      startOp: 0.62,
    });
  }
}

function spawnSoundWave(x, y, z) {
  const mat = new THREE.MeshBasicMaterial({ color: "#ffe08a", transparent: true, opacity: 0.9, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.15, 32), mat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, y + 1.0, z);
  fxGroup.add(ring);
  fxParticles.push({ kind: "wave", mesh: ring, age: 0, life: 0.72, startOp: 0.9 });
}

// Sandstorm blowing particle streaks
const STORM_COUNT = 220;
const stormArr = new Float32Array(STORM_COUNT * 3);
for (let i = 0; i < STORM_COUNT; i++) {
  stormArr[i * 3] = (Math.random() - 0.5) * 44;
  stormArr[i * 3 + 1] = 0.5 + Math.random() * 10;
  stormArr[i * 3 + 2] = (Math.random() - 0.5) * 44;
}
const stormGeo = new THREE.BufferGeometry();
stormGeo.setAttribute("position", new THREE.BufferAttribute(stormArr, 3));
const stormMat = new THREE.PointsMaterial({ color: "#dfb072", size: 0.45, transparent: true, opacity: 0.0, depthWrite: false });
const stormPoints = new THREE.Points(stormGeo, stormMat);
scene.add(stormPoints);

// Persistent Save & Upgrade Shop Definitions
const UPGRADES = [
  { id: "water", name: "خزان الماء 💧", desc: "يزيد السعة ويقلل العطش", baseCost: 60, maxLv: 4 },
  { id: "speed", name: "سرعة الركض ⚡", desc: "يزيد سرعة الجري وقفز الكثبان", baseCost: 80, maxLv: 4 },
  { id: "saddle", name: "سرج فاخر ذهبي ✨", desc: "يضاعف أجرة التوصيل (حتى 3×)", baseCost: 110, maxLv: 4 },
  { id: "armor", name: "درع صحة أقوى 🛡️", desc: "يزيد الصحة ومقاومة الجوع والعواصف", baseCost: 90, maxLv: 4 },
];

let save = { coins: 0, trips: 0, lv: { water: 0, speed: 0, saddle: 0, armor: 0 } };
try {
  const raw = localStorage.getItem(STORE_SAVE_KEY);
  if (raw) {
    const parsed = JSON.parse(raw);
    if (typeof parsed.coins === "number") save.coins = parsed.coins;
    if (typeof parsed.trips === "number") save.trips = parsed.trips;
    if (parsed.lv) save.lv = { ...save.lv, ...parsed.lv };
  }
} catch (_e) {}

function persistSave() {
  localStorage.setItem(STORE_SAVE_KEY, JSON.stringify(save));
}

function getUpgradeCost(u) {
  return Math.round(u.baseCost * Math.pow(1.65, save.lv[u.id] || 0));
}

function getMaxWater() { return 100 + (save.lv.water || 0) * 30; }
function getMaxHp() { return 100 + (save.lv.armor || 0) * 30; }
function getFareMult() { return [1.0, 1.5, 2.2, 3.0, 3.8][save.lv.saddle || 0] || 1.0; }
function getTopSpeed() { return 12.2 + (save.lv.speed || 0) * 2.2; }

// Game State
const gltfLoader = new GLTFLoader();
let gameState = "loading"; // loading | menu | playing | shop | gameover
let camelRoot = null;
let rig = {}; // Body_Pivot, Neck_Pivot, Head_Pivot, Jaw_Pivot, Tail_Pivot, Lantern_Pivot, Leg_FL/FR/RL/RR + _Shin
let lanternLight = null;
let saddleBlanketMat = null;
let passengerOnCamel = null;
let propsTemplates = {};

let physicsWorld = null;
let camelBody = null;

const oases = [];      // { x, z, radius }
const tents = [];      // { x, z, radius }
const shrubs = [];     // { x, z, mesh, cooldownUntil }
const chests = [];     // { x, z, mesh, collected }
const rocks = [];      // { x, z, r }

let activePassenger = null; // { mesh, armR, x, z, y, alerted }
let activeTarget = null;    // { kind: 'pickup' | 'dropoff', x, z, timer }
let beaconBeam = null;
let beaconRing = null;

// Camel motion & survival
let posX = 0, posZ = 0, posY = 0;
let velY = 0, heading = 0, currentSpeed = 0;
let grounded = true;
let isSitting = false;
let bellowTimer = 0;
let stridePhase = 0;
let lastFootSin = 0;
let sandDustAccum = 0;
let peakJumpY = 0;

let water = 100, food = 100, rest = 100, hp = 100;
let dayTime = 0.22; // 0..1 (0.22 = warm bright morning)
let stormLevel = 0;
let stormActive = false;
let stormTimer = 42;
let toastTimer = null;

// Inputs
const joyInput = { x: 0, y: 0, active: false, pointerId: null };
const keys = { up: false, down: false, left: false, right: false };

function showToast(msg, ms = 2000) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), ms);
}

function applySaddleUpgradeVisual() {
  if (!saddleBlanketMat) return;
  const lv = save.lv.saddle || 0;
  if (lv >= 2) {
    saddleBlanketMat.color.set("#d9a438");
    saddleBlanketMat.metalness = 0.85;
    saddleBlanketMat.roughness = 0.22;
  } else if (lv === 1) {
    saddleBlanketMat.color.set("#9e1f2d");
    saddleBlanketMat.metalness = 0.35;
    saddleBlanketMat.roughness = 0.45;
  }
}

function renderShop() {
  shopCoins.textContent = Math.floor(save.coins).toLocaleString("en-US");
  shopList.innerHTML = "";
  UPGRADES.forEach((u) => {
    const lv = save.lv[u.id] || 0;
    const cost = getUpgradeCost(u);
    const maxed = lv >= u.maxLv;
    const row = document.createElement("div");
    row.className = "shop-item";
    row.innerHTML = `
      <div class="shop-info">
        <strong>${u.name} (مستوى ${lv}/${u.maxLv})</strong>
        <span>${u.desc}</span>
      </div>
      <button type="button" class="buy-btn" ${maxed || save.coins < cost ? "disabled" : ""}>
        ${maxed ? "أقصى حد" : `🪙 ${cost}`}
      </button>
    `;
    const btn = row.querySelector("button");
    btn.addEventListener("click", () => {
      if (maxed || save.coins < cost) return;
      save.coins -= cost;
      save.lv[u.id] = lv + 1;
      if (u.id === "water") water = getMaxWater();
      if (u.id === "armor") hp = getMaxHp();
      applySaddleUpgradeVisual();
      persistSave();
      audio.playUpgrade();
      showToast(`✨ تمت ترقية ${u.name}!`, 1800);
      renderShop();
      updateHUD();
    });
    shopList.appendChild(row);
  });
}

function updateHUD() {
  const maxW = getMaxWater();
  const maxH = getMaxHp();
  coinsVal.textContent = Math.floor(save.coins).toLocaleString("en-US");
  tripsVal.textContent = String(save.trips);
  barWater.style.width = `${Math.max(0, Math.min(100, (water / maxW) * 100))}%`;
  barFood.style.width = `${Math.max(0, Math.min(100, food))}%`;
  barRest.style.width = `${Math.max(0, Math.min(100, rest))}%`;
  barHp.style.width = `${Math.max(0, Math.min(100, (hp / maxH) * 100))}%`;
  barHp.classList.toggle("low", hp / maxH < 0.30);
  valWater.textContent = String(Math.round((water / maxW) * 100));
  valFood.textContent = String(Math.round(food));
  valRest.textContent = String(Math.round(rest));
  valHp.textContent = String(Math.round((hp / maxH) * 100));
}

function createBeacon() {
  const grp = new THREE.Group();
  const beamGeo = new THREE.CylinderGeometry(0.45, 0.95, 28, 12, 1, true);
  beamGeo.translate(0, 14, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color: "#ffd566",
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  beaconBeam = new THREE.Mesh(beamGeo, beamMat);
  grp.add(beaconBeam);

  const ringGeo = new THREE.TorusGeometry(3.2, 0.18, 10, 32);
  ringGeo.rotateX(Math.PI / 2);
  beaconRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: "#ffd566", transparent: true, opacity: 0.85 }));
  beaconRing.position.y = 0.25;
  grp.add(beaconRing);
  scene.add(grp);
  beaconBeam.parentObj = grp;
}

function spawnPassengerMission() {
  // Spawn passenger near an open dune spot away from current position
  let px = 0, pz = 0;
  for (let i = 0; i < 20; i++) {
    const ang = Math.random() * Math.PI * 2;
    const dist = 28 + Math.random() * 52;
    px = THREE.MathUtils.clamp(posX + Math.cos(ang) * dist, -WORLD_HALF + 20, WORLD_HALF - 20);
    pz = THREE.MathUtils.clamp(posZ + Math.sin(ang) * dist, -WORLD_HALF + 20, WORLD_HALF - 20);
    const hitRock = rocks.some((r) => Math.hypot(r.x - px, r.z - pz) < 6);
    if (!hitRock) break;
  }
  const py = getTerrainHeight(px, pz);
  if (!activePassenger) {
    const mesh = propsTemplates.Passenger_Arab.clone(true);
    scene.add(mesh);
    activePassenger = { mesh, armR: mesh.getObjectByName("Pass_Arm_R"), x: px, y: py, z: pz, alerted: false };
  }
  activePassenger.x = px;
  activePassenger.z = pz;
  activePassenger.y = py;
  activePassenger.alerted = false;
  activePassenger.mesh.position.set(px, py, pz);
  activePassenger.mesh.visible = true;

  activeTarget = { kind: "pickup", x: px, z: pz, timer: 0 };
  beaconBeam.material.color.set("#ffd566");
  beaconRing.material.color.set("#ffd566");
  beaconBeam.parentObj.position.set(px, py, pz);
  beaconBeam.parentObj.visible = true;
}

function pickDropoffDestination() {
  // Choose a tent or oasis farther than 35m
  const candidates = [...tents.map((t) => ({ ...t, label: "الخيمة البدوية" })), ...oases.map((o) => ({ ...o, label: "الواحة" }))];
  candidates.sort((a, b) => Math.hypot(b.x - posX, b.z - posZ) - Math.hypot(a.x - posX, a.z - posZ));
  const pick = candidates[Math.floor(Math.random() * Math.min(3, candidates.length))];
  activeTarget = { kind: "dropoff", x: pick.x, z: pick.z, label: pick.label, timer: 0 };
  beaconBeam.material.color.set("#38ffb4");
  beaconRing.material.color.set("#38ffb4");
  beaconBeam.parentObj.position.set(pick.x, getTerrainHeight(pick.x, pick.z), pick.z);
  beaconBeam.parentObj.visible = true;
  showToast(`🎯 أوصل الراكب إلى ${pick.label}!`, 2400);
}

function populateDesertWorld() {
  physicsWorld = new CANNON.World({ gravity: new CANNON.Vec3(0, 0, 0) });
  camelBody = new CANNON.Body({ mass: 100, shape: new CANNON.Sphere(1.05), position: new CANNON.Vec3(0, 1.05, 0) });
  physicsWorld.addBody(camelBody);

  // 3 Reflective Oases with swaying palms
  const oasisCoords = [[-46, -42], [58, -32], [-18, 66]];
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: "#1ea6c9",
    metalness: 0.25,
    roughness: 0.08,
    clearcoat: 1.0,
    reflectivity: 1.0,
    transparent: true,
    opacity: 0.88,
  });
  oasisCoords.forEach(([ox, oz]) => {
    const oy = getTerrainHeight(ox, oz) + 0.12;
    const pool = new THREE.Mesh(new THREE.CircleGeometry(7.2, 32), waterMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(ox, oy, oz);
    scene.add(pool);
    // Subtle lush oasis rim
    const rim = new THREE.Mesh(new THREE.RingGeometry(6.8, 8.8, 28), new THREE.MeshStandardMaterial({ color: "#588b3a", roughness: 0.92 }));
    rim.rotation.x = -Math.PI / 2;
    rim.position.set(ox, oy - 0.08, oz);
    scene.add(rim);
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2) + 0.35;
      const px = ox + Math.cos(a) * 8.4;
      const pz = oz + Math.sin(a) * 8.4;
      const palm = propsTemplates.Oasis_Palm.clone(true);
      palm.position.set(px, getTerrainHeight(px, pz) - 0.2, pz);
      palm.rotation.y = a + 1.2;
      palm.scale.setScalar(0.95 + Math.random() * 0.25);
      scene.add(palm);
    }
    oases.push({ x: ox, z: oz, radius: 9.5 });
  });

  // 4 Bedouin Tents with cozy campfire PointLight (shelter during sandstorms!)
  const tentCoords = [[12, -18], [-72, 22], [72, 48], [-12, -88]];
  tentCoords.forEach(([tx, tz]) => {
    const ty = getTerrainHeight(tx, tz);
    const tent = propsTemplates.Bedouin_Tent.clone(true);
    tent.position.set(tx, ty - 0.05, tz);
    tent.rotation.y = Math.atan2(-tx, -tz);
    scene.add(tent);
    const fire = new THREE.PointLight("#ff8c2c", 4.2, 18, 1.8);
    fire.position.set(tx, ty + 1.5, tz + 2.2);
    scene.add(fire);
    tents.push({ x: tx, z: tz, radius: 7.5 });
  });

  // 16 Edible Desert Shrubs
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.random() * 0.25;
    const d = 18 + Math.random() * 98;
    const sx = Math.cos(a) * d;
    const sz = Math.sin(a) * d;
    const shrub = propsTemplates.Desert_Shrub.clone(true);
    shrub.position.set(sx, getTerrainHeight(sx, sz) - 0.08, sz);
    shrub.rotation.y = Math.random() * Math.PI * 2;
    scene.add(shrub);
    shrubs.push({ x: sx, z: sz, mesh: shrub, cooldownUntil: 0 });
  }

  // 10 Golden Treasure Chests
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = 24 + Math.random() * 96;
    const cx = Math.cos(a) * d;
    const cz = Math.sin(a) * d;
    const chest = propsTemplates.Treasure_Chest.clone(true);
    chest.position.set(cx, getTerrainHeight(cx, cz), cz);
    chest.rotation.y = Math.random() * Math.PI * 2;
    scene.add(chest);
    chests.push({ x: cx, z: cz, mesh: chest, collected: false });
  }

  // 18 Jumpable Sandstone Rocks (real cannon-es colliders!)
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = 20 + Math.random() * 95;
    const rx = Math.cos(a) * d;
    const rz = Math.sin(a) * d;
    const nearTent = tents.some((t) => Math.hypot(t.x - rx, t.z - rz) < 11);
    const nearOasis = oases.some((o) => Math.hypot(o.x - rx, o.z - rz) < 11);
    if (nearTent || nearOasis) continue;
    const rock = propsTemplates.Desert_Rock.clone(true);
    rock.position.set(rx, getTerrainHeight(rx, rz) - 0.15, rz);
    rock.rotation.y = Math.random() * Math.PI * 2;
    scene.add(rock);
    const body = new CANNON.Body({ mass: 0, shape: new CANNON.Sphere(1.25), position: new CANNON.Vec3(rx, getTerrainHeight(rx, rz) + 0.5, rz) });
    physicsWorld.addBody(body);
    rocks.push({ x: rx, z: rz, r: 1.65 });
  }
}

function drawMinimap() {
  const w = minimapCanvas.width;
  const h = minimapCanvas.height;
  const cx = w / 2;
  const cy = h / 2;
  const scale = 0.42; // world meters -> px

  mmCtx.clearRect(0, 0, w, h);
  mmCtx.fillStyle = "rgba(18, 13, 8, 0.85)";
  mmCtx.beginPath();
  mmCtx.arc(cx, cy, cx - 1, 0, Math.PI * 2);
  mmCtx.fill();

  const plot = (wx, wz, color, rad) => {
    let dx = (wx - posX) * scale;
    let dz = (wz - posZ) * scale;
    const dist = Math.hypot(dx, dz);
    const maxR = cx - 8;
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dz = (dz / dist) * maxR;
    }
    mmCtx.fillStyle = color;
    mmCtx.beginPath();
    mmCtx.arc(cx + dx, cy + dz, rad, 0, Math.PI * 2);
    mmCtx.fill();
  };

  oases.forEach((o) => plot(o.x, o.z, "#3bd8ff", 3.8));
  tents.forEach((t) => plot(t.x, t.z, stormActive ? "#ff9440" : "#cfa876", stormActive ? 4.4 : 3.2));
  if (activeTarget) {
    plot(activeTarget.x, activeTarget.z, activeTarget.kind === "pickup" ? "#ffd566" : "#38ffb4", 5.2);
  }

  // Camel heading arrow at center
  mmCtx.save();
  mmCtx.translate(cx, cy);
  mmCtx.rotate(-heading);
  mmCtx.fillStyle = "#fff5dc";
  mmCtx.beginPath();
  mmCtx.moveTo(0, -6.5);
  mmCtx.lineTo(4.5, 5.5);
  mmCtx.lineTo(-4.5, 5.5);
  mmCtx.closePath();
  mmCtx.fill();
  mmCtx.restore();
}

function triggerBellow() {
  audio.unlock();
  if (gameState !== "playing") return;
  bellowTimer = 0.95;
  audio.playBellow();
  spawnSoundWave(posX, posY, posZ);
  if (navigator.vibrate) navigator.vibrate([45, 25, 45]);

  if (activeTarget && activeTarget.kind === "pickup" && activePassenger) {
    const d = Math.hypot(activePassenger.x - posX, activePassenger.z - posZ);
    if (d < 56) {
      activePassenger.alerted = true;
      showToast("🐫 رغاء عالٍ! الراكب سمعك ويتجه إليك!", 1800);
      return;
    }
  }
  showToast("🐫 رُغاء السفينة...", 1100);
}

function toggleSit() {
  audio.unlock();
  if (gameState !== "playing" || !grounded) return;
  isSitting = !isSitting;
  btnSit.classList.toggle("active", isSitting);
  sitLabel.textContent = isSitting ? "وقوف" : "جلوس";

  if (isSitting && activeTarget) {
    const d = Math.hypot(activeTarget.x - posX, activeTarget.z - posZ);
    if (activeTarget.kind === "pickup" && d < 8.5) {
      activePassenger.mesh.visible = false;
      if (passengerOnCamel) passengerOnCamel.visible = true;
      audio.playCoins();
      pickDropoffDestination();
    } else if (activeTarget.kind === "dropoff" && d < 10.5) {
      if (passengerOnCamel) passengerOnCamel.visible = false;
      const speedBonus = Math.max(10, Math.round(90 - activeTarget.timer * 1.4));
      const fare = Math.round((85 + speedBonus) * getFareMult());
      save.coins += fare;
      save.trips += 1;
      persistSave();
      audio.playCoins();
      spawnSandDust(posX, posY + 1.2, posZ, 16, "#ffe08a", 3.6);
      showToast(`🪙 وصل الراكب! +${fare} عملة ذهبية!`, 2500);
      updateHUD();
      spawnPassengerMission();
    }
  }
}

function doJump() {
  audio.unlock();
  if (gameState !== "playing" || !grounded) return;
  if (isSitting) {
    isSitting = false;
    btnSit.classList.remove("active");
    sitLabel.textContent = "جلوس";
  }
  velY = 8.4 + (save.lv.speed || 0) * 0.55;
  peakJumpY = posY;
  grounded = false;
  audio.playJump();
  spawnSandDust(posX, posY, posZ, 8, "#e6c185", 2.4);
}

async function boot() {
  try {
    loadFill.style.width = "25%";
    buildDuneTerrain();
    const [camelGltf, propsGltf] = await Promise.all([
      gltfLoader.loadAsync("assets/camel.glb"),
      gltfLoader.loadAsync("assets/desert_props.glb"),
    ]);
    loadFill.style.width = "75%";

    camelRoot = camelGltf.scene;
    camelRoot.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.name === "Saddle_Blanket") saddleBlanketMat = o.material;
      if (o.material?.name?.includes("Glow")) {
        o.material.emissiveIntensity = 3.2;
      }
    });
    scene.add(camelRoot);

    // Grab exact articulated joint nodes from assets/camel.glb
    [
      "Body_Pivot", "Neck_Pivot", "Head_Pivot", "Jaw_Pivot", "Tail_Pivot", "Lantern_Pivot",
      "Leg_FL", "Leg_FR", "Leg_RL", "Leg_RR",
      "Leg_FL_Shin", "Leg_FR_Shin", "Leg_RL_Shin", "Leg_RR_Shin",
    ].forEach((n) => {
      rig[n] = camelRoot.getObjectByName(n) || null;
    });

    // Hanging night brass lantern point light!
    if (rig.Lantern_Pivot) {
      lanternLight = new THREE.PointLight("#ffab42", 0.5, 22, 1.5);
      lanternLight.position.set(0, -0.25, 0);
      rig.Lantern_Pivot.add(lanternLight);
    }

    propsGltf.scene.children.forEach((c) => {
      c.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = !o.name.includes("Rug");
          o.receiveShadow = true;
        }
      });
      propsTemplates[c.name] = c;
    });

    // Create passenger riding visually behind the camel's hump!
    if (propsTemplates.Passenger_Arab && rig.Body_Pivot) {
      passengerOnCamel = propsTemplates.Passenger_Arab.clone(true);
      passengerOnCamel.scale.setScalar(0.86);
      passengerOnCamel.position.set(0, 0.58, 0.36);
      passengerOnCamel.visible = false;
      rig.Body_Pivot.add(passengerOnCamel);
    }

    applySaddleUpgradeVisual();
    populateDesertWorld();
    createBeacon();
    spawnPassengerMission();

    water = getMaxWater();
    hp = getMaxHp();
    updateHUD();

    loadFill.style.width = "100%";
    loadTrack.style.display = "none";
    btnPlay.disabled = false;
    btnPlay.textContent = "ابدأ الرحلة!";
    gameState = "menu";

    window.__CAMEL_GAME__ = {
      getState: () => ({
        gameState,
        coins: save.coins,
        trips: save.trips,
        water: Math.round(water),
        food: Math.round(food),
        rest: Math.round(rest),
        hp: Math.round(hp),
        isSitting,
        dayTime,
        stormActive,
        pos: [posX, posY, posZ],
      }),
      setNight: () => { dayTime = 0.78; },
      toggleStorm: (on) => { stormActive = Boolean(on); },
      openShop: () => { renderShop(); shopOverlay.classList.remove("hidden"); },
      bellow: () => triggerBellow(),
    };
  } catch (err) {
    console.error("Failed to boot Camel Game:", err);
    btnPlay.textContent = "تعذّر التحميل — افتح عبر HTTP";
    showToast("تأكد من تشغيل اللعبة عبر خادم HTTP أو GitHub Pages", 4500);
  }
}

function resetRun() {
  gameoverOverlay.classList.add("hidden");
  posX = 0; posZ = 0; posY = getTerrainHeight(0, 0);
  velY = 0; heading = 0; currentSpeed = 0;
  isSitting = false;
  btnSit.classList.remove("active");
  sitLabel.textContent = "جلوس";
  water = getMaxWater();
  food = 100;
  rest = 100;
  hp = getMaxHp();
  stormActive = false;
  stormLevel = 0;
  chests.forEach((c) => { c.collected = false; c.mesh.visible = true; });
  if (passengerOnCamel) passengerOnCamel.visible = false;
  spawnPassengerMission();
  updateHUD();
}

function startGame() {
  audio.unlock();
  resetRun();
  gameState = "playing";
  startOverlay.classList.add("hidden");
  showToast("اتبع عمود الضوء الذهبي لركوب أول راكب! 🐪", 2600);
}

// Multi-Touch Joystick (smooth gradual walk/run + 4-way steering)
const maxJoy = 40;
function updateJoy(e) {
  const r = joystickZone.getBoundingClientRect();
  let dx = e.clientX - (r.left + r.width / 2);
  let dy = e.clientY - (r.top + r.height / 2);
  const d = Math.hypot(dx, dy);
  if (d > maxJoy) { dx = (dx / d) * maxJoy; dy = (dy / d) * maxJoy; }
  joystickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  joyInput.x = d / maxJoy < 0.08 ? 0 : dx / maxJoy;
  joyInput.y = d / maxJoy < 0.08 ? 0 : dy / maxJoy;
}
joystickZone.addEventListener("pointerdown", (e) => {
  e.preventDefault(); audio.unlock();
  joyInput.active = true; joyInput.pointerId = e.pointerId;
  joystickZone.setPointerCapture(e.pointerId); updateJoy(e);
});
joystickZone.addEventListener("pointermove", (e) => {
  if (joyInput.active && e.pointerId === joyInput.pointerId) { e.preventDefault(); updateJoy(e); }
});
const endJoy = (e) => {
  if (e.pointerId !== joyInput.pointerId) return;
  joyInput.active = false; joyInput.pointerId = null; joyInput.x = 0; joyInput.y = 0;
  joystickKnob.style.transform = "translate(-50%, -50%)";
};
joystickZone.addEventListener("pointerup", endJoy);
joystickZone.addEventListener("pointercancel", endJoy);

btnJump.addEventListener("pointerdown", (e) => { e.preventDefault(); doJump(); });
btnSit.addEventListener("pointerdown", (e) => { e.preventDefault(); toggleSit(); });
btnVoice.addEventListener("pointerdown", (e) => { e.preventDefault(); triggerBellow(); });

window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === "w" || k === "arrowup") keys.up = true;
  if (k === "s" || k === "arrowdown") keys.down = true;
  if (k === "a" || k === "arrowleft") keys.left = true;
  if (k === "d" || k === "arrowright") keys.right = true;
  if (k === " ") { e.preventDefault(); doJump(); }
  if (k === "c" || k === "e") toggleSit();
  if (k === "v" || k === "h") triggerBellow();
});
window.addEventListener("keyup", (e) => {
  const k = e.key.toLowerCase();
  if (k === "w" || k === "arrowup") keys.up = false;
  if (k === "s" || k === "arrowdown") keys.down = false;
  if (k === "a" || k === "arrowleft") keys.left = false;
  if (k === "d" || k === "arrowright") keys.right = false;
});

btnPlay.addEventListener("click", startGame);
btnRetry.addEventListener("click", startGame);
btnReset.addEventListener("click", startGame);
btnShop.addEventListener("click", () => {
  audio.unlock();
  if (gameState === "playing") gameState = "shop";
  renderShop();
  shopOverlay.classList.remove("hidden");
});
btnCloseShop.addEventListener("click", () => {
  shopOverlay.classList.add("hidden");
  if (gameState === "shop") gameState = "playing";
});
btnMute.addEventListener("click", () => {
  audio.unlock();
  const next = !audio.muted;
  audio.setMuted(next);
  soundIcon.textContent = next ? "🔇" : "🔊";
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("game/sw.js", { updateViaCache: "none" }).then((r) => r.update().catch(() => {})).catch(() => {});
  });
}

// Main Loop
const clock = new THREE.Clock();
const colDaySky = new THREE.Color("#e8b982");
const colDuskSky = new THREE.Color("#c86b42");
const colNightSky = new THREE.Color("#0c1428");
const colStormSky = new THREE.Color("#b47e42");
const targetSky = new THREE.Color();

function updateDayNightAndStorm(dt) {
  dayTime = (dayTime + dt / 150) % 1.0; // full cycle every 2.5 minutes
  const sunAng = dayTime * Math.PI * 2;
  const sunElev = Math.sin(sunAng); // -1 midnight .. +1 noon

  sunLight.position.set(posX + Math.cos(sunAng) * 95, Math.max(-18, sunElev * 95), posZ + 38);
  sunLight.target.position.set(posX, posY, posZ);

  const isNight = sunElev < -0.05;
  const isDusk = sunElev >= -0.05 && sunElev < 0.25;

  if (gameState === "playing") {
    stormTimer -= dt;
    if (stormTimer <= 0) {
      stormActive = !stormActive;
      stormTimer = stormActive ? 18 + Math.random() * 10 : 40 + Math.random() * 20;
      if (stormActive) showToast("🌪️ عاصفة رملية! الجأ إلى أقرب خيمة!", 3000);
      else showToast("✨ صفَت السماء وهدأت العاصفة!", 2000);
    }
  }
  stormLevel = THREE.MathUtils.lerp(stormLevel, stormActive ? 1.0 : 0.0, 1 - Math.exp(-0.9 * dt));
  stormHaze.style.opacity = String(stormLevel * 0.72);
  audio.updateWind(stormLevel, gameState === "playing");

  // Sky & lighting interpolation
  if (sunElev > 0.22) {
    targetSky.copy(colDaySky);
    timeChip.textContent = stormActive ? "🌪️ عاصفة" : "☀️ نهار";
  } else if (sunElev > -0.05) {
    targetSky.copy(colDuskSky).lerp(colDaySky, (sunElev + 0.05) / 0.27);
    timeChip.textContent = stormActive ? "🌪️ عاصفة" : "🌅 غروب";
  } else {
    targetSky.copy(colNightSky);
    timeChip.textContent = stormActive ? "🌪️ عاصفة" : "🌙 ليل";
  }
  if (stormLevel > 0.02) targetSky.lerp(colStormSky, stormLevel * 0.65);

  scene.background.lerp(targetSky, 1 - Math.exp(-1.5 * dt));
  scene.fog.color.copy(scene.background);
  scene.fog.density = 0.0055 + stormLevel * 0.022 + (isNight ? 0.0028 : 0);

  sunLight.intensity = THREE.MathUtils.lerp(sunLight.intensity, isNight ? 0.28 : isDusk ? 1.25 : 2.1, 1 - Math.exp(-1.8 * dt));
  hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, isNight ? 0.26 : 0.68, 1 - Math.exp(-1.8 * dt));

  const nightFactor = isNight ? Math.min(1, (-sunElev - 0.05) / 0.28) : 0;
  starsMat.opacity = nightFactor * (1 - stormLevel * 0.8);
  moonMesh.material.opacity = nightFactor * 0.92;
  if (lanternLight) {
    const flicker = 0.88 + Math.sin(performance.now() * 0.011) * 0.12;
    lanternLight.intensity = (0.6 + nightFactor * 9.5 + stormLevel * 3.0) * flicker;
  }

  stormMat.opacity = stormLevel * 0.72;
  if (stormLevel > 0.04) {
    const a = stormGeo.attributes.position.array;
    for (let i = 0; i < STORM_COUNT; i++) {
      a[i * 3] -= 22.0 * dt;
      a[i * 3 + 2] += 12.0 * dt;
      if (Math.abs(a[i * 3] - posX) > 22) a[i * 3] = posX + 20;
      if (Math.abs(a[i * 3 + 2] - posZ) > 22) a[i * 3 + 2] = posZ - 20;
      a[i * 3 + 1] = posY + 0.6 + (i % 7) * 1.1;
    }
    stormGeo.attributes.position.needsUpdate = true;
  }
}

function animateCamelRig(dt, speedNorm, slopePitch) {
  if (!rig.Body_Pivot) return;
  const nowSec = performance.now() / 1000;

  if (isSitting) {
    rig.Body_Pivot.position.y = THREE.MathUtils.lerp(rig.Body_Pivot.position.y, 0.72, 1 - Math.exp(-7 * dt));
    ["Leg_FL", "Leg_FR", "Leg_RL", "Leg_RR"].forEach((k) => {
      if (rig[k]) rig[k].rotation.x = THREE.MathUtils.lerp(rig[k].rotation.x, k.includes("F") ? -1.15 : 1.05, 1 - Math.exp(-7 * dt));
      if (rig[k + "_Shin"]) rig[k + "_Shin"].rotation.x = THREE.MathUtils.lerp(rig[k + "_Shin"].rotation.x, k.includes("F") ? 2.15 : -2.0, 1 - Math.exp(-7 * dt));
    });
  } else {
    const bob = grounded ? Math.abs(Math.sin(stridePhase * 2)) * speedNorm * 0.14 : 0.12;
    rig.Body_Pivot.position.y = THREE.MathUtils.lerp(rig.Body_Pivot.position.y, 1.56 + bob, 1 - Math.exp(-9 * dt));

    if (grounded && speedNorm > 0.05) {
      stridePhase += dt * (4.5 + speedNorm * 5.8);
      const sA = Math.sin(stridePhase);
      if (sA > 0.85 && lastFootSin <= 0.85) audio.playFootstep(speedNorm > 0.55);
      lastFootSin = sA;

      const amp = 0.25 + speedNorm * 0.42;
      if (rig.Leg_FL) rig.Leg_FL.rotation.x = Math.sin(stridePhase) * amp;
      if (rig.Leg_RL) rig.Leg_RL.rotation.x = Math.sin(stridePhase + 0.55) * amp;
      if (rig.Leg_FR) rig.Leg_FR.rotation.x = Math.sin(stridePhase + Math.PI) * amp;
      if (rig.Leg_RR) rig.Leg_RR.rotation.x = Math.sin(stridePhase + Math.PI + 0.55) * amp;
      ["Leg_FL_Shin", "Leg_FR_Shin", "Leg_RL_Shin", "Leg_RR_Shin"].forEach((s) => {
        if (rig[s]) rig[s].rotation.x = THREE.MathUtils.lerp(rig[s].rotation.x, 0.12 + Math.max(0, Math.sin(stridePhase)) * 0.18, 0.2);
      });
    } else if (!grounded) {
      ["Leg_FL", "Leg_FR"].forEach((k) => { if (rig[k]) rig[k].rotation.x = -0.55; });
      ["Leg_RL", "Leg_RR"].forEach((k) => { if (rig[k]) rig[k].rotation.x = 0.55; });
    } else {
      ["Leg_FL", "Leg_FR", "Leg_RL", "Leg_RR", "Leg_FL_Shin", "Leg_FR_Shin", "Leg_RL_Shin", "Leg_RR_Shin"].forEach((k) => {
        if (rig[k]) rig[k].rotation.x = THREE.MathUtils.lerp(rig[k].rotation.x, 0, 1 - Math.exp(-8 * dt));
      });
    }
  }

  // Neck, Jaw (Bellow / رغاء), Tail & Hanging Lantern sway!
  if (bellowTimer > 0) {
    bellowTimer = Math.max(0, bellowTimer - dt);
    const open = Math.sin((bellowTimer / 0.95) * Math.PI);
    if (rig.Jaw_Pivot) rig.Jaw_Pivot.rotation.x = open * 0.65;
    if (rig.Neck_Pivot) rig.Neck_Pivot.rotation.x = -open * 0.22;
  } else {
    if (rig.Jaw_Pivot) rig.Jaw_Pivot.rotation.x = THREE.MathUtils.lerp(rig.Jaw_Pivot.rotation.x, 0, 0.2);
    if (rig.Neck_Pivot) rig.Neck_Pivot.rotation.x = THREE.MathUtils.lerp(rig.Neck_Pivot.rotation.x, isSitting ? 0.14 : Math.sin(stridePhase) * speedNorm * 0.08, 0.15);
  }
  if (rig.Tail_Pivot) rig.Tail_Pivot.rotation.z = Math.sin(nowSec * 3.0) * 0.15;
  if (rig.Lantern_Pivot) {
    rig.Lantern_Pivot.rotation.z = Math.sin(nowSec * 3.6 + stridePhase * 0.5) * (0.12 + speedNorm * 0.28);
    rig.Lantern_Pivot.rotation.x = slopePitch * 0.6;
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const nowSec = performance.now() / 1000;

  updateDayNightAndStorm(dt);

  if (gameState === "menu" && camelRoot) {
    const a = nowSec * 0.35;
    posY = getTerrainHeight(0, 0);
    camelRoot.position.set(0, posY, 0);
    camera.position.set(Math.sin(a) * 8.5, posY + 4.4, Math.cos(a) * 8.5);
    camera.lookAt(0, posY + 1.8, 0);
    animateCamelRig(dt, 0, 0);
  }

  if (gameState === "playing" && camelRoot) {
    let inX = joyInput.x;
    let inY = joyInput.y;
    if (keys.left) inX -= 1;
    if (keys.right) inX += 1;
    if (keys.up) inY -= 1;
    if (keys.down) inY += 1;
    const mag = Math.min(1, Math.hypot(inX, inY));

    if (isSitting && mag > 0.35) {
      // Allow moving smoothly to stand back up naturally
      isSitting = false;
      btnSit.classList.remove("active");
      sitLabel.textContent = "جلوس";
    }

    const { hx, hz } = getTerrainSlope(posX, posZ);
    const topSpd = getTopSpeed();

    if (!isSitting) {
      heading -= inX * 2.15 * dt;
      const fwd = -inY;
      const desiredSpd = fwd * topSpd * Math.max(0.3, Math.abs(inY));
      const slopeFactor = Math.sin(heading) * -hx + Math.cos(heading) * -hz; // downhill > 0
      const gradeAdj = 1.0 + THREE.MathUtils.clamp(slopeFactor * 0.9, -0.35, 0.35);
      currentSpeed = THREE.MathUtils.lerp(currentSpeed, desiredSpd * gradeAdj, 1 - Math.exp(-5.8 * dt));
    } else {
      currentSpeed = THREE.MathUtils.lerp(currentSpeed, 0, 1 - Math.exp(-8.0 * dt));
    }

    const moveX = -Math.sin(heading) * currentSpeed;
    const moveZ = -Math.cos(heading) * currentSpeed;
    let nextX = THREE.MathUtils.clamp(posX + moveX * dt, -WORLD_HALF, WORLD_HALF);
    let nextZ = THREE.MathUtils.clamp(posZ + moveZ * dt, -WORLD_HALF, WORLD_HALF);

    // Jumpable Sandstone Rock Collisions (if grounded low!)
    for (const r of rocks) {
      const dx = nextX - r.x;
      const dz = nextZ - r.z;
      const dist = Math.hypot(dx, dz);
      if (dist < r.r && posY < getTerrainHeight(r.x, r.z) + 1.15) {
        const push = (r.r - dist) / (dist || 1);
        nextX += dx * push;
        nextZ += dz * push;
        currentSpeed *= 0.65;
      }
    }

    posX = nextX;
    posZ = nextZ;

    // Gravity & Ground / Fall damage
    const groundY = getTerrainHeight(posX, posZ);
    if (!grounded) {
      velY -= 20.0 * dt;
      posY += velY * dt;
      peakJumpY = Math.max(peakJumpY, posY);
      if (posY <= groundY) {
        const fallDrop = peakJumpY - groundY;
        posY = groundY;
        velY = 0;
        grounded = true;
        spawnSandDust(posX, posY, posZ, 10, "#e6c185", 2.8);
        if (fallDrop > 4.2) {
          const dmg = Math.min(25, Math.round((fallDrop - 3.5) * 6));
          hp = Math.max(0, hp - dmg);
          audio.playHurt();
          showToast(`سقوط قوي! -${dmg}% صحة`);
        }
      }
    } else {
      posY = groundY;
    }

    camelBody.position.set(posX, posY + 1.05, posZ);
    const slopePitch = Math.atan2(-(hx * -Math.sin(heading) + hz * -Math.cos(heading)), 1.0);
    camelRoot.position.set(posX, posY, posZ);
    camelRoot.rotation.set(grounded ? THREE.MathUtils.clamp(slopePitch, -0.35, 0.35) : 0, heading, 0);

    const speedNorm = Math.min(1, Math.abs(currentSpeed) / topSpd);
    animateCamelRig(dt, speedNorm, slopePitch);

    // Golden Sand Dust trails when running or sliding downhill
    if (grounded && speedNorm > 0.35) {
      sandDustAccum += dt * speedNorm * 20;
      while (sandDustAccum >= 1) {
        sandDustAccum -= 1;
        spawnSandDust(posX, posY, posZ, 1, "#e8c488", 1.2);
      }
    }

    // Treasure Chest pickups
    chests.forEach((c) => {
      if (c.collected) return;
      if (Math.hypot(c.x - posX, c.z - posZ) < 2.8) {
        c.collected = true;
        c.mesh.visible = false;
        const reward = Math.round(55 * getFareMult());
        save.coins += reward;
        persistSave();
        audio.playCoins();
        spawnSandDust(c.x, getTerrainHeight(c.x, c.z) + 0.6, c.z, 14, "#ffe08a", 3.2);
        showToast(`💎 كنز رملي! +${reward} عملة ذهبية!`, 2000);
      }
    });

    // Survival Indicators (4 linked meters!)
    const nearOasis = oases.some((o) => Math.hypot(o.x - posX, o.z - posZ) < o.radius);
    const nearTent = tents.some((t) => Math.hypot(t.x - posX, t.z - posZ) < t.radius);
    const nearShrub = shrubs.find((s) => Math.hypot(s.x - posX, s.z - posZ) < 4.5 && nowSec > s.cooldownUntil);

    const sunHeat = Math.sin(dayTime * Math.PI * 2) > 0.15 ? 1.25 : 0.72;
    const waterDrain = (0.85 + speedNorm * 1.45) * sunHeat / (1 + (save.lv.water || 0) * 0.25);
    const foodDrain = (0.58 + speedNorm * 0.95) / (1 + (save.lv.armor || 0) * 0.22);
    const restDrain = isSitting ? 0 : (0.7 + speedNorm * 1.6);

    water = Math.max(0, water - waterDrain * dt);
    food = Math.max(0, food - foodDrain * dt);
    rest = Math.max(0, rest - restDrain * dt);

    let prompt = "";
    if (activeTarget && activeTarget.kind === "pickup" && Math.hypot(activeTarget.x - posX, activeTarget.z - posZ) < 8.5) {
      prompt = "اضغط جلوس لإركاب الراكب 🐪";
    } else if (activeTarget && activeTarget.kind === "dropoff" && Math.hypot(activeTarget.x - posX, activeTarget.z - posZ) < 10.5) {
      prompt = "اضغط جلوس لإنزال الراكب وقبض الأجرة 🪙";
    } else if (nearOasis) {
      if (isSitting) {
        water = Math.min(getMaxWater(), water + 28 * dt);
        if (Math.random() < dt * 2.5) audio.playDrink();
        prompt = "💧 يشرب الجمل من الواحة...";
      } else prompt = "اضغط جلوس للشرب من الواحة 💧";
    } else if (nearShrub) {
      if (isSitting) {
        food = Math.min(100, food + 30 * dt);
        if (Math.random() < dt * 2.5) audio.playEat();
        prompt = "🌿 يأكل الجمل من الشجيرة...";
      } else prompt = "اضغط جلوس للأكل 🌿";
    } else if (nearTent) {
      if (isSitting) {
        rest = Math.min(100, rest + 32 * dt);
        prompt = stormActive ? "⛺ مأوى آمن من العاصفة! يستريح الجمل..." : "⛺ يستريح الجمل في الظل...";
      } else prompt = stormActive ? "⛺ اضغط جلوس للاحتماء من العاصفة!" : "اضغط جلوس للاستراحة في الظل ⛺";
    } else if (isSitting) {
      rest = Math.min(100, rest + 14 * dt);
    }

    contextPrompt.textContent = prompt;
    contextPrompt.classList.toggle("show", Boolean(prompt));

    // Health consequences (thirst, hunger, sandstorm exposure)
    let hpDelta = 0;
    if (water <= 0.5) hpDelta -= 4.5;
    if (food <= 0.5) hpDelta -= 3.2;
    if (stormActive && !nearTent) hpDelta -= 2.8 / (1 + (save.lv.armor || 0) * 0.35);
    if (water / getMaxWater() > 0.6 && food > 60 && rest > 55 && !stormActive) {
      hpDelta += 2.6; // Healthy camel recovers HP!
    }
    hp = THREE.MathUtils.clamp(hp + hpDelta * dt, 0, getMaxHp());

    if (hp <= 0) {
      gameState = "gameover";
      audio.playHurt();
      endTrips.textContent = String(save.trips);
      endCoins.textContent = Math.floor(save.coins).toLocaleString("en-US");
      gameoverOverlay.classList.remove("hidden");
    }

    // Active passenger waving & running toward camel when bellowed!
    if (activePassenger && activeTarget && activeTarget.kind === "pickup") {
      if (activePassenger.armR) {
        activePassenger.armR.rotation.z = Math.sin(nowSec * 6.5) * 0.45;
      }
      if (activePassenger.alerted) {
        const dx = posX - activePassenger.x;
        const dz = posZ - activePassenger.z;
        const d = Math.hypot(dx, dz);
        if (d > 4.5) {
          activePassenger.x += (dx / d) * 4.2 * dt;
          activePassenger.z += (dz / d) * 4.2 * dt;
          activePassenger.y = getTerrainHeight(activePassenger.x, activePassenger.z);
          activePassenger.mesh.position.set(activePassenger.x, activePassenger.y, activePassenger.z);
          activeTarget.x = activePassenger.x;
          activeTarget.z = activePassenger.z;
          beaconBeam.parentObj.position.set(activePassenger.x, activePassenger.y, activePassenger.z);
        }
      }
    }
    if (activeTarget && activeTarget.kind === "dropoff") activeTarget.timer += dt;

    if (beaconRing) beaconRing.rotation.z += dt * 1.8;

    // Smooth Trailing Chase Camera
    const camDist = isSitting ? 8.2 : 9.8 + speedNorm * 1.5;
    const camH = isSitting ? 3.8 : 4.9 + speedNorm * 0.6;
    const cxTarget = posX + Math.sin(heading) * camDist;
    const czTarget = posZ + Math.cos(heading) * camDist;
    const cyTarget = Math.max(getTerrainHeight(cxTarget, czTarget) + 1.8, posY + camH);
    camera.position.lerp(new THREE.Vector3(cxTarget, cyTarget, czTarget), 1 - Math.exp(-5.5 * dt));
    camera.lookAt(posX - Math.sin(heading) * 3.0, posY + 1.9, posZ - Math.cos(heading) * 3.0);

    updateHUD();
    drawMinimap();
  }

  // Update sand dust & sound wave FX
  for (let i = fxParticles.length - 1; i >= 0; i--) {
    const p = fxParticles[i];
    p.age += dt;
    if (p.age >= p.life) {
      fxGroup.remove(p.mesh);
      p.mesh.material.dispose();
      fxParticles.splice(i, 1);
      continue;
    }
    const pr = p.age / p.life;
    if (p.kind === "wave") {
      p.mesh.scale.setScalar(1 + pr * 18);
      p.mesh.material.opacity = (1 - pr) * p.startOp;
    } else {
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.multiplyScalar(1 + dt * 1.6);
      p.mesh.material.opacity = (1 - pr) * p.startOp;
    }
  }

  renderer.render(scene, camera);
}

boot();
animate();
