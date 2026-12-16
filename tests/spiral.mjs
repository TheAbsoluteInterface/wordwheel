import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
p.setDefaultTimeout(5000);
const errors = [];
p.on("pageerror", (err) => errors.push(err));
const click = (sel) => p.click(sel),
  text = (sel) => p.textContent(sel),
  value = (sel) => p.inputValue(sel);
const flow = async () =>
  p.locator("#flow").evaluate((c) => ({
    turns: +c.dataset.turns,
    reveal: +c.dataset.reveal,
    label: c.ariaLabel,
  }));
const seek = async (n) =>
  p.locator("#seek").evaluate((el, n) => {
    el.value = n === -1 ? el.max : n;
    el.dispatchEvent(new Event("input"));
  }, n);
const done = () => click("#content>.primary");
const scope = (opt) => p.getByLabel("Spiral covers").selectOption(opt);
const upload = async (name) =>
  p.setInputFiles("#imageFile", {
    name,
    mimeType: "image/jpeg",
    buffer: readFileSync(new URL("../public/alice.jpg", import.meta.url)),
  });
try {
  await p.goto(process.argv[2] || "http://localhost:5173/");
  await p.waitForSelector(".current");
  assert.equal(await text(".current"), "dream");
  await p.selectOption("#version", "2");
  await p.waitForSelector("#flow");
  assert.match((await flow()).label, /dream/);
  assert.equal(
    await p.evaluate(() => getComputedStyle(document.body).backgroundColor),
    "rgb(0, 0, 0)",
  );
  // Check every painted frame, including the synchronous first frame.
  await seek(902);
  const focusFrames = await p.evaluate(async () => {
    const canvas = document.querySelector("#flow");
    const ctx = canvas.getContext("2d");
    const original = ctx.fillText;
    const seen = [];
    ctx.fillText = function (word, ...args) {
      const { e, f, a } = this.getTransform();
      if (Math.abs(e / canvas.width - 0.5) < 0.14) {
        seen.push([
          word,
          e / canvas.width,
          f / canvas.height,
          a,
          this.globalAlpha,
        ]);
      }
      return original.call(this, word, ...args);
    };
    const results = [];
    for (const step of [1, -1]) {
      document.querySelector(`[data-step="${step}"]`).click();
      await new Promise((resolve) => setTimeout(resolve, 200));
      results.push(seen.splice(0));
    }
    ctx.fillText = original;
    return results;
  });
  for (const [i, frames] of focusFrames.entries()) {
    assert(frames.length > 1);
    for (const frame of frames)
      assert.deepEqual(frame, [
        i === 0 ? "that" : "dream",
        0.5,
        0.5,
        frames[0][3],
        1,
      ]);
  }
  console.log(
    "Center swaps instantly in both directions, without movement, scaling or fading.",
  );
  // The dot stays fixed over the center during resizes and word changes.
  await click("#settings");
  assert(await p.getByLabel("Spiral covers").isVisible());
  assert(await p.getByLabel("Center word size").isVisible());
  assert(await p.getByLabel("Background color").isVisible());
  const slider = p.locator("#centerSize");
  const dot = p.locator("#focusDot");
  assert.equal(await slider.inputValue(), "100");
  assert(!(await dot.isVisible()));
  await p.getByLabel("Red focus dot").check();
  const inkWidth = () =>
    p.locator("#flow").evaluate((canvas) => {
      const c = canvas.getContext("2d"),
        w = canvas.width,
        h = canvas.height;
      const row = c.getImageData(0, Math.floor(h / 2), w, 1).data;
      let width = 0;
      for (let x = Math.floor(w * 0.32); x < w * 0.68; x++)
        if (row[4 * x + 3] > 220) width++;
      return width;
    });
  await slider.fill("40");
  const small = await inkWidth();
  await slider.fill("200");
  assert((await inkWidth()) > small * 2);
  await done();
  await p.reload();
  await p.waitForSelector("#flow");
  assert(await dot.isVisible());
  for (const [width, height, y] of [
    [390, 844, 0.55],
    [1440, 900, 0.5],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(100);
    const r = await dot.boundingBox(),
      c = await p.locator("#flow").boundingBox();
    assert(Math.abs(r.x + r.width / 2 - width / 2) < 1);
    assert(Math.abs(r.y + r.height / 2 - c.y - c.height * y) < 1);
  }
  await click("#settings");
  assert(await p.getByLabel("Spiral covers").isVisible());
  assert(await p.getByLabel("Center word size").isVisible());
  assert(await p.getByLabel("Background color").isVisible());
  assert.equal(await slider.inputValue(), "200");
  await slider.fill("100");
  await p.getByLabel("Red focus dot").uncheck();
  await done();
  console.log(
    "Center size and fixed focus dot work and persist across reloads.",
  );
  await seek(0);
  assert.equal((await flow()).turns, 4);
  await seek(1962);
  assert.equal((await flow()).turns, 1);
  await seek(-1);
  assert.equal((await flow()).turns, 0);
  await click("#play");
  await p.waitForFunction(() =>
    document.querySelector("#chapter").innerText.startsWith("Ch. 2"),
  );
  await p.waitForTimeout(420);
  const growing = await flow();
  assert(growing.reveal > 0 && growing.reveal < 1);
  assert.equal(await value("#seek"), "0");
  await p.waitForFunction(() => document.querySelector("#seek").value !== "0");
  await click("#play");
  assert.equal((await flow()).reveal, 1);
  console.log(
    "Chapter spiral emptied, regrew from center, and resumed playback.",
  );
  await click("#settings");
  await scope("book");
  await p.getByLabel("Word exit").selectOption("slide");
  await click(".moonChoice");
  await done();
  assert(await p.isVisible("#scene"));
  await seek(-1);
  const before = await flow();
  assert(before.turns > 2);
  await click('[data-step="1"]');
  await p.waitForTimeout(140);
  const after = await flow();
  assert(Math.abs(before.turns - after.turns) < 0.002);
  assert.equal(after.reveal, 1);
  assert.match(after.label, /remaining in book/);
  await click("#chapters");
  await p.locator("#content .row").last().click();
  await seek(-1);
  assert.equal((await flow()).turns, 0);
  console.log(
    "Whole-book spiral crossed chapters without resetting and emptied on the last word.",
  );
  await click("#settings");
  await upload("test.jpg");
  await p.waitForSelector(".dimmer");
  await p.locator(".dimmer input").fill("62");
  await done();
  await p.reload();
  await p.waitForSelector("#flow");
  assert(await p.isVisible("#photo"));
  assert.equal(
    await p.evaluate(() => document.body.style.getPropertyValue("--shade")),
    "0.62",
  );
  await click("#settings");
  assert.equal(await p.getByLabel("Word exit").inputValue(), "slide");
  await upload("second.jpg");
  await p.waitForFunction(
    () => document.querySelectorAll(".photos .choice").length === 2,
  );
  await done();
  await click("#profiles");
  await p.fill("form input", "Sky");
  await click("form button");
  await p.waitForSelector("dialog", { state: "hidden" });
  assert(await p.isVisible("#wheel"));
  await p.selectOption("#version", "2");
  await click("#settings");
  assert.equal(await p.locator(".photos .choice").count(), 0);
  await done();
  await click("#profiles");
  await p.getByText("Guest", { exact: true }).click();
  await p.waitForSelector("dialog", { state: "hidden" });
  assert(await p.isVisible("#photo"));
  await click("#settings");
  p.on("dialog", (d) => d.accept());
  await p.locator(".deletePhoto").first().click();
  await p.waitForFunction(
    () => document.querySelectorAll(".photos .choice").length === 1,
  );
  await click("[title=Paper]");
  await done();
  assert(!(await p.isVisible("#photo")));
  console.log(
    "User images, V1 landscape, profiles, deletion, color presets and dimming work.",
  );
  await p.selectOption("#version", "1");
  await p.waitForSelector(".current");
  assert.equal(await text(".current"), "END");
  for (const width of [320, 375, 390, 430, 475, 480, 680, 780, 940, 1440]) {
    await p.setViewportSize({ width, height: 800 });
    assert(
      await p.evaluate(
        () =>
          document.body.scrollWidth === innerWidth &&
          document.querySelector("#version").getBoundingClientRect().right <=
            innerWidth,
      ),
      `Header overflow at ${width}`,
    );
  }
  assert.deepEqual(errors, []);
  console.log("V1 restored at the same word. No browser errors.");
} finally {
  await browser.close();
}
