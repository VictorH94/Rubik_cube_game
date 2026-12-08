// =====================================================================
// RUBIK'S CUBE 3D - script.js (VERSION FINALE - GESTES AMÉLIORÉS)
// =====================================================================
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

// =====================================================================
// CONSTANTES
// =====================================================================
const COLORS = {
  white: 0xffffff,
  yellow: 0xffd500,
  red: 0xc41e3a,
  orange: 0xff5800,
  blue: 0x0051ba,
  green: 0x009e60,
};

const CUBIE_SIZE = 0.95;
const CUBIE_GAP = 0.05;
const STEP = CUBIE_SIZE + CUBIE_GAP;
const ANIMATION_DURATION = 250;
const DRAG_THRESHOLD = 4; // Seuil abaissé pour plus de réactivité

const FACE_AXIS = {
  U: { axis: "y", value: 1, sign: -1 },
  D: { axis: "y", value: -1, sign: 1 },
  R: { axis: "x", value: 1, sign: -1 },
  L: { axis: "x", value: -1, sign: 1 },
  F: { axis: "z", value: 1, sign: -1 },
  B: { axis: "z", value: -1, sign: 1 },
};
const AXIS_VEC = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
};

// =====================================================================
// GLOBALS
// =====================================================================
let scene, camera, renderer, controls;
let rubiksCubeGroup,
  cubies = [];
let isAnimating = false,
  moveQueue = [];
let isSolving = false,
  solveQueue = [],
  solvePaused = false;

let timer = 0,
  timerInterval = null,
  isTimerRunning = false,
  lastTick = 0;
let moveCount = 0,
  gameActive = false,
  isScrambled = false;
let scrambleMoves = [],
  moveHistory = [];

const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let dragStart = null;
let isDragging = false;

let bestTime = localStorage.getItem("rubiksBestTime")
  ? parseFloat(localStorage.getItem("rubiksBestTime"))
  : null;
let gamesPlayed = parseInt(localStorage.getItem("rubiksGamesPlayed")) || 0;
let cubesSolved = parseInt(localStorage.getItem("rubiksCubesSolved")) || 0;

let timerEl,
  moveCounterEl,
  bestTimeEl,
  gamesPlayedEl,
  cubesSolvedEl,
  progressBarEl,
  progressTextEl;

// =====================================================================
// INIT
// =====================================================================
function init() {
  timerEl = document.getElementById("timer");
  moveCounterEl = document.getElementById("move-counter");
  bestTimeEl = document.getElementById("best-time");
  gamesPlayedEl = document.getElementById("games-played");
  cubesSolvedEl = document.getElementById("cubes-solved");
  progressBarEl = document.getElementById("progress-bar");
  progressTextEl = document.getElementById("progress-text");

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0a1a);

  camera = new THREE.PerspectiveCamera(
    45,
    window.innerWidth / window.innerHeight,
    0.1,
    1000,
  );
  camera.position.set(5, 5, 5);
  camera.lookAt(0, 0, 0);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.getElementById("game-container").appendChild(renderer.domElement);

  // Configuration des contrôles de la caméra
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.rotateSpeed = 0.8;
  controls.enableZoom = true;
  controls.zoomSpeed = 1.2;
  controls.enablePan = false;
  controls.minDistance = 6;
  controls.maxDistance = 15;
  controls.target.set(0, 0, 0);

  // Clic gauche (ou 1 doigt) = rotation des faces
  // Clic droit (ou 2 doigts) = rotation de la caméra
  controls.mouseButtons = {
    LEFT: null,
    MIDDLE: THREE.MOUSE.DOLLY,
    RIGHT: THREE.MOUSE.ROTATE,
  };
  controls.touches = {
    ONE: null,
    TWO: THREE.TOUCH.DOLLY_ROTATE,
  };

  scene.add(new THREE.AmbientLight(0xffffff, 0.9));
  const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
  dirLight.position.set(5, 10, 7);
  scene.add(dirLight);
  const dirLight2 = new THREE.DirectionalLight(0xffffff, 0.6);
  dirLight2.position.set(-5, -5, -7);
  scene.add(dirLight2);

  createCube();

  window.addEventListener("resize", onWindowResize);
  setupInput();
  setupButtons();
  updateUI();
  updateProgress();

  animate();
}

