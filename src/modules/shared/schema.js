// The only file that knows the names in the database. Tests compare it with supabase/*.sql.
//
// The rest of the code says `fullName`; the column is then `full_name`, without writing it.
// A column was renamed in the database? One line here, and nothing else changes:
//   drivers: table('drivers', [...], { fullName: 'names' }),

/**
 * @template {string} F
 * @param {string} name Table in the database
 * @param {readonly F[]} fields Columns, as the code calls them
 * @param {Partial<Record<F, string>>} [renamed] Only the columns that do not follow the rule
 */
const table = (name, fields, renamed = {}) => ({ name, fields, renamed })

const COMMON = /** @type {const} */ (['id', 'createdAt'])

export const TABLES = {
  vehicles: table('vehicles', [...COMMON, 'plate', 'model', 'color', 'createdBy']),
  inspections: table('inspections', [
    ...COMMON, 'vehicleId', 'createdBy', 'author', 'km', 'driver', 'note', 'photos', 'detections', 'newCount',
  ]),
  permissions: table('permissions', ['key']),
  roles: table('roles', ['key', 'label', 'isSystem', 'createdAt']),
  rolePermissions: table('role_permissions', ['roleKey', 'permission']),
  profiles: table('profiles', ['userId', 'email', 'fullName', 'roleKey', 'isActive', 'createdAt']),
  drivers: table('drivers', [...COMMON, 'fullName', 'phone', 'supervisorId', 'userId', 'isActive']),
  remittances: table('remittances', [
    'id', 'driverId', 'driverName', 'supervisorId', 'supervisorName', 'businessDate', 'declaredAmount', 'handoverPhoto',
    'signature', 'contentHash', 'signedAt', 'status', 'treasurerId', 'treasurerName', 'receivedAmount', 'receiptPhoto',
    'comment', 'receivedAt', 'cancelledBy', 'cancelledByName', 'cancelReason', 'cancelledAt',
  ]),
  remittanceEvents: table('remittance_events', ['id', 'remittanceId', 'actorId', 'actorName', 'fromStatus', 'toStatus', 'occurredAt']),
  incidents: table('incidents', [
    ...COMMON, 'reporterId', 'reporterName', 'supervisorId', 'vehicleId', 'plate', 'kind', 'description', 'photos',
    'status', 'resolution', 'resolvedByName', 'resolvedAt', 'handlerId', 'handlerName', 'handledAt',
  ]),
  incidentEvents: table('incident_events', [...COMMON, 'incidentId', 'kind', 'body', 'amount', 'toRefund', 'photo', 'authorId', 'authorName',
    'settledBy', 'settledByName', 'settledAt', 'settledComment',
  ]),
  activityLog: table('activity_log', ['id', 'occurredAt', 'actorId', 'actorName', 'action', 'tableName', 'record', 'previous']),
  errorLogs: table('error_logs', [
    ...COMMON, 'source', 'code', 'message', 'stack', 'route', 'context', 'appVersion', 'userAgent', 'requestId', 'userId', 'resolvedAt',
  ]),
}

/** Folders of the private files (Supabase Storage), by the table whose files they hold. */
export const BUCKETS = { inspections: 'photos', remittances: 'remittances', incidents: 'incidents' }
