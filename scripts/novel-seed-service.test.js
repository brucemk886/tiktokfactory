import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createNovelContentLibraryService } from "./novel-content-library.js";
import { createNovelSeedService } from "./novel-seed-service.js";

test("seeds three existing scripts without calling marketing again", async (context) => {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "novel-seed-"));
  context.after(() => fs.rmSync(workDir, { recursive: true, force: true }));
  const library = createNovelContentLibraryService({ workDir, audioLibrary: { list: () => [] } });
  const novel = library.createNovel({
    title: "Seed story",
    platform: "GoodNovel",
    sourceContent: "This free chapter is long enough to generate three opening narrations for the first seed batch."
  });
  const scripts = ["One", "Two", "Three"].map((label, index) => library.createScript(novel.id, {
    title: `Opening ${label}`,
    versionLabel: `开头版本 ${index + 1}`,
    text: `A complete opening narration number ${index + 1} that is long enough to become seed audio.`
  }));
  let marketingCalls = 0;
  const generated = [];
  const service = createNovelSeedService({
    workDir,
    novelContentLibrary: library,
    audioLibrary: {
      get: () => null,
      generateFromScript: async (payload) => {
        generated.push(payload);
        return { id: `audio-${payload.scriptId}`, cacheHit: false, targetAudioPath: path.join(workDir, `${payload.scriptId}.mp3`) };
      }
    },
    marketingGenerator: async () => {
      marketingCalls += 1;
      return { id: "marketing-should-not-run" };
    }
  });
  service.saveSettings({ voiceId: "voice-rachel", targetAudioDir: path.join(workDir, "audio"), autoSeedOnCreate: true });
  const result = await service.seedNovel({ novelId: novel.id });
  assert.equal(marketingCalls, 0);
  assert.equal(generated.length, 3);
  assert.equal(result.ready, true);
  assert.equal(result.audioCount, 3);
  assert.equal(library.getNovel(novel.id).scripts.filter((item) => item.audioId).length, 3);
  assert.equal(scripts.every((script) => generated.some((item) => item.scriptId === script.id)), true);
});

test("fills missing openings with marketing then generates only three audios", async (context) => {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "novel-seed-fill-"));
  context.after(() => fs.rmSync(workDir, { recursive: true, force: true }));
  const library = createNovelContentLibraryService({ workDir, audioLibrary: { list: () => [] } });
  const novel = library.createNovel({
    title: "Empty story",
    platform: "MotoNovel",
    sourceContent: "This free chapter is long enough to generate three opening narrations for the first seed batch."
  });
  let marketingCalls = 0;
  const generated = [];
  const service = createNovelSeedService({
    workDir,
    novelContentLibrary: library,
    audioLibrary: {
      get: () => null,
      generateFromScript: async (payload) => {
        generated.push(payload);
        return { id: `audio-${generated.length}`, cacheHit: false, targetAudioPath: path.join(workDir, `${generated.length}.mp3`) };
      }
    },
    marketingGenerator: async (payload) => {
      marketingCalls += 1;
      assert.match(payload.sourceText, /free chapter/);
      return {
        id: "marketing-seed-1",
        generatedAt: "2026-08-14T00:00:00.000Z",
        marketing: {
          selected: [1, 2, 3, 4, 5].map((rank) => ({
            rank,
            angle: `angle ${rank}`,
            title: `Opening ${rank}`,
            script: `A generated opening narration number ${rank} that is long enough to become seed audio.`
          }))
        }
      };
    }
  });
  const result = await service.seedNovel({
    novelId: novel.id,
    voiceId: "voice-rachel",
    targetAudioDir: path.join(workDir, "audio")
  });
  assert.equal(marketingCalls, 1);
  assert.equal(generated.length, 3);
  assert.equal(result.ready, true);
  assert.equal(result.marketingId, "marketing-seed-1");
  assert.equal(library.getNovel(novel.id).scripts.length, 5);
  assert.equal(library.getNovel(novel.id).scripts.filter((item) => item.audioId).length, 3);
});

test("skips scripts that already have audio and persists seed settings", async (context) => {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "novel-seed-skip-"));
  context.after(() => fs.rmSync(workDir, { recursive: true, force: true }));
  const audioItems = [{ id: "audio-existing", script: "existing" }];
  const library = createNovelContentLibraryService({ workDir, audioLibrary: { list: () => audioItems } });
  const novel = library.createNovel({
    title: "Partial story",
    platform: "NovelMaster",
    sourceContent: "This free chapter is long enough to generate three opening narrations for the first seed batch."
  });
  const first = library.createScript(novel.id, {
    title: "Opening 1",
    versionLabel: "开头版本 1",
    text: "A complete opening narration number 1 that is long enough to become seed audio."
  });
  library.attachScriptAudio(first.id, "audio-existing");
  library.createScript(novel.id, {
    title: "Opening 2",
    versionLabel: "开头版本 2",
    text: "A complete opening narration number 2 that is long enough to become seed audio."
  });
  library.createScript(novel.id, {
    title: "Opening 3",
    versionLabel: "开头版本 3",
    text: "A complete opening narration number 3 that is long enough to become seed audio."
  });
  const generated = [];
  const service = createNovelSeedService({
    workDir,
    novelContentLibrary: library,
    audioLibrary: {
      get: (id) => audioItems.find((item) => item.id === id) || null,
      generateFromScript: async (payload) => {
        generated.push(payload);
        return { id: `audio-new-${generated.length}`, cacheHit: false, targetAudioPath: "" };
      }
    }
  });
  const settings = service.saveSettings({ voiceId: "voice-rachel", targetAudioDir: "D:/seed-audio", autoSeedOnCreate: false });
  assert.equal(settings.autoSeedOnCreate, false);
  assert.equal(service.getSettings().targetAudioDir, "D:/seed-audio");
  const result = await service.seedNovel({ novelId: novel.id });
  assert.equal(generated.length, 2);
  assert.equal(result.generated.filter((item) => item.skipped).length, 1);
  assert.equal(result.ready, true);
});
