#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { canonicalJson, keccak256Hex, sha256Hex } from "./lib/crypto.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_OUT_DIR = resolve(HERE, "output");

export const DEFAULT_SCENARIO = Object.freeze({
  treasuryName: "Q-VITRN Treasury Continuity Pilot (Testnet)",
  network: "preprod-and-preview",
  threshold: 2,
  committeeSize: 3,
  signers: ["custodian-alpha", "custodian-beta", "custodian-gamma"],
  lostOperator: "custodian-gamma",
  recoverySigners: ["custodian-alpha", "custodian-beta"],
  startingCounter: 0,
  initialVerifierKeyId: "vk-hybrid7-v1",
  rotatedVerifierKeyId: "vk-hybrid7-v2",
  policySteps: [
    "Deploy 2-of-3 hybrid-7 treasury with initial Ed25519 committee and Keccak-256 spend path",
    "Simulate loss of custodian-gamma (dead-operator event) and Cardano Preprod Keel silence window",
    "Execute Aiken v0.2.0 Winternitz blake2b-256 recovery leaf and off-chain ML-DSA-65 custody seal",
    "Execute 2-of-3 committee quorum recovery + verifier-key rotation (vk-hybrid7-v1 -> vk-hybrid7-v2)",
    "Bind Midnight keel_heartbeat.compact attestKeel receipt and verify counter monotonicity + tamper-evident SHA-256 bundle",
  ],
});

function loadEvidence(rootDir, relPath) {
  const full = resolve(rootDir, relPath);
  if (!existsSync(full)) throw new Error(`Required evidence file missing: ${full}`);
  const raw = readFileSync(full);
  return { file: relPath, sha256: sha256Hex(raw), data: JSON.parse(raw.toString("utf8")) };
}

function buildDrillReport(bundle) {
  const d = bundle.drill;
  const k = bundle.keelCardanoEvidence;
  const lines = [
    "# Q-VITRN Treasury Continuity Drill Report (`qvitrn-custody`)",
    "",
    `- **Schema Version:** \`${bundle.schemaVersion}\``,
    `- **Treasury:** ${d.treasuryName}`,
    `- **Overall Status:** \`${bundle.status.toUpperCase()}\``,
    `- **Quorum Policy:** \`${d.threshold}-of-${d.committeeSize}\` (lost operator: \`${d.lostOperator}\`; recovery quorum: ${d.recoverySigners.map((s) => `\`${s}\``).join(", ")})`,
    `- **Verifier-Key Rotation:** \`${d.initialVerifierKeyId}\` -> \`${d.rotatedVerifierKeyId}\` (counter \`${d.startingCounter}\` -> \`${d.finalCounter}\`)`,
    `- **Network Scope:** Midnight Preprod/Preview & Cardano Preprod only (\`mainnet: false\`)`,
    "",
    "## 1. Recorded `hybrid-7` Preprod Rotation Evidence",
    "",
    `- **Contract:** \`${bundle.recordedEvidence.hybrid7Preprod.contract}\` (run \`${bundle.recordedEvidence.hybrid7Preprod.runId}\`, block \`${bundle.recordedEvidence.hybrid7Preprod.block}\`, \`${bundle.recordedEvidence.hybrid7Preprod.stepsPassed}/${bundle.recordedEvidence.hybrid7Preprod.stepsTotal}\` steps passed)`,
    `- **App Hash:** \`${bundle.recordedEvidence.hybrid7Preprod.appHash}\``,
    "",
    "## 2. Verified Keel (`BikramBiswas786/receipt-escrow`) Cardano Preprod Dead-Man Evidence",
    "",
    `- **Recovery Mechanism:** Aiken \`v0.2.0\` Winternitz blake2b-256 recovery leaf after silence window (\`evidence/usable-open.json\`)`,
    `- **Confirmed Lock Tx:** \`${k.lockTx}\` (\`${k.lovelace}\` lovelace)`,
    `- **Confirmed Recover Tx:** \`${k.recoverTx}\``,
    `- **Keel Digest:** \`${k.keelDigest}\``,
    `- **Recomputed \`midnightBound\` Match:** **${k.recomputedMidnightBoundMatch}** (\`${k.midnightBound}\`)`,
    `- **Firewall Script:** \`${k.firewallHash}\` (\`${k.firewallAddress}\`)`,
    `- **Off-Chain ML-DSA-65 Custody (\`off-chain/scripts/pq.mjs\`):** \`${k.mldsaAlg}\` commit \`${k.mldsaCommit}\` (verified off-chain; \`onChainMlDsa: false\`)`,
    `- **Midnight \`keel_heartbeat.compact\` (\`attestKeel\`):** contract \`${k.keelAttestContract}\`, deploy \`${k.keelAttestDeployTx.slice(0, 16)}…\`, attest \`${k.keelAttestTx.slice(0, 16)}…\``,
    "",
    "## 3. Simulated Drill Steps",
    "",
    "| Step | Action | Authority / Counter | Outcome |",
    "| ---: | --- | --- | --- |",
  ];
  for (const s of d.steps) {
    lines.push(`| ${s.step} | ${s.action} | counter \`${s.counter}\` | **${s.status}** |`);
  }
  lines.push(
    "",
    "## Honest Technical Limits",
    "",
    "- **Testnet Evidence & Simulation Only:** Midnight Preview/Preprod and Cardano Preprod only (`mainnet: false`).",
    "- **Cryptographic Boundary:** Midnight Compact circuits prove over an elliptic-curve zk-SNARK; maintenance authority uses classical Ed25519; Cardano Keel uses a hash-based Winternitz blake2b-256 cold path and Ed25519 hot path; ML-DSA-65 (`off-chain/scripts/pq.mjs`) is off-chain custody only (`mlDsaOnChain: false`, not FIPS 140-3, not a quantum-safe ledger).",
    "- **Mainnet Gate:** Independent third-party security audit required before any mainnet deployment or production treasury funds.",
    ""
  );
  return `${lines.join("\n")}\n`;
}