// =====================================================================
// CRÉATION DU CUBE
// =====================================================================
function createCube() {
  rubiksCubeGroup = new THREE.Group();
  scene.add(rubiksCubeGroup);
  cubies = [];

  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a0a,
    roughness: 0.9,
  });
  const makeMat = (color) =>
    new THREE.MeshStandardMaterial({
      color: color,
      roughness: 0.35,
      metalness: 0.15,
      emissive: color,
      emissiveIntensity: 0.08,
    });

  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        const mats = [
          x === 1 ? makeMat(COLORS.blue) : blackMat,
          x === -1 ? makeMat(COLORS.green) : blackMat,
          y === 1 ? makeMat(COLORS.white) : blackMat,
          y === -1 ? makeMat(COLORS.yellow) : blackMat,
          z === 1 ? makeMat(COLORS.red) : blackMat,
          z === -1 ? makeMat(COLORS.orange) : blackMat,
        ];

        const geo = new THREE.BoxGeometry(CUBIE_SIZE, CUBIE_SIZE, CUBIE_SIZE);
        const cubie = new THREE.Mesh(geo, mats);
        cubie.position.set(x * STEP, y * STEP, z * STEP);

        const edges = new THREE.EdgesGeometry(geo);
        const line = new THREE.LineSegments(
          edges,
          new THREE.LineBasicMaterial({ color: 0x000000 }),
        );
        cubie.add(line);

        cubie.castShadow = true;
        cubie.receiveShadow = true;
        cubie.frustumCulled = false;

        cubie.userData = {
          gx: x,
          gy: y,
          gz: z,
          homeX: x,
          homeY: y,
          homeZ: z,
        };

        rubiksCubeGroup.add(cubie);
        cubies.push(cubie);
      }
    }
  }
}

// =====================================================================
// ROTATION
// =====================================================================
function rotateFace(face, direction, animate = true) {
  if (isAnimating && animate) {
    moveQueue.push({ face, direction, animate });
    return;
  }

  const info = FACE_AXIS[face];
  if (!info) return;

  const axisKey = "g" + info.axis;
  const selected = cubies.filter((c) => c.userData[axisKey] === info.value);
  if (selected.length === 0) return;

  const axisVec = AXIS_VEC[info.axis];
  const totalAngle = (Math.PI / 2) * info.sign * direction;

  updateLogicalPositions(selected, info.axis, direction * info.sign);

  if (!animate) {
    const rotMat = new THREE.Matrix4().makeRotationAxis(axisVec, totalAngle);
    selected.forEach((c) => {
      c.position.applyMatrix4(rotMat);
      c.quaternion.premultiply(
        new THREE.Quaternion().setFromAxisAngle(axisVec, totalAngle),
      );
    });
    return;
  }

  isAnimating = true;

  const pivotGroup = new THREE.Group();
  rubiksCubeGroup.add(pivotGroup);
  selected.forEach((c) => pivotGroup.attach(c));

  const startTime = performance.now();

  function step_anim(time) {
    const t = Math.min((time - startTime) / ANIMATION_DURATION, 1);
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

    pivotGroup.setRotationFromAxisAngle(axisVec, totalAngle * e);

    if (t < 1) {
      requestAnimationFrame(step_anim);
    } else {
      pivotGroup.setRotationFromAxisAngle(axisVec, totalAngle);
      pivotGroup.updateMatrixWorld(true);

      selected.forEach((c) => rubiksCubeGroup.attach(c));
      rubiksCubeGroup.remove(pivotGroup);

      selected.forEach((c) => {
        c.position.x = Math.round(c.position.x / STEP) * STEP;
        c.position.y = Math.round(c.position.y / STEP) * STEP;
        c.position.z = Math.round(c.position.z / STEP) * STEP;
      });

      isAnimating = false;

      if (gameActive && isScrambled && !isSolving) {
        moveCount++;
        moveCounterEl.textContent = moveCount;
        moveHistory.push({ face, direction });
        if (!isTimerRunning) startTimer();
      }

      updateProgress();
      checkWinCondition();

      if (moveQueue.length > 0) {
        const next = moveQueue.shift();
        rotateFace(next.face, next.direction, next.animate);
      }
    }
  }
  requestAnimationFrame(step_anim);
}

