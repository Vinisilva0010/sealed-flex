const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const link = (href, text) => el("a", { href, textContent: text, rel: "noreferrer", target: "_blank" });
const address = (a) => link(`https://testnet.bscscan.com/address/${a}`, a);
const card = (stamp, tone, title, ...body) =>
  el("section", { className: "bill proof-card" }, el("p", { className: `stamp ${tone}`, textContent: stamp }), el("h2", { textContent: title }), ...body);
const facts = (rows) => el("dl", {}, ...rows.flatMap(([k, v]) => [el("dt", { textContent: k }), el("dd", {}, v)]));

try {
  const load = async (f) => { try { const r = await fetch(f); return r.ok ? await r.json() : null; } catch { return null; } };
  const [preflight, estimate, testnet] = await Promise.all([load("bsc-testnet-preflight.json"), load("bsc-testnet-estimate.json"), load("bsc-testnet.json")]);
  const cards = [];
  if (preflight) {
    cards.push(card("Real · BSC testnet", "met", "Encryption and input check on chain 97",
      el("p", { textContent: "Zama's hosted relayer encrypted a synthetic value. Zama's deployed FHEVMExecutor accepted the proof for its bound address and user, and refused it for one other user and one other address. Read-only calls: no transaction was sent in this preflight. The full SealedFlex round below ran later on the same chain." }),
      facts([
        ["Checked at", preflight.checkedAt], ["Block", preflight.blockNumber], ["Zama verifier", address(preflight.executor)],
        ["Ciphertext handle", preflight.handle], ["Bound address and user", preflight.boundContractAndUser],
        ["Another user", preflight.otherUser], ["Another address", preflight.otherContract],
      ])));
  }
  if (testnet) {
    cards.push(card("Real · BSC testnet", "met", "Full sealed round",
      el("p", { textContent: testnet.description }),
      facts([
        ["Checked at", testnet.checkedAt], ["Chain", String(testnet.chainId)],
        ["Round", address(testnet.contracts.round)], ["Factory", address(testnet.contracts.factory)],
        ["Confidential token (mock)", address(testnet.contracts.confidentialToken)],
        ["Target", `${testnet.publicResult.targetKwh} kWh`], ["Target met (KMS boolean)", String(testnet.publicResult.targetMet)],
        ["Transactions", String(testnet.transactions.length)],
        ["Replay, same participant", testnet.attacks.replay.sameParticipantAgain],
        ["Replay, another participant", testnet.attacks.replay.byAnotherParticipant],
        ["Double claim", testnet.attacks.doubleClaim], ["Outsider decryption", testnet.attacks.outsiderDecrypt],
        ["Limits", "Participants, meters, readings and money are synthetic; MockUSDT/cUSDTMock have no value."],
      ]),
      el("ol", {}, ...testnet.transactions.map((t) => el("li", {}, `${t.step} — `, link(`https://testnet.bscscan.com/tx/${t.hash}`, t.hash))))));
  } else {
    cards.push(card("Not yet proven", "missed", "Encrypted total, public answer and private payout on testnet",
      el("p", { textContent: "These steps have not run on BSC testnet in this environment; so far they run only in the local simulation." }),
      estimate ? facts([
        ["Total gas (measured on a fork, decryption step estimated)", estimate.totalGas.toLocaleString("en-US")],
        ["Balance required", `${estimate.requiredBalanceTbnb} tBNB`], ["Measured at", estimate.checkedAt],
      ]) : ""));
  }
  cards.push(card("Simulation", "sim-stamp", "The meter room demo",
    el("p", { textContent: "In-browser simulation of the same round logic and permission rules. It proves the flow, not secrecy; secrecy ran on BSC testnet above. Units, meters, readings and money are synthetic." })));
  document.getElementById("proof").replaceChildren(...cards);
} catch {
  document.getElementById("proof").textContent = "Could not load the evidence files.";
}
