
// Hosted demo engine: same synthetic fixture and rules as the local cleartext
// simulation, running entirely in the browser. Nothing is encrypted here;
// secrecy is proven on BSC testnet, see proof.html.
const FIXTURE = { targetKwh: 200, pricePerKwh: 0.5, participants: [
  { label: "Unit A", capKwh: 100, baselineKwh: 100, actualKwh: 60 },
  { label: "Unit B", capKwh: 100, baselineKwh: 200, actualKwh: 140 },
  { label: "Unit C", capKwh: 100, baselineKwh: 80, actualKwh: 95 },
  { label: "Unit D", capKwh: 100, baselineKwh: 300, actualKwh: 150 },
  { label: "Unit E", capKwh: 100, baselineKwh: 90, actualKwh: 60 },
  { label: "Unit F", capKwh: 100, baselineKwh: 50, actualKwh: 30 },
]};
const fakeHash = (seed) => "0x" + [...seed].reduce((a,c)=>((a*31+c.charCodeAt(0))>>>0).toString(16).padStart(8,"0"),"").repeat(8).slice(0,64);
let sim;
function resetSim(targetKwh = FIXTURE.targetKwh) {
  sim = { round: `demo-${Date.now()}`, targetKwh, eventStarted: false, resolved: false,
    targetMet: null, refunded: false, attacks: {}, ledger: [],
    units: FIXTURE.participants.map((p,i)=>({ ...p, hasBaseline:false, hasActual:false, paid:false,
      baselineSeal:null, actualSeal:null, ownPayout:null })) };
  log("Round opened (simulation)");
}
const log = (step) => sim.ledger.push({ step, hash: fakeHash(step + sim.ledger.length) });
const saving = (u) => Math.max(0, Math.min(u.capKwh, u.baselineKwh - u.actualKwh));
function snapshot() {
  return { simulation: true, round: sim.round, state: sim.resolved ? "Resolved" : "Open",
    eventStarted: sim.eventStarted, targetKwh: sim.targetKwh, targets: [200, 300],
    totalCapKwh: 600, pricePerKwh: FIXTURE.pricePerKwh, targetMet: sim.targetMet,
    refunded: sim.refunded, attacks: sim.attacks, ledger: sim.ledger,
    units: sim.units.map(u=>({ label:u.label, capKwh:u.capKwh, hasBaseline:u.hasBaseline,
      hasActual:u.hasActual, paid:u.paid, baselineSeal:u.baselineSeal, actualSeal:u.actualSeal,
      ownPayout:u.ownPayout })) };
}
async function act(name, body) {
  await new Promise(r=>setTimeout(r,180));
  const u = sim.units[body.unit];
  if (name === "seal-baseline") { u.hasBaseline = true; u.baselineSeal = fakeHash(u.label+"base"+sim.round); log(`${u.label} sealed usual load`); }
  else if (name === "start-event") { sim.eventStarted = true; log("Peak event started"); }
  else if (name === "seal-actual") { u.hasActual = true; u.actualSeal = fakeHash(u.label+"peak"+sim.round); log(`${u.label} sealed peak reading`); }
  else if (name === "reveal") { sim.resolved = true;
    sim.targetMet = sim.units.reduce((s,x)=>s+saving(x),0) >= sim.targetKwh;
    log(`Public answer opened: target ${sim.targetMet ? "met" : "missed"}`); }
  else if (name === "pay") { sim.units.forEach(x=>{ x.paid = true; }); log("Six sealed payouts sent"); }
  else if (name === "refund") { sim.refunded = true; log("Pool returned to sponsor"); }
  else if (name === "view-own") { u.ownPayout = saving(u) * FIXTURE.pricePerKwh; }
  else if (name === "new-round") { resetSim(body.targetKwh); }
  else if (name === "attack") {
    sim.attacks[body.type] = { replay: "Rejected: AlreadySubmitted (same on testnet proof)",
      "double-claim": "Rejected: AlreadyPaid (same on testnet proof)",
      peek: "Refused: NotEntitledError (same on testnet proof)" }[body.type];
    log(`Attack tried: ${body.type} — rejected`);
  }
  return snapshot();
}
resetSim();
const $ = (id) => document.getElementById(id);
let state;
let busy = false;

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const short = (hex) => `${hex.slice(0, 10)}…`;

