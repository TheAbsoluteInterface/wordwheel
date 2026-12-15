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
const scope = (opt) => p.locator("select").first().selectOption(opt);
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
  await click("#version");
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
  await p.locator("select").nth(1).selectOption("slide");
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
  assert.equal(await p.locator("select").nth(1).inputValue(), "slide");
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
  await click("#version");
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
  await click("#version");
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
