import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const p = await browser.newPage();
p.setDefaultTimeout(4500);
const errors = [];
p.on("pageerror", (err) => errors.push(err));
const version = (n) => p.selectOption("#version", String(n));
const single = p.locator("#singleWord");
try {
  await p.goto(process.argv[2] || "http://127.0.0.1:5173/");
  await p.waitForSelector(".current");
  // Check migration of a profile that previously used the V2 toggle.
  await p.evaluate(() => {
    const key = "wordwheel:profile:guest";
    const profile = JSON.parse(localStorage.getItem(key));
    delete profile.version;
    profile.v2 = true;
    localStorage.setItem(key, JSON.stringify(profile));
  });
  await p.reload();
  await p.waitForSelector("#flow");
  assert.equal(await p.inputValue("#version"), "2");
  await version(3);
  await single.waitFor();
  assert.equal(await single.textContent(), "dream");
  assert(!(await p.isVisible("#wheel")));
  assert(!(await p.isVisible("#flow")));
  await p.keyboard.press("ArrowRight");
  assert.equal(await single.textContent(), "that");
  await p.reload();
  await single.waitFor();
  assert.equal(await single.textContent(), "that");
  assert.equal(await p.inputValue("#version"), "3");
  await p.click("#settings");
  assert(!(await p.getByText(/animation/i).count()));
  await p.locator("#centerSize").fill("200");
  await p.getByLabel("Red focus dot").check();
  await p.click("#close");
  for (const [width, height] of [
    [320, 650],
    [390, 844],
    [449, 780],
    [480, 770],
    [568, 320],
    [820, 1024],
    [1440, 900],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(80);
    const dropdown = await p.locator("#version").boundingBox();
    assert(
      dropdown.x + dropdown.width <= width,
      `Version dropdown overflow at ${width}`,
    );
    await p.click("#play");
    await p.waitForTimeout(250);
    assert(!(await p.isVisible("footer")));
    assert(!(await p.isVisible("header")));
    for (const selector of ["#singleWord", "#focusDot"]) {
      const r = await p.locator(selector).boundingBox();
      assert(
        Math.abs(r.x + r.width / 2 - width / 2) < 1 &&
          Math.abs(r.y + r.height / 2 - height / 2) < 1,
        JSON.stringify({ width, height, r }),
      );
      assert(r.width <= width * 0.91);
    }
    assert.equal(
      await p
        .locator("#stage")
        .evaluate((s) => s.getAnimations({ subtree: true }).length),
      0,
    );
    await p.mouse.click(width / 2, height / 2);
    await p.waitForSelector("#play");
  }
  const mark = await p.inputValue("#seek");
  const word = await single.textContent();
  await version(1);
  assert.equal(await p.textContent(".current"), word);
  await version(2);
  await version(3);
  assert.equal(await p.inputValue("#seek"), mark);
  assert.equal(await single.textContent(), word);
  await p.keyboard.press("Space");
  await p.keyboard.press("Escape");
  assert(await p.isVisible("#play"));
  assert.deepEqual(errors, []);
  console.log(
    "V3: still word centered on phone, tablet and desktop, tap/Space controls, switching, migration and resume passed.",
  );
} finally {
  await browser.close();
}
