// Local demo server. Runs ONLY against the local cleartext stack: a SIMULATION, nothing is encrypted.
// Readings never leave this process: the browser receives seals (handles), flags and public results.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { createEnv, root } from "../scripts/lib/env.mjs";
import { Round, STATES, fixture } from "../scripts/lib/round.mjs";

const PORT = Number(process.env.PORT || 4173);
const TARGETS = [fixture.targetKwh, 300];
const env = await createEnv("local", { rpcUrl: process.env.LOCAL_RPC_URL });
const all = fixture.participants.map((_, i) => i);
let round;
let session;
let queue = Promise.resolve();
let counter = 0;

async function newRound(targetKwh = TARGETS[0]) {
  const { usdt, token, factory } = round?.state ?? {};
  const state = { usdt, token, factory, runId: `${Date.now()}-${++counter}` };
  const next = new Round(env, state, () => {}, { targetKwh });
  await next.setup({ baselineSeconds: 86_400, readingSeconds: 172_800 });
  round = next;
  session = { targetKwh, eventStarted: false, attacks: {}, revealed: {} };
}

async function snapshot() {
  const stateName = STATES[Number(await round.read("state"))];
  const units = await Promise.all(
    round.participants.map(async (p, i) => {
      const who = [p.account.address];
      const [hasBaseline, hasActual, paid] = await Promise.all(
        ["hasBaseline", "hasActual", "paid"].map((f) => round.read(f, who)),
      );
      return {
        label: p.label,
        address: p.account.address,
        capKwh: p.capKwh,
        hasBaseline,
        hasActual,
        paid,
        baselineSeal: hasBaseline ? round.state.sealed[`${i}:baseline`].handle : null,
        actualSeal: hasActual ? round.state.sealed[`${i}:actual`].handle : null,
        ownPayout: session.revealed[i] ?? null,
      };
    }),
  );
  return {
    simulation: true,
    round: round.state.round,
    state: stateName,
    eventStarted: session.eventStarted,
    targetKwh: session.targetKwh,
    targets: TARGETS,
    totalCapKwh: fixture.participants.reduce((sum, p) => sum + p.capKwh, 0),
    pricePerKwh: fixture.pricePerKwhTokenUnits / 1e6,
    targetMet: stateName === "Resolved" ? await round.read("targetMet") : null,
    refunded: await round.read("refunded"),
    units,
    attacks: session.attacks,
    ledger: round.state.txs.map(({ step, hash }) => ({ step, hash })),
  };
}

const unit = (body) => {
  if (!all.includes(body.unit)) throw new UserError("Unknown unit.");
  return body.unit;
};
class UserError extends Error {}
const need = (ok, message) => {
  if (!ok) throw new UserError(message);
};
const read = (name, args) => round.read(name, args);
const stateIs = async (name) => STATES[Number(await read("state"))] === name;
const sealedCount = async (flag) =>
  (await Promise.all(round.participants.map((p) => read(flag, [p.account.address])))).filter(Boolean).length;

const actions = {
  async "new-round"(body) {
    need(TARGETS.includes(body.targetKwh), "Unknown target.");
    await newRound(body.targetKwh);
  },
  async "seal-baseline"(body) {
    need(!session.eventStarted, "The peak event has started: baselines are locked.");
    await round.submit(unit(body), "baseline");
  },
  async "start-event"() {
    need((await sealedCount("hasBaseline")) === all.length, "Seal all six baselines first.");
    await env.passTime(round.state.baselineDeadline);
    session.eventStarted = true;
  },
  async "seal-actual"(body) {
    need(session.eventStarted, "Start the peak event first.");
    await round.submit(unit(body), "actual");
  },
  async reveal() {
    need((await sealedCount("hasActual")) === all.length, "All six units must report first.");
    await round.close();
    await round.resolve();
  },
  async pay() {
    need((await stateIs("Resolved")) && (await read("targetMet")), "Payouts exist only when the target is met.");
    for (const i of all) await round.pay(i);
  },
  async refund() {
    need(await stateIs("Resolved"), "Nothing to return yet.");
    need(!(await read("targetMet")), "In this demo the pool is returned only when the target is missed.");
    need(!(await read("refunded")), "Already returned.");
    await round.refund();
  },
  async "view-own"(body) {
    const i = unit(body);
    need(await read("paid", [round.participants[i].account.address]), "This unit has not been paid yet.");
    session.revealed[i] = Number(await round.revealOwnPayout(i)) / 1e6;
  },
  async attack(body) {
    const paid = await read("paid", [round.participants[0].account.address]);
    if (body.type === "replay") {
      // Only meaningful while the round accepts readings, against the reading that is still in its window.
      const kind = session.eventStarted ? "actual" : "baseline";
      const sealed = await read(kind === "actual" ? "hasActual" : "hasBaseline", [round.participants[0].account.address]);
      need(sealed && (await stateIs("Open")), "Seal one of Unit A's readings, then try before the answer is opened.");
      const r = await round.replayAttempts(0, kind);
      session.attacks.replay = `Refused. Same unit again: already submitted (${r.sameParticipantAgain}). Another unit: meter signature does not match (${r.byAnotherParticipant}).`;
    } else if (body.type === "double-claim") {
      need(paid, "Pay the units first.");
      session.attacks["double-claim"] = `Refused: this unit was already paid (${await round.doubleClaimAttempt()}).`;
    } else if (body.type === "peek") {
      need(paid, "Pay the units first.");
      session.attacks.peek = `Refused: Unit B has no permission on that amount (${await round.outsiderDecryptAttempt(0, 1)}).`;
    } else {
      throw new UserError("Unknown attack.");
    }
  },
};

