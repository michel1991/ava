// Driven ports: what the application needs from the outside world.
// Adapters: ../adapters/supabase (production) and ../adapters/demo (browser only).

/**
 * @typedef {Object} RemittanceRepository
 * @property {(id: string) => Promise<object|null>} findById
 * @property {(remittance: object) => Promise<object>} insert  Throws AppError('CONFLICT') if the id exists.
 * @property {(remittance: object) => Promise<object|null>} saveIfSent
 *   Writes the new state only if the stored one is still SENT; returns null otherwise (someone was faster).
 */

/**
 * @typedef {Object} EvidenceStore
 * @property {(path: string, file: Blob) => Promise<void>} put
 * @property {(paths: string[]) => Promise<void>} remove
 */

/**
 * @typedef {Object} Directory
 * @property {(userId: string) => Promise<{id: string, name: string, isActive: boolean, permissions: string[]}|null>} actor
 * @property {(driverId: string) => Promise<object|null>} driver
 */

/** @typedef {{ now: () => Date }} Clock */
/** @typedef {{ sha256: (data: ArrayBuffer|string) => Promise<string>, uuid: () => string }} Crypto */

/** @typedef {{ repository: RemittanceRepository, evidence: EvidenceStore, directory: Directory, clock: Clock, crypto: Crypto }} Ports */
export {}
