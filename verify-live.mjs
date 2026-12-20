#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { canonicalJson, sha256Hex } from "./lib/crypto.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_OUT_DIR = resolve(HERE, "output");

export const INDEXERS = {
  preview: process.env.MIDNIGHT_PREVIEW_INDEXER_URL || "https://indexer.preview.midnight.network/api/v4/graphql",
  preprod: process.env.MIDNIGHT_PREPROD_INDEXER_URL || "https://indexer.preprod.shielded.tools/api/v4/graphql",
};

export const TREASURY_CONTRACTS = [
  {
    id: "hybrid-7-preprod",
    profile: "qvitrn-hybrid-7",
    network: "preprod",
    address: "4118b4ae33b7092e817143d19490154e5f6f893f31ba1b0fc2c0dcdc0a446d4d",
    role: "2-of-3 committee verifier-key rotation treasury (Preprod)",
    expectedAuthority: { threshold: 2, committeeLength: 3, minCounter: 4 },
  },
  {
    id: "hybrid-7-preview",
    profile: "qvitrn-hybrid-7",
    network: "preview",
    address: "0e08840588ea01fd61bbefbdcf12ecbf36d99f2a793808f588cde05f93af2659",
    role: "2-of-3 committee verifier-key rotation treasury (Preview)",
    expectedAuthority: { threshold: 2, committeeLength: 3, minCounter: 4 },
  },
  {
    id: "keel-attest-v2-preview",
    profile: "keel_heartbeat.compact (attestKeel)",
    network: "preview",
    address: "d4f43d2419315eab704dae64872607ef491c5be633915bdf7d525c25854a3fb2",
    role: "Keel dead-man recovery attestation contract (Preview)",
    expectedAuthority: { threshold: 1, committeeLength: 1, minCounter: 0 },
  },
  {
    id: "mode1-preview",
    profile: "qvitrn-mode1",
    network: "preview",
    address: "f125cd8d14d0d13f43e779508ad74a026401c123f09e7493de87a94122a8561c",
    role: "Mode 1 governed treasury reference (Preview)",
    expectedAuthority: { threshold: 1, committeeLength: 1, minCounter: 1 },
  },
  {
    id: "grade2-preview",
    profile: "qvitrn-grade2",
    network: "preview",
    address: "8d15ef411a2824bb37010c69198bb32af60508b92dfc635edd182ef80faf8a0a",
    role: "Immutable / burned maintenance authority reference (Preview)",
    expectedAuthority: { threshold: 1, committeeLength: 0, minCounter: 1 },
  },
];

const QUERY =
  "query($a: HexEncoded!) { contract(address: $a) { address state maintenanceAuthority { threshold counter committee { kind } } } }";

async function queryContract(target, fetchImpl) {
  const url = INDEXERS[target.network];
  const response = await fetchImpl(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query: QUERY, variables: { a: target.address } }),
  });
  if (!response.ok) throw new Error(`Indexer HTTP ${response.status} for ${target.id}`);
  const body = await response.json();
  if (Array.isArray(body.errors) && body.errors.length > 0) {
    throw new Error(`Indexer GraphQL error for ${target.id}: ${body.errors[0].message}`);
  }
  const contract = body.data?.contract;
  if (!contract?.state) throw new Error(`No contract state returned for ${target.id}`);

  const auth = contract.maintenanceAuthority ?? {};
  const committeeLength = Array.isArray(auth.committee) ? auth.committee.length : null;
  const threshold = typeof auth.threshold === "number" ? auth.threshold : null;
  const counter = typeof auth.counter === "number" ? auth.counter : null;
  const stateBuffer = Buffer.from(contract.state, "hex");
  const stateSha256 = sha256Hex(stateBuffer);
  const exp = target.expectedAuthority;
  const authorityMatches =
    threshold === exp.threshold &&
    committeeLength === exp.committeeLength &&
    typeof counter === "number" &&
    counter >= exp.minCounter;

  return {
    id: target.id,
    profile: target.profile,
    network: target.network,
    indexerUrl: url,
    address: contract.address,
    role: target.role,
    stateBytes: stateBuffer.length,
    stateSha256,
    maintenanceAuthority: { threshold, committeeLength, counter },
    expectedAuthority: exp,
    authorityMatches,
    status: authorityMatches ? "pass" : "fail",
  };
}