const readJson = (path) => (existsSync(`${root}${path}`) ? JSON.parse(readFileSync(`${root}${path}`, "utf8")) : null);
const proof = () => ({
  preflight: readJson("proof/bsc-testnet-preflight.json"),
  estimate: readJson("proof/bsc-testnet-estimate.json"),
  testnet: readJson("proof/bsc-testnet.json"),
});

const FONTS = "node_modules/@fontsource";
const files = {
  "/": ["app/public/index.html", "text/html; charset=utf-8"],
  "/proof": ["app/public/proof.html", "text/html; charset=utf-8"],
  "/styles.css": ["app/public/styles.css", "text/css"],
  "/icon.svg": ["app/public/icon.svg", "image/svg+xml"],
  "/app.js": ["app/public/app.js", "text/javascript"],
  "/proof.js": ["app/public/proof.js", "text/javascript"],
  "/slab-600.woff2": [`${FONTS}/zilla-slab/files/zilla-slab-latin-600-normal.woff2`, "font/woff2"],
  "/slab-700.woff2": [`${FONTS}/zilla-slab/files/zilla-slab-latin-700-normal.woff2`, "font/woff2"],
  "/sans-400.woff2": [`${FONTS}/public-sans/files/public-sans-latin-400-normal.woff2`, "font/woff2"],
  "/sans-600.woff2": [`${FONTS}/public-sans/files/public-sans-latin-600-normal.woff2`, "font/woff2"],
  "/sans-800.woff2": [`${FONTS}/public-sans/files/public-sans-latin-800-normal.woff2`, "font/woff2"],
};

const send = (res, status, type, body) => {
  res.writeHead(status, {
    "content-type": type,
    "cache-control": "no-store",
    "content-security-policy": "default-src 'self'",
    "x-content-type-options": "nosniff",
  });
  res.end(body);
};
const json = (res, status, value) => send(res, status, "application/json", JSON.stringify(value));

async function handle(req, res) {
  // Loopback only, and refuse other Host names (DNS rebinding).
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host || "")) return json(res, 403, { error: "forbidden" });
  const { pathname } = new URL(req.url, "http://localhost");
  if (req.method === "GET") {
    if (pathname === "/api/state") return json(res, 200, await (queue = queue.then(snapshot, snapshot)));
    if (pathname === "/api/proof") return json(res, 200, proof());
    const file = files[pathname];
    if (!file) return json(res, 404, { error: "not found" });
    return send(res, 200, file[1], await readFile(`${root}${file[0]}`));
  }
  const name = pathname.replace(/^\/api\//, "");
  // Requiring JSON forces a CORS preflight, so other sites cannot drive the demo.
  if (req.method !== "POST" || !Object.hasOwn(actions, name) || req.headers["content-type"] !== "application/json") {
    return json(res, 404, { error: "not found" });
  }
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1000) return json(res, 413, { error: "too large" });
  }
  // One chain action at a time.
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    body = null;
  }
  if (typeof body !== "object" || body === null) return json(res, 400, { error: "Bad request." });
  const run = async () => {
    need(body.round === round.state.round, "A new round was opened elsewhere. Showing it now.");
    await actions[name](body);
    return snapshot();
  };
  queue = queue.then(run, run);
  json(res, 200, await queue);
}

await newRound();
createServer((req, res) =>
  handle(req, res).catch((error) => {
    const expected = error instanceof UserError;
    if (!expected) console.error(`${req.method} ${req.url} failed: ${error.shortMessage || error.message}`);
    json(res, expected ? 409 : 500, { error: expected ? error.message : "The local chain call failed. See the terminal." });
  }),
)
  .on("error", (error) => {
    console.error(error.code === "EADDRINUSE" ? `Port ${PORT} is busy. Run: PORT=4300 ./scripts/dev.sh` : error.message);
    process.exit(1);
  })
  .listen(PORT, "127.0.0.1", () => {
    console.log(`\nSealedFlex demo (SIMULATION, nothing is encrypted): http://127.0.0.1:${PORT}\nPress Ctrl+C to stop.`);
  });
