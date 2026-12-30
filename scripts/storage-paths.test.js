import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { renderTempDir, resolveStorageDirs } from './storage-paths.js';

test('render temp is opt-in and never changes work or output locations', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'factory-path-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const config = {workDir:'state', outputDir:'final'};
  const storage = resolveStorageDirs(root,config);
  assert.equal(renderTempDir(root,config,storage.workDir,{}),storage.workDir);
  const env = {FACTORY_RENDER_TEMP:path.join(root,'scratch')};
  assert.equal(renderTempDir(root,config,storage.workDir,env),env.FACTORY_RENDER_TEMP);
  assert.ok(fs.statSync(env.FACTORY_RENDER_TEMP).isDirectory());
  config.renderTempDir='local-scratch';
  assert.equal(renderTempDir(root,config,storage.workDir,env),path.join(root,'local-scratch'));
  assert.deepEqual(resolveStorageDirs(root,config),storage);
});

test('comparison entry point can load without starting any jobs', async () => {
  const {makeComparison} = await import('./studio-comparisons.js');
  assert.equal(typeof makeComparison, 'function');
});
