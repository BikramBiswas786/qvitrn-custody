import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { canonicalJson } from "../lib/crypto.mjs";
import { runTreasurySimulation } from "../simulate.mjs";
import { verifyBundleFile, verifyOutputDirectory } from "../verify-bundle.mjs";
import { runVerifyLive, TREASURY_CONTRACTS } from "../verify-live.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "..");

test("Treasury continuity simulation is deterministic and verifies hybrid-7 + Keel Cardano Preprod evidence", () => {
  const dir = mkdtempSync(join(tmpdir(), "qvitrn-custody-"));
  try {
    const a = runTreasurySimulation({ outDir: dir });
    const b = runTreasurySimulation({ outDir: dir, writeFiles: false });
    assert.equal(a.bundle.status, "pass");
    assert.equal(a.bundle.manifestSha256, b.bundle.manifestSha256);
    assert.equal(canonicalJson(a.bundle), canonicalJson(b.bundle));
    assert.equal(a.bundle.recordedEvidence.hybrid7Preprod.stepsPassed, 9);
    assert.equal(a.bundle.keelCardanoEvidence.recomputedMidnightBoundMatch, true);
    assert.equal(
      a.bundle.keelCardanoEvidence.lockTx,
      "75819d8447ff02e3966e9c88db18975fc8dddc5388ce5325c4295f6413f0986d"
    );
    assert.equal(
      a.bundle.keelCardanoEvidence.recoverTx,
      "02b499a70d0cf236868052aab0477d49c4038c2f920fe10a698b7b94c64b4919"
    );
    assert.equal(a.bundle.keelCardanoEvidence.mldsaAlg, "ML-DSA-65");
    assert.equal(verifyBundleFile(a.bundlePath).ok, true);

    const report = readFileSync(a.reportPath, "utf8");
    writeFileSync(a.reportPath, `${report} `, "utf8");
    assert.equal(verifyBundleFile(a.bundlePath).ok, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Mocked live verification passes all 5 contracts and CLI verify-bundle exits non-zero on 1-byte tamper", async () => {
  const dir = mkdtempSync(join(tmpdir(), "qvitrn-custody-live-"));
  try {
    const byAddress = new Map(TREASURY_CONTRACTS.map((c) => [c.address, c]));
    const mockFetch = async (_url, init) => {
      const { variables } = JSON.parse(init.body);
      const spec = byAddress.get(variables.a);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: {
            contract: {
              address: spec.address,
              state: Buffer.from(`state-${spec.id}`).toString("hex"),
              maintenanceAuthority: {
                threshold: spec.expectedAuthority.threshold,
                counter: spec.expectedAuthority.minCounter,
                committee: Array.from({ length: spec.expectedAuthority.committeeLength }, () => ({ kind: "Ed25519" })),
              },
            },
          },
        }),
      };
    };

    const live = await runVerifyLive({ fetchImpl: mockFetch, outDir: dir, verifiedAtUtc: "2026-01-01T00:00:00.000Z" });
    runTreasurySimulation({ outDir: dir });
    const summary = verifyOutputDirectory(dir);
    assert.equal(summary.ok, true);
    assert.equal(summary.bundlesChecked, 2);

    const raw = readFileSync(live.bundlePath, "utf8");
    writeFileSync(live.bundlePath, raw.replace('"pass"', '"pasS"'), "utf8");
    const cli = spawnSync(process.execPath, [resolve(REPO_ROOT, "verify-bundle.mjs"), live.bundlePath], {
      encoding: "utf8",
    });
    assert.notEqual(cli.status, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Zero secret, banned-attribution, cross-repo import, or diary-date leakage", () => {
  const files = [];
  function walk(d) {
    for (const ent of readdirSync(d, { withFileTypes: true })) {
      if (["output", "node_modules", ".git", "evidence"].includes(ent.name)) continue;
      const full = join(d, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (/\.(?:mjs|json|md)$/.test(ent.name)) files.push(full);
    }
  }
  walk(REPO_ROOT);

  const secretPat = /(?:wallet_seed|mnemonic|passphrase|private[_ -]?key|preimage)\s*[:=]\s*["'][0-9a-fA-F]{32,}/;
  const bannedBrand = new RegExp("\\b" + "gr" + "ok\\b", "i");
  const diaryDate = /\b(?:1[0-9]|2[0-9])\s+(?:Dec|December)\b/i;

  for (const f of files) {
    if (f.endsWith(".test.mjs")) continue;
    const text = readFileSync(f, "utf8");
    assert.equal(secretPat.test(text), false, `Secret pattern in ${f}`);
    assert.equal(bannedBrand.test(text), false, `Disallowed attribution in ${f}`);
    assert.equal(diaryDate.test(text), false, `Diary date in ${f}`);
    assert.equal(/qvitrn-migrate|qvitrn-agility|migration-shield-tool|pq-compliance-tool|pilot-kit/.test(text), false, `Cross-repo reference in ${f}`);
  }
});
