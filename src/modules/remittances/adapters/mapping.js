// Domain (camelCase) <-> table row (snake_case). Shared by the server adapter and the read side.
const COLUMNS = {
  id: 'id', driverId: 'driver_id', driverName: 'driver_name', supervisorId: 'supervisor_id', supervisorName: 'supervisor_name',
  businessDate: 'business_date', declaredAmount: 'declared_amount', handoverPhoto: 'handover_photo', signature: 'signature',
  contentHash: 'content_hash', signedAt: 'signed_at', status: 'status', treasurerId: 'treasurer_id', treasurerName: 'treasurer_name',
  receivedAmount: 'received_amount', receiptPhoto: 'receipt_photo', comment: 'comment', receivedAt: 'received_at',
  cancelledBy: 'cancelled_by', cancelledByName: 'cancelled_by_name', cancelReason: 'cancel_reason', cancelledAt: 'cancelled_at',
}
export const toRow = (r) =>
  Object.fromEntries(Object.entries(COLUMNS).filter(([k]) => r[k] !== undefined).map(([k, c]) => [c, r[k]]))
export const fromRow = (row) => row && Object.fromEntries(Object.entries(COLUMNS).map(([k, c]) => [k, row[c] ?? null]))