async function call(name, body = {}, working = "Working in the simulation…") {
  if (busy) return;
  busy = true;
  say(working);
  render();
  try {
    state = await act(name, body);
    say("");
  } catch (error) {
    say(error.message || "Simulation error.", true);
  } finally {
    busy = false;
    render();
  }
}

function say(text, isError = false) {
  $("status").textContent = text;
  $("status").classList.toggle("error", isError);
}

/** The single next step, shown on the big button in the chamber. */
function nextStep() {
  const units = state.units;
  const done = (flag) => units.filter((u) => u[flag]).length;
  if (done("hasBaseline") < units.length) {
    return { label: "Seal all usual-load readings", note: "Step 1 of 5", run: () => sealAll("seal-baseline", "hasBaseline") };
  }
  if (!state.eventStarted) {
    return { label: "Start the peak event", note: "Step 2 of 5 · usual loads are now locked", run: () => call("start-event") };
  }
  if (done("hasActual") < units.length) {
    return { label: "Seal all peak readings", note: "Step 3 of 5", run: () => sealAll("seal-actual", "hasActual") };
  }
  if (state.state !== "Resolved") {
    return { label: "Open the one answer", note: "Step 4 of 5 · only yes or no comes out", run: () => call("reveal", {}, "Asking for the one public answer…") };
  }
  if (state.targetMet) {
    return done("paid") < units.length
      ? { label: "Pay every unit privately", note: "Step 5 of 5", run: () => call("pay", {}, "Sending six sealed payments…") }
      : { label: "Run a new round", note: "Round complete. Open a unit's payout under Target & private payout.", run: () => newRound(state.targetKwh) };
  }
  return state.refunded
    ? { label: "Run a new round", note: "Target missed: nobody was paid, pool returned.", run: () => newRound(state.targets[0]) }
    : { label: "Return the pool to the sponsor", note: "Target missed: no unit is paid.", run: () => call("refund") };
}

async function sealAll(action, flag) {
  const { round } = state;
  for (const [unit, u] of state.units.entries()) {
    if (state.round !== round) return;
    if (!u[flag]) await call(action, { unit }, `Sealing ${u.label}…`);
    if (!state.units[unit][flag]) return; // the error is on screen
  }
}

const newRound = (targetKwh) => call("new-round", { targetKwh }, "Opening a new sealed round…");

function seal(kind, handle) {
  const label = kind === "baseline" ? "Usual" : "Peak";
  if (!handle) return el("span", { className: "slot empty" }, `${label}: —`);
  return el("span", { className: "slot sealed", title: `Sealed handle ${handle}` }, el("i", { className: "wax", ariaHidden: "true" }), `${label} sealed `, el("code", { textContent: short(handle) }));
}

function renderUnits() {
  $("units").replaceChildren(
    ...state.units.map((u, unit) => {
      const action = !u.hasBaseline ? "seal-baseline" : state.eventStarted && !u.hasActual ? "seal-actual" : null;
      const item = el("li", { className: "envelope" },
        el("h3", {}, u.label, el("small", { textContent: ` cap ${u.capKwh} kWh` })),
        el("div", { className: "slots" }, seal("baseline", u.baselineSeal), seal("actual", u.actualSeal)));
      if (action) {
        const button = el("button", { type: "button", className: "ghost", textContent: "Seal", disabled: busy });
        button.setAttribute("aria-label", `Seal ${u.label}'s ${action === "seal-baseline" ? "usual-load" : "peak"} reading`);
        button.addEventListener("click", () => call(action, { unit }, `Sealing ${u.label}…`));
        item.append(button);
      }
      return item;
    }),
  );
}

