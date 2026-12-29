import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import * as CANNON from "cannon-es";
import { GameAudio } from "./audio.js";

const BEST_TIME_KEY = "aura_orb_best_time_v1";

// DOM references
const canvas = document.getElementById("game-canvas");
const gemsText = document.getElementById("gems-text");
const timerText = document.getElementById("timer-text");
const hudTimer = document.getElementById("hud-timer");
const toastEl = document.getElementById("toast");

const startOverlay = document.getElementById("start-overlay");
const endOverlay = document.getElementById("end-overlay");
const loadTrack = document.getElementById("load-track");
const loadFill = document.getElementById("load-fill");
const btnPlay = document.getElementById("btn-play");
const btnReplay = document.getElementById("btn-replay");
const btnRestart = document.getElementById("btn-restart");
const btnMute = document.getElementById("btn-mute");
const iconSoundOn = document.getElementById("icon-sound-on");
const iconSoundOff = document.getElementById("icon-sound-off");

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
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// Scene & Studio Fog
const scene = new THREE.Scene();
scene.background = new THREE.Color("#07090e");
scene.fog = new THREE.FogExp2("#07090e", 0.017);

// Build rich studio HDRI-like PMREM environment (RoomEnvironment + cyan & warm gold rim panels!)
const pmrem = new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();
const envScene = new RoomEnvironment();
const addEnvPanel = (pos, size, color, intensity) => {
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
  mesh.position.set(...pos);
  envScene.add(mesh);
};
addEnvPanel([-12, 8, 2], [0.5, 6, 18], "#38bdf8", 4.5);   // cool cyan reflection ribbon
addEnvPanel([12, 8, -2], [0.5, 6, 18], "#f5b041", 4.2);   // warm gold reflection ribbon
addEnvPanel([0, 14, 0], [16, 0.5, 16], "#fff5e6", 2.8);   // overhead softbox
scene.environment = pmrem.fromScene(envScene, 0.04).texture;
envScene.traverse((o) => {
  if (o.geometry) o.geometry.dispose();
  if (o.material) o.material.dispose();
});
pmrem.dispose();

// Camera
const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.1, 160);
camera.position.set(0, 7.5, 20.5);

// Studio Lights + Real-Time Soft Shadows
const hemi = new THREE.HemisphereLight("#c9e4ff", "#261d14", 0.58);
scene.add(hemi);

const dirKey = new THREE.DirectionalLight("#fff1dc", 2.4);
dirKey.position.set(-10, 18, 12);
dirKey.castShadow = true;
dirKey.shadow.mapSize.set(2048, 2048);
dirKey.shadow.camera.near = 2;
dirKey.shadow.camera.far = 65;
dirKey.shadow.camera.left = -16;
dirKey.shadow.camera.right = 16;
dirKey.shadow.camera.top = 20;
dirKey.shadow.camera.bottom = -20;
dirKey.shadow.bias = -0.0005;
dirKey.shadow.normalBias = 0.03;
scene.add(dirKey);

const rimCyan = new THREE.DirectionalLight("#3ec5ff", 1.35);
rimCyan.position.set(-14, 8, -10);
scene.add(rimCyan);

const rimGold = new THREE.DirectionalLight("#ffaf40", 1.15);
rimGold.position.set(14, 9, -8);
scene.add(rimGold);

// Subtle distant floating starlight / dust ring backdrop for depth
{
  const starGeo = new THREE.BufferGeometry();
  const count = 260;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 80;
    pos[i * 3 + 1] = -2 + Math.random() * 28;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 80;
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const starMat = new THREE.PointsMaterial({
    color: "#9fd8ff",
    size: 0.14,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  scene.add(new THREE.Points(starGeo, starMat));
}

// Game State
let levelData = null;
let physicsWorld = null;
let playerBody = null;
let playerMesh = null;
let playerRadius = 0.5;
let gems = [];
let particles = [];
let goalBeacon = null;
let goalLight = null;
let goalRing = null;

let gameState = "loading"; // loading | menu | playing | won | lost
let timeLeft = 65;
let lastTickSec = 10;
let collectedCount = 0;
let grounded = false;
let lastGroundedAt = -10;
let jumpBufferAt = -10;
let toastTimeout = null;
let orbitAngle = 0;

// Input State
const joyInput = { x: 0, y: 0, active: false, pointerId: null };
const keys = { w: false, a: false, s: false, d: false, up: false, down: false, left: false, right: false };

function showToast(msg, duration = 2200) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toastEl.classList.remove("show"), duration);
}

