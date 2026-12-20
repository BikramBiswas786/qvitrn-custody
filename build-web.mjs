#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { runTreasurySimulation } from "./simulate.mjs";
import { INDEXERS, TREASURY_CONTRACTS } from "./verify-live.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DOCS_DIR = resolve(HERE, "docs");

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function buildHtml(bundle, contracts) {
  const d = bundle.drill;
  const k = bundle.keelCardanoEvidence;
  const h7 = bundle.recordedEvidence.hybrid7Preprod;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Q-VITRN Treasury Continuity Pilot — Live Read-Only Verifier</title>
  <style>
    :root { --bg: #0b1020; --panel: #131b31; --border: #253252; --text: #e6ecf8; --muted: #9aa8c7; --accent: #c4b5fd; --ok: #4ade80; --warn: #fbbf24; --bad: #f87171; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: var(--bg); color: var(--text); line-height: 1.5; }
    main { max-width: 1020px; margin: 0 auto; padding: 2rem 1.25rem 3.5rem; }
    h1 { font-size: 1.75rem; margin: 0 0 0.5rem; }
    h2 { font-size: 1.15rem; margin: 1.75rem 0 0.75rem; color: var(--accent); }
    p, li { color: var(--muted); }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.86em; color: var(--text); background: #0f172a; padding: 0.12rem 0.35rem; border-radius: 4px; }
    .badge { display: inline-block; font-size: 0.75rem; font-weight: 600; padding: 0.2rem 0.55rem; border-radius: 999px; border: 1px solid var(--border); background: var(--panel); color: var(--accent); margin-right: 0.4rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(270px, 1fr)); gap: 0.9rem; margin-top: 1rem; }
    .card { background: var(--panel); border: 1px solid var(--border); border-radius: 10px; padding: 1rem; }
    .card h3 { margin: 0 0 0.4rem; font-size: 0.98rem; color: var(--text); }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.8rem; word-break: break-all; color: var(--text); }
    .actions { display: flex; flex-wrap: wrap; gap: 0.75rem; margin: 1.25rem 0; }
    button, a.btn { appearance: none; border: 1px solid var(--accent); background: #261b47; color: var(--text); padding: 0.6rem 1rem; border-radius: 8px; font-weight: 600; font-size: 0.9rem; cursor: pointer; text-decoration: none; }
    button:hover, a.btn:hover { background: #362763; }
    table { width: 100%; border-collapse: collapse; margin-top: 0.75rem; background: var(--panel); border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
    th, td { text-align: left; padding: 0.65rem 0.75rem; border-bottom: 1px solid var(--border); font-size: 0.86rem; }
    th { color: var(--muted); font-weight: 600; }
    .ok { color: var(--ok); font-weight: 600; }
    .warn { color: var(--warn); font-weight: 600; }
    .bad { color: var(--bad); font-weight: 600; }
    .limits { background: #181a2b; border: 1px solid #3c365c; border-radius: 10px; padding: 1rem 1.2rem; margin-top: 1rem; }
    footer { margin-top: 2.5rem; font-size: 0.82rem; color: var(--muted); border-top: 1px solid var(--border); padding-top: 1rem; }
  </style>
</head>
<body>
  <main>
    <div>
      <span class="badge">TESTNET ONLY</span>
      <span class="badge">READ-ONLY VERIFIER</span>
      <span class="badge">DEAD-OPERATOR RECOVERY &amp; ROTATION</span>
    </div>
    <h1>Q-VITRN Treasury Continuity Pilot — Dead-Operator Recovery &amp; Verifier-Key Rotation Verifier</h1>
    <p>Standalone browser verifier combining Cardano Preprod Keel dead-man recovery (Aiken <code>v0.2.0</code> Winternitz blake2b-256 + off-chain ML-DSA-65 custody) with Midnight <code>hybrid-7</code> 2-of-3 committee verifier-key rotation. Read-only indexer queries only; zero wallet keys or chain writes.</p>

    <div class="actions">
      <button id="runLiveBtn" type="button">Run Live Midnight Preprod &amp; Preview Indexer Check</button>
      <button id="downloadBtn" type="button">Download Deterministic JSON Drill Bundle</button>
      <a class="btn" href="./evidence.json" target="_blank" rel="noopener">Open Raw evidence.json</a>
    </div>

    <h2>Verified Treasury Continuity Evidence Snapshot</h2>
    <div class="grid">
      <div class="card">
        <h3>Keel Cardano Preprod Dead-Man Recovery</h3>
        <div class="mono">lock: ${escapeHtml(k.lockTx)}</div>
        <div class="mono" style="margin-top:0.35rem;">recover: ${escapeHtml(k.recoverTx)}</div>
        <p style="margin:0.4rem 0 0;"><code>${escapeHtml(k.validatorVersion)}</code> · Recomputed <code>midnightBound</code>: <span class="ok">${escapeHtml(String(k.recomputedMidnightBoundMatch))}</span></p>
      </div>
      <div class="card">
        <h3>Off-Chain ML-DSA-65 Custody &amp; Heartbeat</h3>
        <div class="mono">mldsa commit: ${escapeHtml(k.mldsaCommit)}</div>
        <div class="mono" style="margin-top:0.35rem;">keel_heartbeat: ${escapeHtml(k.keelAttestContract)}</div>
        <p style="margin:0.4rem 0 0;"><code>${escapeHtml(k.mldsaAlg)}</code> (<code>${escapeHtml(k.mldsaScript)}</code>, off-chain only)</p>
      </div>
      <div class="card">
        <h3>Midnight hybrid-7 Preprod Rotation</h3>
        <div class="mono">contract: ${escapeHtml(h7.contract)}</div>
        <p style="margin:0.35rem 0 0;">Run <code>${escapeHtml(String(h7.runId))}</code> · Block <code>${escapeHtml(String(h7.block))}</code> · <span class="ok">${escapeHtml(String(h7.stepsPassed))}/${escapeHtml(String(h7.stepsTotal))} steps passed</span></p>
      </div>
      <div class="card">
        <h3>Simulated Quorum Drill &amp; Bundle SHA-256</h3>
        <p style="margin:0.2rem 0;">Policy: <code>${escapeHtml(String(d.threshold))}-of-${escapeHtml(String(d.committeeSize))}</code> · Rotation: <code>${escapeHtml(d.initialVerifierKeyId)} -&gt; ${escapeHtml(d.rotatedVerifierKeyId)}</code></p>
        <div class="mono" style="margin-top:0.35rem;">manifestSha256: ${escapeHtml(bundle.manifestSha256)}</div>
      </div>
    </div>

    <h2>Live Read-Only Midnight Preprod &amp; Preview Indexer Checks</h2>
    <p id="liveStatus">Click <strong>Run Live Midnight Preprod &amp; Preview Indexer Check</strong> to query all five canonical contracts directly from your browser.</p>
    <table>
      <thead>
        <tr><th>Contract</th><th>Network</th><th>Address</th><th>Expected Authority</th><th>Observed Live</th><th>State Bytes</th><th>Status</th></tr>
      </thead>
      <tbody id="liveRows"></tbody>
    </table>

    <h2>Honest Technical Limits</h2>
    <div class="limits">
      <ul>
        <li><strong>Testnet evidence &amp; simulation only:</strong> Cardano Preprod and Midnight Preprod/Preview only (<code>mainnet: false</code>).</li>
        <li><strong>Cryptographic boundary:</strong> Midnight Compact circuits prove over an elliptic-curve zk-SNARK and maintenance authority uses classical Ed25519. Cardano Keel uses a Winternitz blake2b-256 cold recovery path and Ed25519 hot path. ML-DSA-65 (<code>off-chain/scripts/pq.mjs</code>) is off-chain custody only (<code>mlDsaOnChain: false</code>, not FIPS 140-3, not a quantum-safe ledger).</li>
        <li><strong>Review &amp; audit status:</strong> Specification draft MIP #462 is open for review (not accepted), and an independent third-party security audit is required before any mainnet deployment or production treasury funds.</li>
      </ul>
    </div>

    <footer>
      Bikram Biswas (<code>BikramBiswas786</code>) · Repository: <a href="https://github.com/BikramBiswas786/qvitrn-custody" style="color:var(--accent);">BikramBiswas786/qvitrn-custody</a>
    </footer>
  </main>

  <script>
    const INDEXERS = ${JSON.stringify(INDEXERS)};
    const CONTRACTS = ${JSON.stringify(contracts)};
    const RECEIPT = ${JSON.stringify(bundle)};
    const QUERY = "query($a: HexEncoded!) { contract(address: $a) { address state maintenanceAuthority { threshold counter committee { kind } } } }";

    const rowsEl = document.getElementById("liveRows");
    const statusEl = document.getElementById("liveStatus");

    function renderRows(results) {
      rowsEl.innerHTML = "";
      for (const item of results) {
        const tr = document.createElement("tr");
        const exp = item.expectedAuthority.threshold + "-of-" + item.expectedAuthority.committeeLength + " (c>=" + item.expectedAuthority.minCounter + ")";
        const obs = item.observed ? (item.observed.threshold + "-of-" + item.observed.committeeLength + " (c=" + item.observed.counter + ")") : (item.error || "pending");
        const cls = item.status === "pass" ? "ok" : (item.status === "pending" ? "warn" : "bad");
        tr.innerHTML =
          "<td><code>" + item.id + "</code></td>" +
          "<td><code>" + item.network + "</code></td>" +
          "<td><code>" + item.address.slice(0, 14) + "…</code></td>" +
          "<td>" + exp + "</td>" +
          "<td>" + obs + "</td>" +
          "<td>" + (item.stateBytes ?? "-") + "</td>" +
          "<td class='" + cls + "'>" + item.status + "</td>";
        rowsEl.appendChild(tr);
      }
    }

    renderRows(CONTRACTS.map((c) => ({ ...c, status: "pending" })));

    document.getElementById("runLiveBtn").addEventListener("click", async () => {
      statusEl.textContent = "Querying Midnight Preprod & Preview indexers (read-only)...";
      const out = [];
      for (const c of CONTRACTS) {
        try {
          const res = await fetch(INDEXERS[c.network], {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ query: QUERY, variables: { a: c.address } }),
          });
          if (!res.ok) throw new Error("HTTP " + res.status);
          const body = await res.json();
          const ct = body.data && body.data.contract;
          if (!ct || !ct.state) throw new Error("No contract state");
          const auth = ct.maintenanceAuthority || {};
          const committeeLength = Array.isArray(auth.committee) ? auth.committee.length : null;
          const ok = auth.threshold === c.expectedAuthority.threshold && committeeLength === c.expectedAuthority.committeeLength && auth.counter >= c.expectedAuthority.minCounter;
          out.push({ ...c, observed: { threshold: auth.threshold, committeeLength, counter: auth.counter }, stateBytes: ct.state.length / 2, status: ok ? "pass" : "fail" });
        } catch (err) {
          out.push({ ...c, error: String(err.message || err), status: "error" });
        }
      }
      renderRows(out);
      const passed = out.filter((x) => x.status === "pass").length;
      statusEl.textContent = "Live check finished: " + passed + "/" + out.length + " Midnight contracts passed.";
    });

    document.getElementById("downloadBtn").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(RECEIPT, null, 2) + "\\n"], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "qvitrn-custody-drill-bundle.json";
      a.click();
      URL.revokeObjectURL(url);
    });
  </script>
</body>
</html>
`;
}

export function runBuildWeb(options = {}) {
  const docsDir = options.docsDir ? resolve(options.docsDir) : DEFAULT_DOCS_DIR;
  const { bundle } = runTreasurySimulation({ writeFiles: false });
  const html = buildHtml(bundle, TREASURY_CONTRACTS);

  mkdirSync(docsDir, { recursive: true });
  const htmlPath = join(docsDir, "index.html");
  const jsonPath = join(docsDir, "evidence.json");
  writeFileSync(htmlPath, html, "utf8");
  writeFileSync(jsonPath, `${JSON.stringify(bundle, null, 2)}\n`, "utf8");

  return { htmlPath, jsonPath, manifestSha256: bundle.manifestSha256 };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const res = runBuildWeb();
  console.log(JSON.stringify({ ok: true, ...res }, null, 2));
}
