import fs from "node:fs";
import path from "node:path";
import {spawnSync} from "node:child_process";
import {readConfig} from "./video-core.js";
import {resolveStorageDirs} from "./storage-paths.js";

const root = process.cwd();
const payloadPath = process.argv[2] ? path.resolve(process.argv[2]) : "";
const jobPath = process.argv[3] ? path.resolve(process.argv[3]) : "";

run().catch((error) => {
  updateJob({
    status: "failed",
    percent: 100,
    message: "俄罗斯方块样片生成失败。",
    error: String(error?.message || error),
    updatedAt: Date.now()
  });
  process.exitCode = 1;
});

async function run() {
  if (!payloadPath || !jobPath) throw new Error("缺少俄罗斯方块任务参数。");
  const payload = JSON.parse(fs.readFileSync(payloadPath, "utf8"));
  const config = readConfig(root);
  const {outputDir} = resolveStorageDirs(root, config);
  const projectDir = path.join(root, "schulte-grid-generator");
  const entry = path.join(projectDir, "src", "web-index.jsx");
  const publicDir = path.join(projectDir, "public");
  const remotionCli = path.join(root, "node_modules", "@remotion", "cli", "remotion-cli.js");
  if (!fs.existsSync(entry)) throw new Error("俄罗斯方块 Remotion 组合不存在。");
  if (!fs.existsSync(remotionCli)) throw new Error("Remotion CLI 不存在，请先安装项目依赖。");
  fs.mkdirSync(outputDir, {recursive: true});

  const sampleCount = clamp(payload.sampleCount, 1, 10, 1);
  const durationSeconds = clamp(payload.durationSeconds, 12, 180, 60);
  const baseSeed = clamp(payload.seed, 1, 999999, 42817);
  const speed = clampDecimal(payload.speed, 0.6, 2.5, 1.4);
  const startLevel = clamp(payload.startLevel, 1, 20, 1);
  const palette = ["brick", "gold", "wood"].includes(payload.palette) ? payload.palette : "brick";
  const headline = cleanText(payload.headline, "挑战极限 · 预测下一次坍塌", 28);
  const banner = cleanText(payload.banner, "自动生成的砖块物理模拟", 30);
  const cta = cleanText(payload.cta, "你能猜中下一块会落在哪里吗？", 30);
  const backgroundMusicEnabled = payload.backgroundMusicEnabled === true;
  const backgroundMusicVolume = clampDecimal(payload.backgroundMusicVolume, 0, 1, 0.1);
  const soundEffectsEnabled = payload.soundEffectsEnabled !== false;
  const soundEffectsVolume = clampDecimal(payload.soundEffectsVolume, 0, 1, 0.9);
  const results = [];

  updateJob({
    status: "running",
    error: null,
    percent: 8,
    progressCurrent: 0,
    progressTotal: sampleCount,
    message: `正在准备 ${sampleCount} 条砖墙物理破坏场景...`,
    renderStartedAt: Date.now(),
    estimatedRenderMs: Math.max(30000, durationSeconds * sampleCount * 3200),
    updatedAt: Date.now()
  });

  for (let index = 0; index < sampleCount; index++) {
    const seed = ((baseSeed - 1 + index * 104729) % 999999) + 1;
    const outputName = buildOutputName({palette, durationSeconds, speed, seed});
    const outputPath = path.join(outputDir, outputName);
    const propsPath = path.join(path.dirname(jobPath), `${payload.jobId}-${index + 1}.tetris-props.json`);
    fs.writeFileSync(propsPath, JSON.stringify({
      seed,
      durationSeconds,
      speed,
      startLevel,
      palette,
      headline,
      banner,
      cta,
      backgroundMusicEnabled,
      backgroundMusicVolume,
      backgroundMusicFile: "focus-ambient.wav",
      soundEffectsEnabled,
      soundEffectsVolume
    }, null, 2), "utf8");

    updateJob({
      status: "running",
      percent: Math.max(10, Math.floor(index / sampleCount * 88)),
      progressCurrent: index,
      progressTotal: sampleCount,
      message: `正在渲染第 ${index + 1}/${sampleCount} 条 · ${paletteLabel(palette)} · 种子 ${seed}...`,
      updatedAt: Date.now()
    });

    const args = [
      remotionCli, "render", entry, "TetrisGameWeb", outputPath,
      "--props", propsPath,
      "--public-dir", publicDir,
      "--codec", "h264",
      "--crf", "20",
      "--concurrency", "4",
      "--overwrite"
    ];
    const chromePath = "C:/Program Files/Google/Chrome/Application/chrome.exe";
    if (fs.existsSync(chromePath)) args.push("--browser-executable", chromePath);
    const render = spawnSync(process.execPath, args, {
      cwd: projectDir,
      encoding: "utf8",
      windowsHide: true,
      maxBuffer: 64 * 1024 * 1024
    });
    cleanup(propsPath);
    if (render.error) throw render.error;
    if (render.status !== 0) {
      const detail = String(render.stderr || render.stdout || "").trim();
      throw new Error(detail.slice(-3000) || `Remotion 退出码 ${render.status}`);
    }
    if (!fs.existsSync(outputPath)) throw new Error("Remotion 未输出俄罗斯方块视频。");

    results.push({
      template: "tetris",
      templateLabel: "俄罗斯方块",
      videoUrl: `/outputs/${encodeURIComponent(outputName)}`,
      fileName: outputName,
      seed,
      durationSeconds,
      speed,
      startLevel,
      palette,
      paletteLabel: paletteLabel(palette)
    });
    updateJob({
      status: "running",
      percent: Math.floor((index + 1) / sampleCount * 96),
      progressCurrent: index + 1,
      progressTotal: sampleCount,
      results,
      message: `已完成 ${index + 1}/${sampleCount} 条俄罗斯方块视频。`,
      updatedAt: Date.now()
    });
  }

  updateJob({
    status: "done",
    percent: 100,
    progressCurrent: sampleCount,
    progressTotal: sampleCount,
    message: sampleCount === 1 ? "俄罗斯方块样片生成完成。" : `俄罗斯方块样片生成完成，共 ${sampleCount} 条。`,
    result: results[0],
    results,
    updatedAt: Date.now()
  });
}

function buildOutputName({palette, durationSeconds, speed, seed}) {
  const speedLabel = String(speed).replace(".", "_");
  return `俄罗斯方块-${paletteLabel(palette)}-${durationSeconds}秒-${speedLabel}倍速-种子${seed}-${Date.now()}.mp4`;
}

function paletteLabel(value) {
  return ({brick: "水泥红砖", gold: "埃及金砂岩", wood: "木箱橡木"})[value] || "水泥红砖";
}

function cleanText(value, fallback, limit) {
  return String(value || fallback).replace(/[\r\n]+/g, " ").trim().slice(0, limit) || fallback;
}

function updateJob(patch) {
  const current = fs.existsSync(jobPath) ? JSON.parse(fs.readFileSync(jobPath, "utf8")) : {};
  fs.writeFileSync(jobPath, JSON.stringify({...current, ...patch}, null, 2), "utf8");
}

function cleanup(filePath) {
  try {
    if (fs.existsSync(filePath)) fs.rmSync(filePath);
  } catch {
    // Temporary prop files can be removed by normal job cleanup.
  }
}

function clamp(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, Math.round(number)));
}

function clampDecimal(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}