// Particle burst on gem collection
const particleGeo = new THREE.OctahedronGeometry(0.11, 0);
function spawnBurst(pos, colorHex = "#4cc4ff", count = 16) {
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(particleGeo, mat);
    mesh.position.copy(pos);
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.8 + Math.random() * 4.2;
    scene.add(mesh);
    particles.push({
      mesh,
      vel: new THREE.Vector3(Math.cos(angle) * speed, 2.5 + Math.random() * 4.5, Math.sin(angle) * speed),
      life: 0.55 + Math.random() * 0.35,
      age: 0,
    });
  }
}

// Build Floating Luminous Collectible Gems
function createGems() {
  gems.forEach((g) => {
    scene.remove(g.group);
  });
  gems = [];

  const gemGeo = new THREE.OctahedronGeometry(0.42, 0);
  const ringGeo = new THREE.TorusGeometry(0.58, 0.025, 10, 32);

  levelData.gems.forEach((gp, idx) => {
    const isGold = idx >= levelData.gems.length - 3;
    const color = isGold ? "#ffbf47" : "#35caff";
    const group = new THREE.Group();
    group.position.set(gp[0], gp[1], gp[2]);

    const gemMat = new THREE.MeshPhysicalMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.55,
      metalness: 0.22,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      ior: 1.8,
      transparent: true,
      opacity: 0.9,
      envMapIntensity: 1.8,
    });
    const gemMesh = new THREE.Mesh(gemGeo, gemMat);
    gemMesh.scale.set(0.85, 1.32, 0.85);
    gemMesh.castShadow = true;
    group.add(gemMesh);

    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.55,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2;
    group.add(ringMesh);

    const light = new THREE.PointLight(color, 1.8, 5.5, 2);
    group.add(light);

    scene.add(group);
    gems.push({
      group,
      gemMesh,
      ringMesh,
      baseY: gp[1],
      phase: idx * 0.7,
      collected: false,
      color,
    });
  });
}

// Goal Portal Energy Ring & Light
function createGoalPortal() {
  if (goalBeacon) scene.remove(goalBeacon);
  const [gx, gy, gz] = levelData.goal.position;
  goalBeacon = new THREE.Group();
  goalBeacon.position.set(gx, gy, gz);

  const ringGeo = new THREE.TorusGeometry(1.18, 0.075, 16, 48);
  const ringMat = new THREE.MeshStandardMaterial({
    color: "#dfb568",
    emissive: "#dfb568",
    emissiveIntensity: 0.85,
    metalness: 1.0,
    roughness: 0.15,
  });
  goalRing = new THREE.Mesh(ringGeo, ringMat);
  goalRing.position.y = 0.72;
  goalBeacon.add(goalRing);

  goalLight = new THREE.PointLight("#dfb568", 2.5, 9, 1.8);
  goalLight.position.y = 0.8;
  goalBeacon.add(goalLight);

  scene.add(goalBeacon);
}

// Physics Setup (exact parity with Blender assets/level_data.json!)
function initPhysics() {
  physicsWorld = new CANNON.World({
    gravity: new CANNON.Vec3(0, -19.5, 0),
  });
  physicsWorld.broadphase = new CANNON.SAPBroadphase(physicsWorld);
  physicsWorld.allowSleep = false;

  const matBall = new CANNON.Material("player");
  const mats = {
    marble: new CANNON.Material("marble"),
    wood: new CANNON.Material("wood"),
    glass: new CANNON.Material("glass"),
    metal: new CANNON.Material("metal"),
  };

  physicsWorld.addContactMaterial(new CANNON.ContactMaterial(matBall, mats.marble, { friction: 0.38, restitution: 0.25 }));
  physicsWorld.addContactMaterial(new CANNON.ContactMaterial(matBall, mats.wood, { friction: 0.48, restitution: 0.28 }));
  physicsWorld.addContactMaterial(new CANNON.ContactMaterial(matBall, mats.glass, { friction: 0.16, restitution: 0.56 }));
  physicsWorld.addContactMaterial(new CANNON.ContactMaterial(matBall, mats.metal, { friction: 0.28, restitution: 0.48 }));

  playerRadius = levelData.playerRadius || 0.5;
  playerBody = new CANNON.Body({
    mass: 1.4,
    shape: new CANNON.Sphere(playerRadius),
    material: matBall,
    position: new CANNON.Vec3(...levelData.spawn),
    linearDamping: 0.16,
    angularDamping: 0.22,
  });
  physicsWorld.addBody(playerBody);

  // Colliders exported straight from Blender (exact Three.js Y-up coords & quaternions!)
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

  // Track grounded state + material-specific collision sound!
  playerBody.addEventListener("collide", (e) => {
    const impactVel = Math.abs(e.contact.getImpactVelocityAlongNormal());
    const matType = e.body.userData?.materialType || "metal";
    if (impactVel > 1.35) {
      audio.playImpact(matType, impactVel);
      if (impactVel > 4.2 && navigator.vibrate) {
        navigator.vibrate(Math.min(28, Math.round(impactVel * 3)));
      }
    }
    // Check contact normal pointing upward (ball standing on top of surface!)
    const ni = e.contact.ni;
    // Cannon contact normal points away from body A (bi). Align upward relative to player.
    const upY = e.contact.bi === playerBody ? -ni.y : ni.y;
    if (upY > 0.42) {
      grounded = true;
      lastGroundedAt = performance.now() / 1000;
    }
  });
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
  if (!goalRing || !goalLight) return;
  const unlocked = collectedCount >= levelData.gems.length;
  const col = unlocked ? "#35ffb2" : "#dfb568";
  goalRing.material.color.set(col);
  goalRing.material.emissive.set(col);
  goalRing.material.emissiveIntensity = unlocked ? 2.4 : 0.75;
  goalLight.color.set(col);
  goalLight.intensity = unlocked ? 5.2 : 2.2;
}