function renderPayouts() {
  $("payouts").replaceChildren(
    ...state.units.map((u, unit) => {
      let content;
      if (u.ownPayout !== null) {
        content = el("span", { className: "amount" }, el("b", { textContent: u.ownPayout.toFixed(2) }), ` cUSDT · opened with ${u.label}'s key`);
      } else if (u.paid) {
        content = el("button", { type: "button", className: "ghost", textContent: `Open as ${u.label}`, disabled: busy });
        content.addEventListener("click", () => call("view-own", { unit }, `${u.label} is opening its own payout…`));
      } else {
        content = el("span", { className: "muted", textContent: state.targetMet === false ? "not paid" : "waiting" });
      }
      return el("li", {}, el("span", { className: "who", textContent: u.label }),
        u.paid && u.ownPayout === null ? el("span", { className: "redacted", title: "Sealed amount", textContent: "▮▮▮▮" }) : "", content);
    }),
  );
}

function point(value, radius) {
  const angle = Math.PI * (1 - value / state.totalCapKwh);
  return [200 + radius * Math.cos(angle), 200 - radius * Math.sin(angle)];
}

function renderDial() {
  const { targetKwh, totalCapKwh, targetMet } = state;
  const [x1, y1] = point(targetKwh, 138);
  const [x2, y2] = point(targetKwh, 182);
  for (const [k, v] of Object.entries({ x1, y1, x2, y2 })) $("dial-target").setAttribute(k, v);
  const [lx, ly] = point(targetKwh, 198);
  $("dial-target-label").setAttribute("x", lx);
  $("dial-target-label").setAttribute("y", ly);
  $("dial-target-label").textContent = `target ${targetKwh}`;
  $("dial-max").textContent = totalCapKwh;

  // The band only ever says which side of the target the total is on.
  let band = "";
  if (targetMet !== null) {
    const [from, to] = targetMet ? [targetKwh, totalCapKwh] : [0, targetKwh];
    const [ax, ay] = point(from, 160);
    const [bx, by] = point(to, 160);
    band = `M ${ax} ${ay} A 160 160 0 0 1 ${bx} ${by}`;
  }
  $("dial-band").setAttribute("d", band);
  $("dial-band").classList.toggle("missed", targetMet === false);

  $("count").textContent = state.units.filter((u) => u.hasActual).length;
  $("count-of").textContent = state.units.length;
  $("where").textContent =
    targetMet === null ? "" : targetMet
      ? `The total is ${targetKwh} kWh or more. It is not published, but the sponsor can work it out from the money left over.`
      : `The total is below ${targetKwh} kWh. Nothing was paid, so the sponsor learns no more than that.`;
  const verdict = $("verdict");
  verdict.textContent = targetMet === null ? "Total: sealed" : targetMet ? "Target met" : "Target missed";
  verdict.className = `verdict ${targetMet === null ? "" : targetMet ? "met" : "missed"}`;
}

