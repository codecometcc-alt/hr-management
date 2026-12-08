const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"

/** A random, unambiguous password (no 0/O/1/l/I) from the browser's secure RNG. */
export function generatePassword(length = 14) {
  const limit = Math.floor(0x100000000 / ALPHABET.length) * ALPHABET.length
  const out: string[] = []
  const buffer = new Uint32Array(1)
  while (out.length < length) {
    crypto.getRandomValues(buffer)
    if (buffer[0] >= limit) continue // avoid modulo bias
    out.push(ALPHABET[buffer[0] % ALPHABET.length])
  }
  return out.join("")
}