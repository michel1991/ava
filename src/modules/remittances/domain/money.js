import { fail } from '../../shared/errors.js'

// XAF has no cents: amounts are positive whole numbers. The ceiling catches typing mistakes.
export const CURRENCY = 'XAF'
export const MAX_AMOUNT = 100_000_000

export function money(value, { allowZero = false } = {}) {
  const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value
  if (!Number.isSafeInteger(n) || n < (allowZero ? 0 : 1) || n > MAX_AMOUNT) {
    fail('INVALID_AMOUNT', `Not a valid ${CURRENCY} amount`, { value })
  }
  return n
}