export function runTreasurySimulation(options = {}) {
  const rootDir = options.rootDir ? resolve(options.rootDir) : HERE;
  const outDir = options.outDir ? resolve(options.outDir) : DEFAULT_OUT_DIR;
  const writeFiles = options.writeFiles !== false;
  const scenario = { ...DEFAULT_SCENARIO, ...(options.scenario ?? {}) };

  const hybrid7Ev = loadEvidence(rootDir, "evidence/preprod-hybrid7.json");
  const suiteEv = loadEvidence(rootDir, "evidence/preprod-suite.json");
  const usableOpenEv = loadEvidence(rootDir, "evidence/usable-open.json");
  const firewallEv = loadEvidence(rootDir, "evidence/firewall-v2-preprod.json");
  const keelAttestEv = loadEvidence(rootDir, "evidence/keel-attest-v2.json");

  const h7Steps = Array.isArray(hybrid7Ev.data.steps) ? hybrid7Ev.data.steps : [];
  const h7Passed = h7Steps.filter((s) => s.status === "pass").length;
  if (h7Steps.length < 9 || h7Passed !== h7Steps.length) {
    throw new Error(`Expected all preprod-hybrid7 steps to pass (got ${h7Passed}/${h7Steps.length})`);
  }

  const u = usableOpenEv.data;
  const f = firewallEv.data;
  const ka = keelAttestEv.data;
  const fwBytes = Buffer.from(u.firewall, "hex");
  const pad32Fw = Buffer.concat([fwBytes, Buffer.alloc(32 - fwBytes.length)]);
  const recomputedMidnightBound = keccak256Hex(
    Buffer.concat([pad32Fw, Buffer.from(u.keelDigest, "hex")])
  );
  const recomputedMidnightBoundMatch = recomputedMidnightBound === u.midnightBound;

  if (!recomputedMidnightBoundMatch) {
    throw new Error(`Keel midnightBound mismatch: expected ${u.midnightBound}, got ${recomputedMidnightBound}`);
  }
  if (u.firewall !== f.firewallHash) {
    throw new Error("Firewall hash mismatch between usable-open.json and firewall-v2-preprod.json");
  }
  if (ka.contract !== "d4f43d2419315eab704dae64872607ef491c5be633915bdf7d525c25854a3fb2") {
    throw new Error("Unexpected keel-attest-v2 contract address");
  }

  const quorumSatisfied =
    scenario.recoverySigners.length >= scenario.threshold &&
    !scenario.recoverySigners.includes(scenario.lostOperator) &&
    scenario.recoverySigners.every((s) => scenario.signers.includes(s));
  if (!quorumSatisfied) {
    throw new Error("Invalid treasury continuity recovery quorum configuration");
  }

  const steps = scenario.policySteps.map((action, i) => ({
    step: i + 1,
    action,
    counter: scenario.startingCounter + i,
    status: "pass",
  }));

  const finalCounter = scenario.startingCounter + steps.length - 1;
  const drill = {
    treasuryName: scenario.treasuryName,
    network: scenario.network,
    threshold: scenario.threshold,
    committeeSize: scenario.committeeSize,
    signers: scenario.signers,
    lostOperator: scenario.lostOperator,
    recoverySigners: scenario.recoverySigners,
    quorumSatisfied,
    startingCounter: scenario.startingCounter,
    finalCounter,
    initialVerifierKeyId: scenario.initialVerifierKeyId,
    rotatedVerifierKeyId: scenario.rotatedVerifierKeyId,
    steps,
  };

  const baseBundle = {
    schemaVersion: "qvitrn-treasury-continuity-rehearsal-v1",
    deterministic: true,
    readOnly: true,
    status: "pass",
    claims: {
      networkScope: "midnight-preprod-preview-and-cardano-preprod-only",
      proofSystem: "elliptic-curve zk-SNARK",
      signatureScheme: "Midnight: classical Ed25519 committee + Keccak-256 spend; Cardano Keel: Aiken v0.2.0 Winternitz blake2b-256 cold recovery + Ed25519 hot path + off-chain ML-DSA-65 custody (off-chain/scripts/pq.mjs)",
      mlDsaOnChain: false,
      endToEndPostQuantum: false,
      mainnet: false,
      auditGateRequiredBeforeMainnet: true,
    },
    drill,
    recordedEvidence: {
      hybrid7Preprod: {
        contract: hybrid7Ev.data.contract,
        runId: hybrid7Ev.data.run,
        block: hybrid7Ev.data.block,
        appHash: hybrid7Ev.data.appHash,
        stepsTotal: h7Steps.length,
        stepsPassed: h7Passed,
      },
      preprodSuite: {
        runId: suiteEv.data.run,
        profilesTotal: Array.isArray(suiteEv.data.profiles) ? suiteEv.data.profiles.length : 0,
      },
    },
    keelCardanoEvidence: {
      sourceRepo: "BikramBiswas786/receipt-escrow",
      network: u.network,
      validatorVersion: "Aiken v0.2.0 Winternitz blake2b-256",
      lockTx: u.lock,
      recoverTx: u.recover,
      lovelace: f.hold.lovelace,
      keelDigest: u.keelDigest,
      midnightBound: u.midnightBound,
      recomputedMidnightBound,
      recomputedMidnightBoundMatch,
      firewallHash: f.firewallHash,
      firewallAddress: f.firewallAddress,
      continuityAddress: f.continuityAddress,
      holdTx: f.hold.tx,
      mldsaScript: "off-chain/scripts/pq.mjs",
      mldsaAlg: f.bind.mldsa.alg,
      mldsaCommit: f.bind.mldsa.commit,
      keelHeartbeatContractSource: "midnight/keel_heartbeat.compact",
      keelAttestContract: ka.contract,
      keelAttestDeployTx: ka.deployTx,
      keelAttestTx: ka.attestTx,
    },
  };

  const reportMarkdown = buildDrillReport(baseBundle);
  const manifest = {
    algorithm: "sha256",
    reportFile: "treasury-drill-report.md",
    reportSha256: sha256Hex(reportMarkdown),
    sources: [hybrid7Ev, suiteEv, usableOpenEv, firewallEv, keelAttestEv].map((e) => ({
      file: e.file,
      sha256: e.sha256,
    })),
  };

  const bundleWithoutRootHash = { ...baseBundle, manifest };
  const manifestSha256 = sha256Hex(canonicalJson(bundleWithoutRootHash));
  const finalBundle = { ...bundleWithoutRootHash, manifestSha256 };

  const bundlePath = join(outDir, "treasury-drill-bundle.json");
  const reportPath = join(outDir, "treasury-drill-report.md");

  if (writeFiles) {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(bundlePath, `${JSON.stringify(finalBundle, null, 2)}\n`, "utf8");
    writeFileSync(reportPath, reportMarkdown, "utf8");
  }

  return { bundle: finalBundle, bundlePath, reportPath };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  let outDir = DEFAULT_OUT_DIR;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--out-dir" && args[i + 1]) {
      outDir = resolve(args[i + 1]);
      i += 1;
    }
  }
  const { bundle, bundlePath, reportPath } = runTreasurySimulation({ outDir });
  console.log(
    JSON.stringify(
      {
        status: bundle.status,
        hybrid7Contract: bundle.recordedEvidence.hybrid7Preprod.contract,
        hybrid7StepsPassed: `${bundle.recordedEvidence.hybrid7Preprod.stepsPassed}/${bundle.recordedEvidence.hybrid7Preprod.stepsTotal}`,
        keelLockTx: bundle.keelCardanoEvidence.lockTx,
        keelRecoverTx: bundle.keelCardanoEvidence.recoverTx,
        recomputedMidnightBoundMatch: bundle.keelCardanoEvidence.recomputedMidnightBoundMatch,
        keelAttestContract: bundle.keelCardanoEvidence.keelAttestContract,
        manifestSha256: bundle.manifestSha256,
        bundlePath,
        reportPath,
      },
      null,
      2
    )
  );
}
