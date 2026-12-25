// Drives the real interface in a browser: full round by clicking, checks, and the screenshots.
//   npm run ui-eval        (needs a Chromium: set CHROMIUM_PATH, or `npx playwright-core install chromium`)
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { root } from "./lib/env.mjs";

const PORT = process.env.PORT || "4191";
const base = `http://127.0.0.1:${PORT}`;
const shots = `${root}docs/screenshots`;
mkdirSync(shots, { recursive: true });

function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const cache = join(homedir(), ".cache/ms-playwright");
  const found = (existsSync(cache) ? readdirSync(cache) : [])
    .filter((d) => /^chromium-\d+$/.test(d))
    .sort()
    .reverse()
    .map((d) => join(cache, d, "chrome-linux64/chrome"))
    .find(existsSync);
  return found; // undefined lets playwright use its own install
}

const server = spawn("node", [`${root}app/server.mjs`], { env: { ...process.env, PORT }, stdio: ["ignore", "ignore", "inherit"] });
const failures = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures.push(what);
};
let browser;
const axe = readFileSync(`${root}node_modules/axe-core/axe.min.js`, "utf8");
/** WCAG 2 A/AA audit of what is on screen. `evaluate` is not subject to the page's CSP. */
async function audit(page, where) {
  await page.evaluate(axe);
  const violations = await page.evaluate(async () => {
    const run = await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] });
    return run.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(", ")}`);
  });
  check(violations.length === 0, `accessibility (${where}) ${violations.join(" | ")}`);
}
try {
  for (let i = 0; ; i++) {
    if (await fetch(`${base}/api/state`).then((r) => r.ok, () => false)) break;
    if (i > 200) throw new Error("server did not start");
    await new Promise((r) => setTimeout(r, 200));
  }
  browser = await chromium.launch({ executablePath: findChromium() });

  for (const [name, viewport] of [["desktop", { width: 1440, height: 1000 }], ["mobile", { width: 390, height: 844 }]]) {
    console.log(`-- ${name}`);
    const page = await browser.newPage({ viewport });
    const problems = [];
    const bodies = [];
    page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("response", async (r) => r.url().includes("/api/") && bodies.push(await r.text().catch(() => "")));

    const idle = () => page.waitForFunction(() => !document.getElementById("next").disabled, null, { timeout: 60_000 });
    const next = async (label) => {
      await idle();
      await page.locator("#next", { hasText: label }).click();
      await idle();
    };
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const shot = (file, options) => page.screenshot({ path: `${shots}/${name}-${file}.png`, animations: "disabled", ...options });

    await page.goto(base);
    await idle();
    // A fresh round for each viewport.
    await page.locator("#tour-close").click();
    await page.getByRole("button", { name: "New round: 200 kWh" }).click();
    await idle();
    await page.locator("#tour-open").click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot("1-guide");
    await audit(page, "guide open");
    for (let i = 0; i < 3; i++) await page.locator("#tour-next").click();
    check(await page.locator("#balloon-step").textContent() === "How it works · 4 of 4", "tour reaches its fourth balloon");
    await page.keyboard.press("Escape");
    check(await page.locator("#balloon").isHidden(), "Escape closes the tour");

    await page.getByRole("button", { name: "Seal Unit A's usual-load reading" }).click();
    await idle();
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot("2-one-sealed", { fullPage: true });

    await next("Seal all usual-load readings");
    await next("Start the peak event");
    await next("Seal all peak readings");
    const attack = async (label, type, expected) => {
      await page.getByRole("button", { name: label }).click();
      await idle();
      const out = await page.locator(`#out-${type}`).textContent();
      check(expected.every((e) => out.includes(e)), `attack refused: ${type} (${out})`);
    };
    await attack("Send Unit A's sealed reading again", "replay", ["AlreadySubmitted", "BadMeterSignature"]);
    await next("Open the one answer");
    check(await page.locator("#verdict").textContent() === "Target met", "public answer: target met");
    await next("Pay every unit privately");
    await page.getByRole("button", { name: "Open as Unit A" }).click();
    await idle();
    check((await page.locator("#payouts li").first().textContent()).includes("20.00"), "Unit A opens its own payout");
    await attack("Claim Unit A's payout twice", "double-claim", ["AlreadyPaid"]);
    await attack("Let Unit B read Unit A's payout", "peek", ["NotEntitledError"]);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot("3-result", { fullPage: true });
    await audit(page, "result");
    check((await overflow()) <= 0, "no horizontal overflow");

    await page.getByRole("button", { name: "New round: 300 kWh" }).click();
    await idle();
    for (const label of ["Seal all usual-load readings", "Start the peak event", "Seal all peak readings", "Open the one answer"]) await next(label);
    check(await page.locator("#verdict").textContent() === "Target missed", "missed target is shown");
    await next("Return the pool to the sponsor");
    check((await page.locator("#next-note").textContent()).includes("pool returned"), "pool returned to the sponsor");
    await shot("4-missed", { fullPage: true });

    const small = await page.evaluate(() =>
      [...document.querySelectorAll("button, a.ghost")].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 44).length);
    check(small === 0, "every button is at least 44px tall");
    check(!bodies.some((b) => /baselineKwh|actualKwh/.test(b)), "no reading ever reaches the browser");

    await page.goto(`${base}/proof`);
    await page.locator(".proof-card").first().waitFor();
    check((await overflow()) <= 0, "proof page: no horizontal overflow");
    await shot("5-proof", { fullPage: true });
    await audit(page, "proof page");
    check(problems.length === 0, `no console errors ${problems.join(" | ")}`);
    await page.close();
  }
} finally {
  await browser?.close();
  server.kill();
}
console.log(failures.length ? `${failures.length} check(s) failed` : "UI checks passed");
process.exit(failures.length ? 1 : 0);
