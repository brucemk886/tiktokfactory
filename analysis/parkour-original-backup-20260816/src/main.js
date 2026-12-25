import * as THREE from "three";
import { createMaterials } from "./textures.js";
import { VoxelWorld } from "./world.js";
import { buildCourse, themeSky, themeFog } from "./themes.js";
import { ParkourPlayer } from "./player.js";
import { ClipRecorder } from "./recorder.js";

const canvas = document.querySelector("#view");
const phone = document.querySelector("#phone");
const statusEl = document.querySelector("#status");
const redditCard = document.querySelector("#redditCard");
const hint = document.querySelector("#hint");

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  preserveDrawingBuffer: true,
});
renderer.shadowMap.enabled = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 9 / 16, 0.1, 160);
const clock = new THREE.Clock();
const recorder = new ClipRecorder(canvas, setStatus);

let world = null;
let player = null;
let running = false;
let sun = null;

function setStatus(text) {
  statusEl.textContent = text;
}

function sizeRenderer() {
  const vertical = document.querySelector("#aspect").value === "vertical";
  const res = Number(document.querySelector("#resolution").value);
  const width = vertical ? res : Math.round((res * 16) / 9);
  const height = vertical ? Math.round((res * 16) / 9) : res;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  phone.classList.toggle("landscape", !vertical);
}

function clearWorld() {
  if (world) {
    scene.remove(world.group);
    world.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
    });
  }
  if (sun) {
    if (sun.userData.extra) scene.remove(sun.userData.extra);
    scene.remove(sun);
  }
}

function startGame(shouldRecord) {
  try {
    startGameUnsafe(shouldRecord);
  } catch (err) {
    console.error(err);
    setStatus(`启动失败：${err.message || err}`);
  }
}

function startGameUnsafe(shouldRecord) {
  clearWorld();
  sizeRenderer();

  const theme = document.querySelector("#theme").value;
  const mode = document.querySelector("#mode").value;
  const seed = document.querySelector("#seed").value || "reddit";
  const showCard = document.querySelector("#showCard").checked;

  world = new VoxelWorld();
  const platforms = buildCourse(world, { theme, seed });
  const materials = createMaterials();
  scene.add(world.build(materials));

  const firstTheme = theme === "tour" ? platforms[0].theme : theme;
  const sky = themeSky(firstTheme);
  const fog = themeFog(firstTheme);
  scene.background = new THREE.Color(sky);
  scene.fog = new THREE.Fog(sky, fog.near, fog.far);

  const amb = new THREE.AmbientLight(0xffffff, 1);
  scene.add(amb);
  sun = new THREE.DirectionalLight(0xffffff, 0.15);
  sun.position.set(0.35, 1, 0.15);
  scene.add(sun);
  sun.userData.extra = amb;

  player = new ParkourPlayer(camera, world, platforms, mode);
  if (mode === "manual") {
    player.bindManual(canvas);
    hint.classList.remove("hidden");
  } else {
    hint.classList.add("hidden");
  }

  redditCard.classList.toggle("hidden", !showCard);
  document.querySelector("#cardTitleView").textContent = document.querySelector("#cardTitle").value;
  document.querySelector("#cardBodyView").textContent = document.querySelector("#cardBody").value;

  running = true;
  clock.start();
  setStatus(mode === "auto" ? "自动跑酷中" : "手动模式，点击画面锁定鼠标");

  if (shouldRecord) {
    const seconds = Number(document.querySelector("#duration").value);
    recorder.start(seconds);
  }
}

function stopGame() {
  running = false;
  const saving = recorder.stop();
  hint.classList.add("hidden");
  if (!saving) setStatus("已停止");
}

function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, clock.getDelta());
  if (!running || !player) return;
  player.update(dt);
  world.tick(clock.elapsedTime);
  if (player.mode === "auto") {
    const theme = player.platforms[player.index]?.theme;
    if (theme) {
      const sky = themeSky(theme);
      const fog = themeFog(theme);
      scene.background.lerp(new THREE.Color(sky), 0.02);
      scene.fog.color.lerp(new THREE.Color(sky), 0.02);
      scene.fog.near = THREE.MathUtils.lerp(scene.fog.near, fog.near, 0.02);
      scene.fog.far = THREE.MathUtils.lerp(scene.fog.far, fog.far, 0.02);
    }
  }
  renderer.render(scene, camera);
}

document.querySelector("#btnStart").addEventListener("click", () => startGame(false));
document.querySelector("#btnRecord").addEventListener("click", () => startGame(true));
document.querySelector("#btnHalt").addEventListener("click", () => stopGame());
document.querySelector("#btnFolder").addEventListener("click", async () => {
  if (window.desktop?.openClips) {
    const dir = await window.desktop.openClips();
    setStatus(`视频目录：${dir}`);
    return;
  }
  setStatus("网页预览模式请用桌面版打开文件夹");
});
document.querySelector("#aspect").addEventListener("change", sizeRenderer);
document.querySelector("#resolution").addEventListener("change", sizeRenderer);

window.startGame = startGame;
sizeRenderer();
tick();
setStatus("选好场景后点开始，或直接开始并录制");