function updateHUD() {
  const total = levelData ? levelData.gems.length : 12;
  gemsText.textContent = `${collectedCount} / ${total}`;
  timerText.textContent = `${Math.max(0, timeLeft).toFixed(1)}s`;
  hudTimer.classList.toggle("timer-low", timeLeft <= 10 && gameState === "playing");
}

function startGame() {
  audio.unlock();
  resetPlayer(false);
  gameState = "playing";
  startOverlay.classList.add("hidden");
  endOverlay.classList.add("hidden");
  showToast("اجمع الجواهر الـ 12 ثم اعبر البوابة!");
}

function finishGame(won) {
  gameState = won ? "won" : "lost";
  audio.updateRoll(0, false);

  const total = levelData.gems.length;
  const elapsed = Math.max(0, (levelData.timeLimitSeconds || 65) - timeLeft);
  const score = won
    ? Math.round(collectedCount * 100 + timeLeft * 35)
    : collectedCount * 100;

  let best = parseFloat(localStorage.getItem(BEST_TIME_KEY) || "0");
  if (won && (!best || elapsed < best)) {
    best = elapsed;
    localStorage.setItem(BEST_TIME_KEY, best.toFixed(2));
  }

  if (won) {
    audio.playWin();
    if (navigator.vibrate) navigator.vibrate([25, 40, 60]);
    endKicker.textContent = "VICTORY";
    endTitle.textContent = "أحسنت! فوز رائع";
    endSubtitle.textContent = `أكملت السباق وجمعت كل الجواهر خلال ${elapsed.toFixed(1)} ثانية.`;
  } else {
    audio.playLose();
    endKicker.textContent = "TIME UP";
    endTitle.textContent = "انتهى الوقت";
    endSubtitle.textContent = "حاول مجددًا وحقق زمنًا أسرع عبر المنحدر الخشبي!";
  }

  endGems.textContent = `${collectedCount} / ${total}`;
  endTime.textContent = `${Math.max(0, timeLeft).toFixed(1)}s`;
  endBest.textContent = best ? `${best.toFixed(1)}s` : "—";
  endScore.textContent = score.toLocaleString("en-US");
  endOverlay.classList.remove("hidden");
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
  const norm = dist / maxJoyRadius;
  if (norm < 0.08) {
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

// Jump Button
jumpBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  jumpBtn.classList.add("pressed");
  tryJump();
});
const releaseJump = () => jumpBtn.classList.remove("pressed");
jumpBtn.addEventListener("pointerup", releaseJump);
jumpBtn.addEventListener("pointercancel", releaseJump);
jumpBtn.addEventListener("pointerleave", releaseJump);

