import { createHash } from "node:crypto";

export function canonicalJson(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const keys = Object.keys(value).sort();
  const entries = keys
    .filter((k) => value[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`);
  return `{${entries.join(",")}}`;
}

export function toBytes(input) {
  if (input instanceof Uint8Array) return input;
  if (typeof input === "string") return Buffer.from(input, "utf8");
  throw new TypeError("Expected Uint8Array or UTF-8 string");
}

export function sha256Hex(input) {
  return createHash("sha256").update(toBytes(input)).digest("hex");
}

/* Keccak-256 (0x01 padding, rate = 136 bytes) */
const KECCAK_RC = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];
const KECCAK_ROTC = [1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 2, 14, 27, 41, 56, 8, 25, 43, 62, 18, 39, 61, 20, 44];
const KECCAK_PILN = [10, 7, 11, 17, 18, 3, 5, 16, 8, 21, 24, 4, 15, 23, 19, 13, 12, 2, 20, 14, 22, 9, 6, 1];
const MASK64 = 0xffffffffffffffffn;

function rotl64(x, n) {
  const s = BigInt(n);
  return ((x << s) | (x >> (64n - s))) & MASK64;
}

function keccakF1600(state) {
  const bc = new BigUint64Array(5);
  for (let round = 0; round < 24; round += 1) {
    for (let i = 0; i < 5; i += 1) {
      bc[i] = state[i] ^ state[i + 5] ^ state[i + 10] ^ state[i + 15] ^ state[i + 20];
    }
    for (let i = 0; i < 5; i += 1) {
      const t = bc[(i + 4) % 5] ^ rotl64(bc[(i + 1) % 5], 1);
      for (let j = 0; j < 25; j += 5) state[j + i] = (state[j + i] ^ t) & MASK64;
    }
    let t = state[1];
    for (let i = 0; i < 24; i += 1) {
      const j = KECCAK_PILN[i];
      bc[0] = state[j];
      state[j] = rotl64(t, KECCAK_ROTC[i]);
      t = bc[0];
    }
    for (let j = 0; j < 25; j += 5) {
      for (let i = 0; i < 5; i += 1) bc[i] = state[j + i];
      for (let i = 0; i < 5; i += 1) {
        state[j + i] = (bc[i] ^ (~bc[(i + 1) % 5] & bc[(i + 2) % 5])) & MASK64;
      }
    }
    state[0] = (state[0] ^ KECCAK_RC[round]) & MASK64;
  }
}

export function keccak256Hex(input) {
  const data = toBytes(input);
  const rate = 136;
  const state = new BigUint64Array(25);
  const paddedLen = Math.ceil((data.length + 1) / rate) * rate;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[data.length] = 0x01;
  padded[paddedLen - 1] |= 0x80;
  const view = new DataView(padded.buffer, padded.byteOffset, padded.byteLength);
  for (let offset = 0; offset < paddedLen; offset += rate) {
    for (let i = 0; i < rate / 8; i += 1) state[i] ^= view.getBigUint64(offset + i * 8, true);
    keccakF1600(state);
  }
  const out = Buffer.alloc(32);
  for (let i = 0; i < 4; i += 1) out.writeBigUInt64LE(state[i], i * 8);
  return out.toString("hex");
}

/* BLAKE2b-256 (RFC 7693, unkeyed, 32-byte digest) */
const BLAKE2B_IV = [
  0x6a09e667f3bcc908n, 0xbb67ae8584caa73bn, 0x3c6ef372fe94f82bn, 0xa54ff53a5f1d36f1n,
  0x510e527fade682d1n, 0x9b05688c2b3e6c1fn, 0x1f83d9abfb41bd6bn, 0x5be0cd19137e2179n,
];
const BLAKE2B_SIGMA = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3],
  [11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4],
  [7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8],
  [9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13],
  [2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9],
  [12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11],
  [13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10],
  [6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5],
  [10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0],
];

function rotr64(x, n) {
  const s = BigInt(n);
  return ((x >> s) | (x << (64n - s))) & MASK64;
}

function blake2bG(v, a, b, c, d, x, y) {
  v[a] = (v[a] + v[b] + x) & MASK64;
  v[d] = rotr64(v[d] ^ v[a], 32);
  v[c] = (v[c] + v[d]) & MASK64;
  v[b] = rotr64(v[b] ^ v[c], 24);
  v[a] = (v[a] + v[b] + y) & MASK64;
  v[d] = rotr64(v[d] ^ v[a], 16);
  v[c] = (v[c] + v[d]) & MASK64;
  v[b] = rotr64(v[b] ^ v[c], 63);
}

function blake2bCompress(h, block, tLo, isLast) {
  const v = new BigUint64Array(16);
  const m = new BigUint64Array(16);
  const view = new DataView(block.buffer, block.byteOffset, block.byteLength);
  for (let i = 0; i < 8; i += 1) v[i] = h[i];
  for (let i = 0; i < 8; i += 1) v[i + 8] = BLAKE2B_IV[i];
  v[12] ^= BigInt(tLo);
  if (isLast) v[14] ^= MASK64;
  for (let i = 0; i < 16; i += 1) m[i] = view.getBigUint64(i * 8, true);
  for (let r = 0; r < 12; r += 1) {
    const s = BLAKE2B_SIGMA[r % 10];
    blake2bG(v, 0, 4, 8, 12, m[s[0]], m[s[1]]);
    blake2bG(v, 1, 5, 9, 13, m[s[2]], m[s[3]]);
    blake2bG(v, 2, 6, 10, 14, m[s[4]], m[s[5]]);
    blake2bG(v, 3, 7, 11, 15, m[s[6]], m[s[7]]);
    blake2bG(v, 0, 5, 10, 15, m[s[8]], m[s[9]]);
    blake2bG(v, 1, 6, 11, 12, m[s[10]], m[s[11]]);
    blake2bG(v, 2, 7, 8, 13, m[s[12]], m[s[13]]);
    blake2bG(v, 3, 4, 9, 14, m[s[14]], m[s[15]]);
  }
  for (let i = 0; i < 8; i += 1) h[i] ^= v[i] ^ v[i + 8];
}

export function blake2b256Hex(input) {
  const data = toBytes(input);
  const h = new BigUint64Array(BLAKE2B_IV);
  h[0] ^= 0x0000000001010020n;
  const block = new Uint8Array(128);
  let offset = 0;
  let bytesCompressed = 0;
  if (data.length === 0) {
    blake2bCompress(h, block, 0, true);
  } else {
    while (data.length - offset > 128) {
      block.set(data.subarray(offset, offset + 128));
      offset += 128;
      bytesCompressed += 128;
      blake2bCompress(h, block, bytesCompressed, false);
    }
    block.fill(0);
    const rem = data.length - offset;
    block.set(data.subarray(offset));
    bytesCompressed += rem;
    blake2bCompress(h, block, bytesCompressed, true);
  }
  const out = Buffer.alloc(32);
  for (let i = 0; i < 4; i += 1) out.writeBigUInt64LE(h[i], i * 8);
  return out.toString("hex");
}
