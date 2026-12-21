import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const code = readFileSync(new URL('../../public/studio-benchmarks.js', import.meta.url), 'utf8');

// Small dialog adapter runs the production selection callbacks without live traffic.
function mockPicker(response) {
  const selected = [], requests = [];
  const element = () => {
    const nodes = new Map();
    return {
      value: '', children: [],
      querySelector(key) {
        if (!nodes.has(key)) nodes.set(key, element());
        return nodes.get(key);
      },
      append(child) { this.children.push(child); },
      replaceChildren() { this.children = []; },
      get childElementCount() { return this.children.length; },
      setCustomValidity(value) { this.error = value; },
      focus() {}, setAttribute() {}, showModal() {}, remove() {},
      close() { this.onclose(); },
    };
  };
  const document = { body: element(), querySelector: () => null, createElement: element };
  const window = {};
  const fetch = async (path, opts) => { requests.push({ path, opts }); return response; };
  runInNewContext(code, { document, window, fetch, URL, URLSearchParams, AbortController });
  window.openStudioBenchmarks(value => selected.push(value));
  const $ = key => document.body.children[0].querySelector(key);
  $('.psb-edit').reportValidity = () => !$('[name="source"]').error && !$('textarea').error;
  return { $, selected, requests, submit: () => $('.psb-edit').onsubmit({ preventDefault() {} }) };
}

test('Studio picker imports a short, editable hint and canonical link only', async () => {
  const { $, selected, requests, submit } = mockPicker(Response.json({
    items: [
      { title: 'ignore', videoUrl: 'https://malicious.example/@someone/video/1337' },
      { title: 'A'.repeat(350), videoUrl: 'https://www.tiktok.com/@abc/video/123?utm_source=ignore', playCount: 1299 },
    ], page: 1, totalPages: 1,
  }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests.length, 1);
  assert.match(requests[0].path, /^\/api\/psychology-peer-hits\?/);
  assert.equal(requests[0].opts.mode, 'same-origin');
  assert.equal($('.psb-list').childElementCount, 1);
  $('.psb-list').children[0].querySelector('button').onclick();
  assert.equal($('textarea').value.length, 240);
  $('textarea').value = 'Original angle';
  submit();
  assert.equal(selected[0].url, 'https://www.tiktok.com/@abc/video/123');
  assert.equal(selected[0].direction, 'Original angle');
});

test('Missing peer-library grant leaves manual entry available without accepting unsafe URLs', async () => {
  const { $, selected, requests, submit } = mockPicker(new Response(null, {status: 403}));
  await new Promise(resolve => setImmediate(resolve));
  assert.match($('.psb-list').textContent, /权限/);
  $('.psb-manual').onclick();
  $('textarea').value = 'Try a different situation';
  for (const bad of [
    'javascript:alert(1)', 'https://evil.youtube.com/shorts/abcdefghijk',
    'https://user@youtu.be/abcdefghijk', 'https://youtube.com/redirect?q=example.com',
    'https://vm.tiktok.com.example.org/12345',
  ]) {
    $('[name="source"]').value = bad;
    submit();
  }
  assert.equal(selected.length, 0);
  $('[name="source"]').value = 'https://youtube.com/shorts/abcdefghijk?si=remove';
  submit();
  assert.equal(selected[0].url, 'https://www.youtube.com/watch?v=abcdefghijk');
  assert.equal(requests.length, 1);
});