function updateLogicalPositions(cubiesList, axis, angleSign) {
  const s = Math.sign(angleSign);
  for (const c of cubiesList) {
    const u = c.userData;
    let { gx, gy, gz } = u;
    if (axis === "x") {
      const ny = -s * gz;
      const nz = s * gy;
      u.gy = ny;
      u.gz = nz;
    } else if (axis === "y") {
      const nx = s * gz;
      const nz = -s * gx;
      u.gx = nx;
      u.gz = nz;
    } else if (axis === "z") {
      const nx = -s * gy;
      const ny = s * gx;
      u.gx = nx;
      u.gy = ny;
    }
  }
}

// =====================================================================
// MÉLANGE
// =====================================================================
function scramble() {
  if (isAnimating || isSolving) return;

  resetTimer();
  moveCount = 0;
  moveCounterEl.textContent = "0";
  moveHistory = [];

  gameActive = true;
  isScrambled = true;
  isTimerRunning = false;

  const faces = ["U", "D", "R", "L", "F", "B"];
  const moves = [];
  let last = "";
  for (let i = 0; i < 25; i++) {
    let f;
    do {
      f = faces[Math.floor(Math.random() * faces.length)];
    } while (f === last);
    last = f;
    moves.push({ face: f, direction: Math.random() > 0.5 ? 1 : -1 });
  }
  scrambleMoves = [...moves];

  let i = 0;
  function next() {
    if (i < moves.length) {
      rotateFace(moves[i].face, moves[i].direction, true);
      i++;
      const check = setInterval(() => {
        if (!isAnimating) {
          clearInterval(check);
          setTimeout(next, 20);
        }
      }, 30);
    } else {
      updateProgress();
    }
  }
  next();
}

// =====================================================================
// RÉSOLUTION
// =====================================================================
function solve() {
  if (isAnimating || isSolving) return;

  let movesToReverse = [];

  if (scrambleMoves.length > 0) {
    movesToReverse = scrambleMoves;
  } else if (moveHistory.length > 0) {
    movesToReverse = moveHistory;
  } else {
    alert("Aucun mouvement à annuler. Mélangez le cube d'abord !");
    return;
  }

  isSolving = true;
  solvePaused = false;
  solveQueue = [];

  for (let i = movesToReverse.length - 1; i >= 0; i--) {
    solveQueue.push({
      face: movesToReverse[i].face,
      direction: -movesToReverse[i].direction,
    });
  }

  let i = 0;
  function next() {
    if (solvePaused) {
      isSolving = false;
      return;
    }
    if (i < solveQueue.length) {
      rotateFace(solveQueue[i].face, solveQueue[i].direction, true);
      i++;
      const check = setInterval(() => {
        if (!isAnimating) {
          clearInterval(check);
          setTimeout(next, 20);
        }
      }, 30);
    } else {
      isSolving = false;
      scrambleMoves = [];
      moveHistory = [];
      if (checkSolved()) onCubeSolved();
    }
  }
  next();
}

// =====================================================================
// ÉTAT / WIN
// =====================================================================
function checkSolved() {
  for (const c of cubies) {
    const u = c.userData;
    if (u.gx !== u.homeX || u.gy !== u.homeY || u.gz !== u.homeZ) return false;
  }
  return true;
}

function checkWinCondition() {
  if (isScrambled && gameActive && moveCount > 0 && timer > 0) {
    if (checkSolved()) {
      onCubeSolved();
    }
  }
}

function onCubeSolved() {
  if (!gameActive) return;

  stopTimer();
  isScrambled = false;
  gameActive = false;

  cubesSolved++;
  localStorage.setItem("rubiksCubesSolved", cubesSolved);
  cubesSolvedEl.textContent = cubesSolved;

  if (timer > 0 && (bestTime === null || timer < bestTime)) {
    bestTime = timer;
    localStorage.setItem("rubiksBestTime", bestTime);
    bestTimeEl.textContent = formatTime(bestTime);
  }
  updateProgress();
  setTimeout(
    () =>
      alert(`Félicitations ! ${formatTime(timer)} · ${moveCount} mouvements`),
    300,
  );
}

