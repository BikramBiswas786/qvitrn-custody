import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runBuildWeb } from "../build-web.mjs";

test("build-web generates clean standalone docs/index.html and docs/evidence.json without secret inputs or banned phrases", () => {
  const dir = mkdtempSync(join(tmpdir(), "qvitrn-custody-web-"));
  try {
    const res = runBuildWeb({ docsDir: dir });
    const html = readFileSync(res.htmlPath, "utf8");
    const json = JSON.parse(readFileSync(res.jsonPath, "utf8"));

    assert.equal(json.status, "pass");
    assert.equal(json.manifestSha256, res.manifestSha256);
    assert.ok(html.includes("75819d8447ff02e3966e9c88db18975fc8dddc5388ce5325c4295f6413f0986d"));
    assert.ok(html.includes("4118b4ae33b7092e817143d19490154e5f6f893f31ba1b0fc2c0dcdc0a446d4d"));
    assert.equal(/<input\b/i.test(html), false, "Read-only verifier must not contain input fields");
    assert.equal(new RegExp("\\b" + "gr" + "ok\\b", "i").test(html), false);
    assert.equal(/\b(?:1[0-9]|2[0-9])\s+(?:Dec|December)\b/i.test(html), false);
    assert.equal(/qvitrn-migrate|qvitrn-agility/.test(html), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