// Desktop Keyboard Controls
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === "w" || k === "arrowup") keys.up = true;
  if (k === "s" || k === "arrowdown") keys.down = true;
  if (k === "a" || k === "arrowleft") keys.left = true;
  if (k === "d" || k === "arrowright") keys.right = true;
  if (k === " ") {
    e.preventDefault();
    if (gameState === "menu") startGame();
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

// UI Buttons
btnPlay.addEventListener("click", startGame);
btnReplay.addEventListener("click", startGame);
btnRestart.addEventListener("click", () => {
  audio.unlock();
  if (gameState === "playing" || gameState === "won" || gameState === "lost") {
    startGame();
  }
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
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Load Blender Assets & Initialize Game
async function loadAssets() {
  try {
    loadFill.style.width = "20%";
    const resp = await fetch("assets/level_data.json");
    if (!resp.ok) throw new Error(`HTTP ${resp.status} loading level_data.json`);
    levelData = await resp.json();
    loadFill.style.width = "40%";

    const loader = new GLTFLoader();
    const [arenaGltf, sphereGltf] = await Promise.all([
      loader.loadAsync("assets/arena_level.glb"),
      loader.loadAsync("assets/player_sphere.glb"),
    ]);
    loadFill.style.width = "85%";

    // Arena setup: crisp shadows & real physical glass transparency!
    const arenaRoot = arenaGltf.scene;
    arenaRoot.traverse((obj) => {
      if (!obj.isMesh) return;
      const matName = obj.material?.name || "";
      if (matName.includes("Glass") || obj.name.includes("Glass")) {
        obj.material = new THREE.MeshPhysicalMaterial({
          color: "#a7e6f8",
          metalness: 0.08,
          roughness: 0.06,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          reflectivity: 0.95,
          ior: 1.5,
          envMapIntensity: 1.85,
          transparent: true,
          opacity: 0.3,
          depthWrite: false,
        });
        obj.castShadow = false;
        obj.receiveShadow = true;
      } else {
        obj.castShadow = !obj.name.includes("Floor") && !obj.name.includes("LED");
        obj.receiveShadow = true;
        if (obj.material && "envMapIntensity" in obj.material) {
          obj.material.envMapIntensity = matName.includes("Chrome") || matName.includes("Gold") ? 1.55 : 1.0;
        }
      }
    });
    scene.add(arenaRoot);

    // Player Sphere setup
    playerMesh = sphereGltf.scene;
    playerMesh.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (obj.material && "envMapIntensity" in obj.material) {
        obj.material.envMapIntensity = 1.65;
      }
    });
    playerMesh.position.set(...levelData.spawn);
    scene.add(playerMesh);

    initPhysics();
    createGems();
    createGoalPortal();
    updatePortalVisuals();
    updateHUD();

    loadFill.style.width = "100%";
    loadTrack.style.display = "none";
    btnPlay.disabled = false;
    btnPlay.textContent = "إلعب الآن";
    gameState = "menu";

    // Expose read-only verification hook for testing
    window.__AURA_ORB__ = {
      getState: () => ({
        gameState,
        collectedCount,
        totalGems: levelData.gems.length,
        timeLeft,
        pos: playerBody ? [playerBody.position.x, playerBody.position.y, playerBody.position.z] : null,
      }),
    };
  } catch (err) {
    console.error("Failed to load game assets:", err);
    btnPlay.textContent = "تعذّر التحميل — افتح عبر HTTP";
    showToast("تأكد من تشغيل اللعبة عبر خادم HTTP أو GitHub Pages", 5000);
  }
}

// Register PWA Service Worker
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("game/sw.js", { updateViaCache: "none" })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  });
}