// =====================================================================
// CHRONO & UI
// =====================================================================
function startTimer() {
  if (isTimerRunning) return;
  isTimerRunning = true;
  lastTick = performance.now();
  timerInterval = setInterval(() => {
    timer += performance.now() - lastTick;
    lastTick = performance.now();
    timerEl.textContent = formatTime(timer);
  }, 10);
}
function stopTimer() {
  isTimerRunning = false;
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}
function resetTimer() {
  stopTimer();
  timer = 0;
  timerEl.textContent = "00:00.00";
}
function formatTime(ms) {
  const cs = Math.floor(ms / 10) % 100;
  const s = Math.floor(ms / 1000) % 60;
  const m = Math.floor(ms / 60000);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function updateProgress() {
  let ok = 0;
  for (const c of cubies) {
    const u = c.userData;
    if (u.gx === u.homeX && u.gy === u.homeY && u.gz === u.homeZ) ok++;
  }
  const pct = Math.round((ok / cubies.length) * 100);
  progressBarEl.style.width = pct + "%";
  progressTextEl.textContent = pct + "%";
}

function updateUI() {
  timerEl.textContent = formatTime(timer);
  moveCounterEl.textContent = moveCount;
  bestTimeEl.textContent = bestTime ? formatTime(bestTime) : "--:--.--";
  gamesPlayedEl.textContent = gamesPlayed;
  cubesSolvedEl.textContent = cubesSolved;
}

// =====================================================================
// BOUTONS
// =====================================================================
function setupButtons() {
  document.getElementById("btn-scramble").addEventListener("click", () => {
    gamesPlayed++;
    localStorage.setItem("rubiksGamesPlayed", gamesPlayed);
    gamesPlayedEl.textContent = gamesPlayed;
    scramble();
  });

  document.getElementById("btn-solve").addEventListener("click", solve);

  document.getElementById("btn-reset").addEventListener("click", () => {
    if (isAnimating || isSolving) return;
    resetCubeToInitial();
  });

  document.getElementById("btn-undo").addEventListener("click", () => {
    if (isAnimating || isSolving || moveHistory.length === 0) return;
    const last = moveHistory.pop();
    gameActive = false;
    rotateFace(last.face, -last.direction, true);
    setTimeout(() => {
      gameActive = true;
    }, ANIMATION_DURATION + 60);
  });

  document.getElementById("btn-pause").addEventListener("click", () => {
    const btn = document.getElementById("btn-pause");
    if (isTimerRunning) {
      stopTimer();
      btn.textContent = "REPRENDRE";
    } else if (gameActive && !checkSolved()) {
      startTimer();
      btn.textContent = "PAUSE";
    }
  });

  document.getElementById("btn-new-game").addEventListener("click", () => {
    if (isAnimating || isSolving) return;
    resetCubeToInitial();
    gamesPlayed++;
    localStorage.setItem("rubiksGamesPlayed", gamesPlayed);
    gamesPlayedEl.textContent = gamesPlayed;
    document.getElementById("btn-pause").textContent = "PAUSE";
  });
}

function resetCubeToInitial() {
  cubies.forEach((c) => {
    const u = c.userData;
    u.gx = u.homeX;
    u.gy = u.homeY;
    u.gz = u.homeZ;
    c.position.set(u.gx * STEP, u.gy * STEP, u.gz * STEP);
    c.quaternion.set(0, 0, 0, 1);
  });
  resetTimer();
  moveCount = 0;
  moveCounterEl.textContent = "0";
  moveHistory = [];
  scrambleMoves = [];
  isScrambled = false;
  gameActive = false;
  updateProgress();
}

// =====================================================================
// INPUT (CLAVIER + SOURIS/TACTILE)
// =====================================================================
function setupInput() {
  window.addEventListener("keydown", (e) => {
    if (isAnimating || isSolving) return;
    const k = e.key.toUpperCase();
    if (["U", "D", "R", "L", "F", "B"].includes(k)) {
      e.preventDefault();
      gameActive = true;
      isScrambled = true;
      rotateFace(k, e.shiftKey ? -1 : 1, true);
    }
  });

  const canvas = renderer.domElement;
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
}

function updatePointerNDC(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

function onPointerDown(event) {
  if (event.button === 2 || event.button === 1) return;
  if (isAnimating || isSolving) return;

  updatePointerNDC(event);
  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects(cubies, false);

  if (hits.length === 0) return;

  const hit = hits[0];
  dragStart = {
    point: hit.point.clone(),
    cubie: hit.object,
    faceNormal: hit.face.normal
      .clone()
      .transformDirection(hit.object.matrixWorld),
    screenX: event.clientX,
    screenY: event.clientY,
    pointerId: event.pointerId,
  };
  isDragging = false;
}

function onPointerMove(event) {
  if (!dragStart) return;

  const dx = event.clientX - dragStart.screenX;
  const dy = event.clientY - dragStart.screenY;
  const dist = Math.sqrt(dx * dx + dy * dy);

  if (!isDragging && dist > DRAG_THRESHOLD) {
    isDragging = true;
    try {
      renderer.domElement.setPointerCapture(event.pointerId);
    } catch (e) {}
  }
}

function onPointerUp(event) {
  if (!dragStart) return;

  const dx = event.clientX - dragStart.screenX;
  const dy = event.clientY - dragStart.screenY;
  const dist = Math.sqrt(dx * dx + dy * dy);

  try {
    renderer.domElement.releasePointerCapture(event.pointerId);
  } catch (e) {}

  // Prise en compte du geste même s'il est court
  if (dist > DRAG_THRESHOLD) {
    if (!isAnimating && !isSolving) {
      interpretDrag(dx, dy);
    }
  }

  dragStart = null;
  isDragging = false;
}

// =====================================================================
// INTERPRÉTATION DU DRAG (Améliorée pour les gestes verticaux)
// =====================================================================
function interpretDrag(dx, dy) {
  if (!dragStart) return;
  const normal = dragStart.faceNormal.clone().normalize();
  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const camBack = new THREE.Vector3();
  camera.matrixWorld.extractBasis(camRight, camUp, camBack);

  // Direction 3D du geste
  const dragWorld = camRight
    .clone()
    .multiplyScalar(dx)
    .add(camUp.clone().multiplyScalar(-dy));
  const dragOnFace = dragWorld
    .clone()
    .sub(normal.clone().multiplyScalar(dragWorld.dot(normal)));

  if (dragOnFace.lengthSq() < 1e-6) return;
  dragOnFace.normalize();

  // Axe de rotation (normal x geste)
  const rotAxis = new THREE.Vector3()
    .crossVectors(normal, dragOnFace)
    .normalize();

  const axes = [
    { v: new THREE.Vector3(1, 0, 0), key: "x", sign: 1 },
    { v: new THREE.Vector3(-1, 0, 0), key: "x", sign: -1 },
    { v: new THREE.Vector3(0, 1, 0), key: "y", sign: 1 },
    { v: new THREE.Vector3(0, -1, 0), key: "y", sign: -1 },
    { v: new THREE.Vector3(0, 0, 1), key: "z", sign: 1 },
    { v: new THREE.Vector3(0, 0, -1), key: "z", sign: -1 },
  ];

  let best = axes[0],
    bestDot = -1;
  for (const a of axes) {
    const d = rotAxis.dot(a.v);
    if (d > bestDot) {
      bestDot = d;
      best = a;
    }
  }

  // Seuil abaissé à 0.3 pour être plus tolérant sur les gestes verticaux
  if (bestDot < 0.3) return;

  const layerKey = "g" + best.key;
  let layerCoord = dragStart.cubie.userData[layerKey];

  // Si on a cliqué sur la tranche du milieu (coordonnée 0),
  // on choisit la couche extérieure la plus proche de la caméra.
  if (layerCoord === 0) {
    const camPos = camera.position;
    if (best.key === "x") layerCoord = camPos.x >= 0 ? 1 : -1;
    if (best.key === "y") layerCoord = camPos.y >= 0 ? 1 : -1;
    if (best.key === "z") layerCoord = camPos.z >= 0 ? 1 : -1;
  }

  let faceKey = null;
  if (best.key === "y") faceKey = layerCoord === 1 ? "U" : "D";
  if (best.key === "x") faceKey = layerCoord === 1 ? "R" : "L";
  if (best.key === "z") faceKey = layerCoord === 1 ? "F" : "B";
  if (!faceKey) return;

  const direction = best.sign * FACE_AXIS[faceKey].sign;
  gameActive = true;
  isScrambled = true;
  rotateFace(faceKey, direction, true);
}

// =====================================================================
// RESIZE / RENDER
// =====================================================================
function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}

// =====================================================================
// DÉMARRAGE
// =====================================================================
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
