/**
 * Ed25519 public-key validation (RFC 8032 §5.1.3 decoding).
 * Accepts only canonical encodings of curve points outside the small-order subgroup:
 * a small-order key lets one signature verify for many messages.
 */
const P = 2n ** 255n - 19n
const D = (-121665n * inv(121666n)) % P
const SQRT_M1 = pow(2n, (P - 1n) / 4n)

function mod(a: bigint): bigint {
  const r = a % P
  return r < 0n ? r + P : r
}

function pow(base: bigint, exp: bigint): bigint {
  let result = 1n
  let b = mod(base)
  let e = exp
  while (e > 0n) {
    if (e & 1n) result = (result * b) % P
    b = (b * b) % P
    e >>= 1n
  }
  return result
}

function inv(a: bigint): bigint {
  return pow(a, P - 2n)
}

type Point = { x: bigint; y: bigint }

function decode(bytes: Uint8Array): Point | null {
  if (bytes.length !== 32) return null
  let y = 0n
  for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(bytes[i]!)
  const sign = y >> 255n
  y &= (1n << 255n) - 1n
  if (y >= P) return null
  const u = mod(y * y - 1n)
  const v = mod(D * y * y + 1n)
  let x = mod(u * pow(v, 3n) * pow(u * pow(v, 7n), (P - 5n) / 8n))
  const vx2 = mod(v * x * x)
  if (vx2 === u) {
    // root found
  } else if (vx2 === mod(-u)) {
    x = mod(x * SQRT_M1)
  } else {
    return null
  }
  if (x === 0n && sign === 1n) return null
  if ((x & 1n) !== sign) x = mod(-x)
  return { x, y }
}

/** Complete twisted Edwards addition for a = -1. */
function add(p: Point, q: Point): Point {
  const t = mod(D * p.x * q.x * p.y * q.y)
  return {
    x: mod((p.x * q.y + p.y * q.x) * inv(1n + t)),
    y: mod((p.y * q.y + p.x * q.x) * inv(1n - t)),
  }
}

/** True when the 32 bytes are a canonical Ed25519 point of large order. */
export function isStrongEd25519PublicKey(bytes: Uint8Array): boolean {
  const point = decode(bytes)
  if (!point) return false
  let q = point
  for (let i = 0; i < 3; i++) q = add(q, q)
  return !(q.x === 0n && q.y === 1n)
}