function buildLiveReport(bundle) {
  const lines = [
    "# Q-VITRN Treasury Continuity (`qvitrn-custody`) — Live Indexer Verification Report",
    "",
    `- **Schema Version:** \`${bundle.schemaVersion}\``,
    `- **Verified At (UTC):** \`${bundle.verifiedAtUtc}\``,
    `- **Overall Status:** \`${bundle.status.toUpperCase()}\``,
    `- **Network Scope:** Midnight Preprod & Preview only (\`mainnet: false\`)`,
    "",
    "| Contract ID | Network | Address | Authority | State Bytes | State SHA-256 (prefix) | Status |",
    "| --- | --- | --- | --- | ---: | --- | --- |",
  ];
  for (const c of bundle.contracts) {
    const auth = `${c.maintenanceAuthority.threshold}-of-${c.maintenanceAuthority.committeeLength} (counter ${c.maintenanceAuthority.counter})`;
    lines.push(
      `| \`${c.id}\` | \`${c.network}\` | \`${c.address.slice(0, 12)}…\` | ${auth} | ${c.stateBytes} | \`${c.stateSha256.slice(0, 16)}…\` | **${c.status}** |`
    );
  }
  lines.push(
    "",
    "## Technical Limits",
    "",
    "- Read-only Midnight Preprod and Preview indexer queries; zero chain writes.",
    "- Elliptic-curve zk-SNARK; classical Ed25519 committee; off-chain ML-DSA-65 custody; no on-chain ML-DSA; not mainnet.",
    ""
  );
  return `${lines.join("\n")}\n`;
}

export async function runVerifyLive(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const outDir = options.outDir ? resolve(options.outDir) : DEFAULT_OUT_DIR;
  const verifiedAtUtc = options.verifiedAtUtc ?? new Date().toISOString();

  const contracts = [];
  for (const target of TREASURY_CONTRACTS) {
    contracts.push(await queryContract(target, fetchImpl));
  }

  const allPass = contracts.every((c) => c.status === "pass");
  const baseBundle = {
    schemaVersion: "qvitrn-treasury-continuity-live-v1",
    verifiedAtUtc,
    readOnly: true,
    status: allPass ? "pass" : "fail",
    claims: {
      networkScope: "midnight-preprod-and-preview-only",
      proofSystem: "elliptic-curve zk-SNARK",
      signatureScheme: "classical Ed25519 maintenance committee + Keccak-256 spend preimage",
      mlDsaOnChain: false,
      endToEndPostQuantum: false,
      mainnet: false,
      auditGateRequiredBeforeMainnet: true,
    },
    contracts,
  };

  const reportMarkdown = buildLiveReport(baseBundle);
  const manifest = {
    algorithm: "sha256",
    reportFile: "treasury-live-report.md",
    reportSha256: sha256Hex(reportMarkdown),
    contracts: Object.fromEntries(
      contracts.map((c) => [
        c.id,
        { address: c.address, stateSha256: c.stateSha256, recordSha256: sha256Hex(canonicalJson(c)) },
      ])
    ),
  };

  const bundleWithoutRootHash = { ...baseBundle, manifest };
  const manifestSha256 = sha256Hex(canonicalJson(bundleWithoutRootHash));
  const finalBundle = { ...bundleWithoutRootHash, manifestSha256 };

  mkdirSync(outDir, { recursive: true });
  const bundlePath = join(outDir, "treasury-live-bundle.json");
  const reportPath = join(outDir, "treasury-live-report.md");
  writeFileSync(bundlePath, `${JSON.stringify(finalBundle, null, 2)}\n`, "utf8");
  writeFileSync(reportPath, reportMarkdown, "utf8");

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
  const { bundle, bundlePath, reportPath } = await runVerifyLive({ outDir });
  console.log(
    JSON.stringify(
      {
        status: bundle.status,
        verifiedAtUtc: bundle.verifiedAtUtc,
        contractsChecked: bundle.contracts.length,
        contractsPassed: bundle.contracts.filter((c) => c.status === "pass").length,
        manifestSha256: bundle.manifestSha256,
        bundlePath,
        reportPath,
      },
      null,
      2
    )
  );
  if (bundle.status !== "pass") process.exit(1);
}