// Main Loop
const clock = new THREE.Clock();
let accumulator = 0;
const FIXED_DT = 1 / 60;
const tmpForward = new THREE.Vector3();
const tmpRight = new THREE.Vector3();
const camTarget = new THREE.Vector3();
const camDesired = new THREE.Vector3();
const camLookAt = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const nowSec = performance.now() / 1000;

  if (gameState === "menu" && levelData) {
    orbitAngle += dt * 0.28;
    const rad = 18.5;
    camera.position.set(Math.sin(orbitAngle) * rad, 8.8 + Math.sin(orbitAngle * 1.4) * 1.1, Math.cos(orbitAngle) * rad * 0.92);
    camera.lookAt(0, 1.0, -1.5);
  }

  if (gameState === "playing" && physicsWorld && playerBody) {
    // Gather unified input (touch joystick + keyboard)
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

    // Apply movement along camera forward/right horizontal vectors
    camera.getWorldDirection(tmpForward);
    tmpForward.y = 0;
    if (tmpForward.lengthSq() < 1e-4) tmpForward.set(0, 0, -1);
    tmpForward.normalize();
    tmpRight.crossVectors(tmpForward, THREE.Object3D.DEFAULT_UP).normalize();

    const accel = 26.0;
    const fx = (tmpRight.x * inX + tmpForward.x * -inY) * accel;
    const fz = (tmpRight.z * inX + tmpForward.z * -inY) * accel;
    playerBody.applyForce(new CANNON.Vec3(fx, 0, fz), playerBody.position);

    // Responsive jump (coyote time 150ms + jump buffer 140ms)
    const canJump = grounded || nowSec - lastGroundedAt <= 0.15;
    const wantsJump = nowSec - jumpBufferAt <= 0.14;
    if (canJump && wantsJump) {
      playerBody.velocity.y = Math.max(playerBody.velocity.y, 0) + 9.2;
      grounded = false;
      lastGroundedAt = -10;
      jumpBufferAt = -10;
      audio.playJump();
      if (navigator.vibrate) navigator.vibrate(14);
    }

    // Fixed-step physics update
    grounded = false;
    accumulator += dt;
    while (accumulator >= FIXED_DT) {
      physicsWorld.step(FIXED_DT);
      accumulator -= FIXED_DT;
    }

    // Gentle speed cap for tight mobile control
    const hSpeed = Math.hypot(playerBody.velocity.x, playerBody.velocity.z);
    const maxSpeed = 13.5;
    if (hSpeed > maxSpeed) {
      const s = maxSpeed / hSpeed;
      playerBody.velocity.x *= s;
      playerBody.velocity.z *= s;
    }
    audio.updateRoll(hSpeed, nowSec - lastGroundedAt < 0.1);

    // Sync player mesh
    playerMesh.position.copy(playerBody.position);
    playerMesh.quaternion.copy(playerBody.quaternion);

    // Fall safety reset
    if (playerBody.position.y < (levelData.fallResetY ?? -6)) {
      resetPlayer(true);
      showToast("عدت إلى نقطة البداية!");
    }

    // Gem pickup check
    for (const g of gems) {
      if (g.collected) continue;
      if (playerMesh.position.distanceTo(g.group.position) < 1.18) {
        g.collected = true;
        g.group.visible = false;
        collectedCount++;
        audio.playGem(collectedCount - 1);
        spawnBurst(g.group.position, g.color, 18);
        if (navigator.vibrate) navigator.vibrate(18);
        updatePortalVisuals();
        updateHUD();
        if (collectedCount === levelData.gems.length) {
          showToast("اكتملت الجواهر! اعبر البوابة الخضراء!", 3000);
        }
      }
    }

    // Goal check
    const goalPos = new THREE.Vector3(...levelData.goal.position);
    const distGoal = Math.hypot(playerMesh.position.x - goalPos.x, playerMesh.position.z - goalPos.z);
    const dyGoal = Math.abs(playerMesh.position.y - goalPos.y);
    if (distGoal < levelData.goal.radius && dyGoal < 2.1) {
      if (collectedCount >= levelData.gems.length) {
        finishGame(true);
      } else if (nowSec % 3 < dt) {
        const rem = levelData.gems.length - collectedCount;
        showToast(`اجمع ${rem} جوهرة إضافية لفتح البوابة!`);
      }
    }

    // Timer
    timeLeft = Math.max(0, timeLeft - dt);
    if (timeLeft <= 10 && Math.ceil(timeLeft) < lastTickSec && timeLeft > 0) {
      lastTickSec = Math.ceil(timeLeft);
      audio.playTick();
    }
    updateHUD();
    if (timeLeft <= 0) {
      finishGame(false);
    }

    // Smooth chase camera angled forward down the arena (-Z is forward toward goal!)
    camTarget.copy(playerMesh.position);
    camDesired.set(
      camTarget.x * 0.65,
      camTarget.y + 4.9,
      camTarget.z + 8.4
    );
    camera.position.lerp(camDesired, 1 - Math.exp(-5.8 * dt));
    camLookAt.set(camTarget.x * 0.85, camTarget.y + 0.55, camTarget.z - 2.8);
    camera.lookAt(camLookAt);
  }

  // Animate gems & portal ring in all visible states
  for (const g of gems) {
    if (g.collected) continue;
    g.gemMesh.rotation.y += dt * 1.9;
    g.ringMesh.rotation.z += dt * 1.3;
    g.group.position.y = g.baseY + Math.sin(nowSec * 2.6 + g.phase) * 0.16;
  }
  if (goalRing) {
    goalRing.rotation.z += dt * (collectedCount >= (levelData?.gems.length || 12) ? 2.6 : 0.7);
  }

  // Animate pickup particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) {
      scene.remove(p.mesh);
      p.mesh.material.dispose();
      particles.splice(i, 1);
      continue;
    }
    p.vel.y -= 11.5 * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    p.mesh.rotation.x += dt * 6;
    p.mesh.rotation.y += dt * 5;
    p.mesh.material.opacity = 1 - p.age / p.life;
  }

  renderer.render(scene, camera);
}

loadAssets();
animate();
