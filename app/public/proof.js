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
  const { preflight, estimate, testnet } = await (await fetch("/api/proof")).json();
  const cards = [];
  if (preflight) {
    cards.push(card("Real · BSC testnet", "met", "Encryption and input check on chain 97",
      el("p", { textContent: "Zama's hosted relayer encrypted a synthetic value. Zama's deployed FHEVMExecutor accepted the proof for its bound address and user, and refused it for one other user and one other address. Read-only calls: no transaction was sent, and no SealedFlex contract is deployed on testnet yet." }),
      facts([
        ["Checked at", preflight.checkedAt], ["Block", preflight.blockNumber], ["Zama verifier", address(preflight.executor)],
        ["Ciphertext handle", preflight.handle], ["Bound address and user", preflight.boundContractAndUser],
        ["Another user", preflight.otherUser], ["Another address", preflight.otherContract],
      ])));
  }
  if (testnet) {
    cards.push(card("Real · BSC testnet", "met", "Full sealed round",
      el("p", { textContent: testnet.description }),
      facts([["Round", address(testnet.contracts.round)], ["Target met", String(testnet.publicResult.targetMet)]]),
      el("ol", {}, ...testnet.transactions.map((t) => el("li", {}, `${t.step} — `, link(`https://testnet.bscscan.com/tx/${t.hash}`, t.hash))))));
  } else {
    cards.push(card("Not yet proven", "missed", "Encrypted total, public answer and private payout on testnet",
      el("p", { textContent: "The disposable wallet is funded, but the owner has not run the full proof yet. These steps have not run on BSC testnet; so far they run only in the local simulation." }),
      estimate ? facts([
        ["Total gas (measured on a fork, decryption step estimated)", estimate.totalGas.toLocaleString("en-US")],
        ["Balance required", `${estimate.requiredBalanceTbnb} tBNB`], ["Measured at", estimate.checkedAt],
      ]) : ""));
  }
  cards.push(card("Simulation", "sim-stamp", "The meter room demo",
    el("p", { textContent: "Same contracts and SDK calls on a local chain with Zama's cleartext stack. It proves logic and permissions, not secrecy. Units, meters, readings and money are synthetic." })));
  document.getElementById("proof").replaceChildren(...cards);
} catch {
  document.getElementById("proof").textContent = "Could not load the evidence. Run ./scripts/dev.sh again.";
}
