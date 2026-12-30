import fs from "node:fs";
import path from "node:path";

export function resolveStorageDirs(root, config = {}) {
  return {
    workDir: resolveStoragePath(root, config.workDir, "work"),
    outputDir: resolveStoragePath(root, config.outputDir, "outputs")
  };
}

export function resolveStoragePath(root, value, fallbackName) {
  const text = String(value || "").trim();
  if (!text) return path.join(root, fallbackName);
  return path.isAbsolute(text) ? path.normalize(text) : path.resolve(root, text);
}

// Keep scratch media separate from worker credentials, job state and final exports.
export function renderTempDir(root, config = {}, fallback, env = process.env) {
  const requested = String(config.renderTempDir || env.FACTORY_RENDER_TEMP || "").trim();
  if (!requested) return fallback;
  const folder = path.resolve(root, requested);
  fs.mkdirSync(folder, { recursive: true });
  return folder;
}
