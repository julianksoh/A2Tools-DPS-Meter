import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = readFileSync(new URL("../public/src/js/skillIcons.js", import.meta.url), "utf8");
const iconMap = readFileSync(new URL("../src/data/skill_icons.json", import.meta.url), "utf8");
const skill = { code: "18770000", job: "Chanter" };
const tick = () => new Promise((resolve) => setImmediate(resolve));

function setup(fetch) {
  const logs = [];
  const window = { javaBridge: { readResource: () => iconMap, logToDebug: (message) => logs.push(message) } };
  vm.runInNewContext(source, { window, fetch, console: { debug() {} }, Blob, Uint8Array, atob, btoa, URL: { createObjectURL: () => "blob:icon" } });
  return { icons: window.skillIcons, logs };
}

function image() {
  return { dataset: {}, style: {}, classList: { remove() {} }, getAttribute(name) { return this[name]; } };
}

test("Chanter 1877 uses the local passive icon and a fallback", () => {
  const { icons } = setup();
  const [local, fallback] = icons.getIconCandidates(skill);
  assert.equal(local, "/assets/game-icons/ICON_CH_SKILL_Passive_007.png");
  assert.match(fallback, /^data:image\/svg/);
});

for (const status of [404, 410]) {
  test(`${status} skips repeat requests and falls back locally`, async () => {
    let requests = 0;
    const { icons } = setup(async (url, opts) => {
      requests += 1;
      assert.match(url, /^\/assets\/game-icons\//);
      assert.equal(opts.mode, "same-origin");
      assert.equal(opts.redirect, "error");
      return { ok: false, status };
    });
    const images = Array.from({ length: 4 }, image);
    images.forEach((img) => icons.applyIconToImage(img, skill));
    await tick();
    assert.equal(requests, 1);
    images.forEach((img) => assert.match(img.src, /^data:image\/svg/));
    const again = image();
    icons.applyIconToImage(again, skill);
    await tick();
    assert.match(again.src, /^data:image\/svg/);
    assert.equal(requests, 1);
  });
}

test("external icon candidates and direct external fetches are refused", async () => {
  let requests = 0;
  const { icons } = setup(async () => { requests += 1; throw new Error("unexpected fetch"); });
  for (const url of ["https://example.com/x.png", "//example.com/x.png", "/assets/game-icons/../x.png"]) {
    assert.equal(icons.getIconCandidates({ candidates: [url] }).length, 0);
    assert.equal(await icons._fetchAsBlob(url), null);
  }
  assert.equal(requests, 0);
});

test("successful downloads are shared and an old response cannot replace a new skill", async () => {
  let complete;
  let requests = 0;
  const { icons } = setup(() => { requests += 1; return new Promise((resolve) => { complete = resolve; }); });
  const first = image();
  const second = image();
  icons.applyIconToImage(first, skill);
  icons.applyIconToImage(second, skill);
  await tick();
  icons.applyIconToImage(first, { code: "" });
  const replacement = first.src;
  complete({ ok: true, blob: async () => new Blob(["png"]) });
  await tick();
  assert.equal(first.src, replacement);
  assert.equal(second.src, "blob:icon");
  assert.equal(requests, 1);
  const third = image();
  icons.applyIconToImage(third, skill);
  assert.equal(third.src, "blob:icon");
});
