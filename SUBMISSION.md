# Q-VITRN Treasury Continuity Pilot (`qvitrn-custody`) — Submission Packet

- **Repository:** https://github.com/BikramBiswas786/qvitrn-custody
- **Live Read-Only Web Verifier (GitHub Pages):** https://bikrambiswas786.github.io/qvitrn-custody/
- **Author:** Bikram Biswas (`BikramBiswas786`)

## Problem

Long-lived institutional and DAO treasuries face two correlated risks: operator disappearance (dead-man key loss) and cryptographic verifier obsolescence (needing to rotate verifier keys without freezing balances). Operators need a deterministic, read-only drill simulator and live testnet verifier that proves dead-operator recovery and 2-of-3 verifier-key rotation end-to-end before touching mainnet funds.

## Architecture

```mermaid
flowchart LR
  A[Cardano Preprod Keel Vault\nAiken v0.2.0 Winternitz blake2b-256\nLock 75819d84... -> Recover 02b499a7...] --> C[midnightBound 08a36527...\nkeel_heartbeat.compact d4f43d24...]
  B[Off-Chain ML-DSA-65 Custody\noff-chain/scripts/pq.mjs\nCommit a8a3f7f9...] --> C
  C --> D[Midnight hybrid-7 2-of-3 Rotation\nPreprod 4118b4ae... / Preview 0e088405...]
  D --> E[qvitrn-custody CLI & docs/ Web Verifier\nDeterministic Drill + Live Indexer Check]
```

## Verified Testnet Evidence

- **Keel Cardano Preprod Dead-Man Recovery (`BikramBiswas786/receipt-escrow`):** Aiken `v0.2.0` validator using an Ed25519 hot path and Winternitz blake2b-256 cold recovery leaf after silence — confirmed lock `75819d84…` (21 tADA), confirmed recover `02b499a7…`, recomputed `midnightBound` `08a36527…`, off-chain ML-DSA-65 custody (`off-chain/scripts/pq.mjs`, commit `a8a3f7f9…`), and Midnight `midnight/keel_heartbeat.compact` (`attestKeel` `d4f43d24…`).
- **Midnight `hybrid-7` 2-of-3 Committee Verifier-Key Rotation:** Verified against `4118b4ae…` on Preprod (`evidence/preprod-hybrid7.json`, run `49395278106`, block `3844461`, `9/9` steps passed) and `0e088405…` on Preview, plus live read-only checks on `keel-attest-v2`, `mode1`, and `grade2`.

## 5-Minute Judge Reproduction

```bash
git clone https://github.com/BikramBiswas786/qvitrn-custody.git
cd qvitrn-custody
npm test
npm run simulate
npm run verify-live
npm run verify-bundle
npm run build-web
```

Runs on **Node.js >= 22** with zero npm dependencies, zero wallet secrets, and zero chain writes.

## Exact Cryptographic & Operational Limits

- **Testnet Evidence & Simulation Only:** Cardano Preprod and Midnight Preprod/Preview only (`mainnet: false`).
- **Cryptographic Boundary:** Midnight Compact circuits prove over an elliptic-curve zk-SNARK and maintenance authority uses classical Ed25519. Cardano Keel uses a Winternitz blake2b-256 cold recovery path and Ed25519 hot path. ML-DSA-65 (`off-chain/scripts/pq.mjs`) is off-chain custody only (`mlDsaOnChain: false`, not FIPS 140-3, not a quantum-safe ledger).
- **Specification & Audit Gate:** Specification draft MIP #462 is open for review (not accepted), and an independent third-party security audit is required before any mainnet deployment or production treasury funds.
