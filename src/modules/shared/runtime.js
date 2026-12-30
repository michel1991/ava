// Clock and crypto for any modern runtime (Deno, Node, browser over HTTPS).
export const systemClock = { now: () => new Date() }

const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('')
export const webCrypto = {
  sha256: async (data) => hex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? new TextEncoder().encode(data) : data)),
  uuid: () => crypto.randomUUID(),
}
