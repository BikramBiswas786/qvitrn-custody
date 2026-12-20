# qvitrn-custody — Q-VITRN Treasury Continuity Pilot Tool

Standalone, zero-dependency simulator and live verifier for governed crypto-agile treasury custody, dead-operator recovery, and verifier-key rotation, combining:
- **Midnight `hybrid-7` 2-of-3 Committee Rotation** (`4118b4ae…` on Preprod, `0e088405…` on Preview; `evidence/preprod-hybrid7.json` run `49395278106`, block `3844461`, 9/9 steps passed).
- **Keel (`BikramBiswas786/receipt-escrow`) Live Cardano Preprod Dead-Man Treasury Evidence**: Aiken `v0.2.0` Winternitz blake2b-256 recovery after silence (confirmed lock `75819d84…`, recover `02b499a7…`), off-chain ML-DSA-65 custody (`off-chain/scripts/pq.mjs`, commit `a8a3f7f9…`), and Midnight `midnight/keel_heartbeat.compact` (`attestKeel` contract `d4f43d24…`).

Runs on **Node.js >= 22** with built-in modules only (no `npm install`, no wallet secrets, and zero chain writes).

## 5-Minute Quickstart

```bash
# 1. Run unit and tamper-rejection tests
npm test

# 2. Run deterministic dead-operator recovery + verifier-key rotation drill
npm run simulate

# 3. Run read-only live verification against Midnight Preprod & Preview indexers
npm run verify-live

# 4. Verify SHA-256 manifests of exported JSON bundles and Markdown reports offline
npm run verify-bundle
```

Generated bundles and Markdown reports are written to `output/` (gitignored).

## Exact Technical Limits

- **Testnet Evidence & Simulation Only:** Midnight Preprod/Preview and Cardano Preprod only (`mainnet: false`).
- **Cryptographic Boundary:** Midnight Compact circuits prove over an elliptic-curve zk-SNARK; maintenance authority uses classical Ed25519; Cardano Keel uses a Winternitz blake2b-256 cold recovery path and Ed25519 hot path; ML-DSA-65 (`off-chain/scripts/pq.mjs`) is off-chain custody only (`mlDsaOnChain: false`, not FIPS 140-3, not a quantum-safe ledger).
- **Mainnet Gate:** An independent third-party security audit is required before any mainnet deployment or production treasury funds.