function render() {
  if (!state) return;
  renderUnits();
  renderDial();
  renderPayouts();
  $("target-kwh").textContent = state.targetKwh;
  $("price").textContent = state.pricePerKwh.toFixed(2);
  $("pool").textContent = (state.pricePerKwh * state.totalCapKwh).toFixed(0);
  document.querySelector(".rounds").replaceChildren(
    ...state.targets.map((t) => {
      const button = el("button", { type: "button", className: "ghost", textContent: `New round: ${t} kWh`, disabled: busy });
      button.addEventListener("click", () => newRound(t));
      return button;
    }),
  );
  const step = nextStep();
  const next = $("next");
  next.textContent = busy ? "Working…" : step.label;
  next.disabled = busy;
  next.onclick = step.run;
  $("next-note").textContent = step.note;
  // Each attack is offered only when it would exercise the protection it is named after.
  const [a] = state.units;
  const ready = {
    replay: state.state === "Open" && (state.eventStarted ? a.hasActual : a.hasBaseline),
    "double-claim": a.paid,
    peek: a.paid,
  };
  for (const button of document.querySelectorAll("[data-attack]")) button.disabled = busy || !ready[button.dataset.attack];
  const when = { replay: "Available after Unit A seals, until the answer is opened.", "double-claim": "Available after payout.", peek: "Available after payout." };
  for (const type of ["replay", "double-claim", "peek"]) {
    $(`out-${type}`).textContent = state.attacks[type] ?? (ready[type] ? "" : when[type]);
    $(`out-${type}`).classList.toggle("waiting", !state.attacks[type]);
  }
  $("ledger").replaceChildren(
    ...state.ledger.slice().reverse().map((t) => el("li", {}, el("span", { textContent: t.step }), el("code", { textContent: short(t.hash) }))),
  );
}

for (const button of document.querySelectorAll("[data-attack]")) {
  button.addEventListener("click", () => call("attack", { type: button.dataset.attack }, "Trying the attack…"));
}

// Guided balloons
const TOUR = [
  ["readings", "Sealed at the meter", "Each unit's meter locks its readings before they leave. With real encryption, other tenants, the manager and the chain only see a seal."],
  ["chamber", "Added while locked", "The contract works out each saving and the total without opening anything. The total is never published; the sponsor can infer it from the refund."],
  ["target", "One public answer", "Only yes or no comes out: did the site save at least the target? The sponsor's pool is public."],
  ["payout", "Paid in private", "If yes, each unit is paid for its own saving. Only that unit can open its amount."],
];
let step = -1;

function place() {
  if (step < 0) return;
  const balloon = $("balloon");
  const anchor = $(TOUR[step][0]).getBoundingClientRect();
  if (window.innerWidth < 900) {
    balloon.removeAttribute("style"); // docked at the bottom by CSS
    return;
  }
  const width = balloon.offsetWidth;
  const side = anchor.right + width + 24 <= window.innerWidth ? "right" : "left";
  const left = side === "right" ? anchor.right + 20 : Math.max(anchor.left - width - 20, 12);
  const top = Math.min(Math.max(anchor.top + 30, 12), window.innerHeight - balloon.offsetHeight - 12);
  balloon.dataset.side = side;
  balloon.style.left = `${left + window.scrollX}px`;
  balloon.style.top = `${top + window.scrollY}px`;
}

function show(index) {
  document.querySelector(".spot")?.classList.remove("spot");
  step = index;
  const balloon = $("balloon");
  balloon.hidden = step < 0;
  if (step < 0) {
    localStorage.setItem("sealedflex-tour", "seen");
    return;
  }
  const [id, title, text] = TOUR[step];
  $(id).classList.add("spot");
  $("balloon-step").textContent = `How it works · ${step + 1} of ${TOUR.length}`;
  $("balloon-title").textContent = title;
  $("balloon-text").textContent = text;
  $("tour-back").disabled = step === 0;
  $("tour-next").textContent = step === TOUR.length - 1 ? "Start" : "Next";
  $(id).scrollIntoView({ block: window.innerWidth < 900 ? "start" : "nearest" });
  place();
}

$("tour-open").addEventListener("click", () => {
  show(0);
  $("tour-next").focus();
});
$("tour-next").addEventListener("click", () => show(step === TOUR.length - 1 ? -1 : step + 1));
$("tour-back").addEventListener("click", () => show(step - 1));
$("tour-close").addEventListener("click", () => show(-1));
document.addEventListener("keydown", (event) => event.key === "Escape" && step >= 0 && show(-1));
window.addEventListener("resize", place);

state = snapshot();
say("");
render();
if (!localStorage.getItem("sealedflex-tour")) show(0);
