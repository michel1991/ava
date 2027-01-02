import { TABLES } from './schema.js'

/** @typedef {typeof TABLES} Tables */
/** @template {keyof Tables} T @typedef {Tables[T]['fields'][number]} Field */
/** @template {keyof Tables} T @typedef {Record<Field<T>, any>} Row */

export const toSnake = (name) => name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)
export const toCamel = (name) => name.replace(/_([a-z])/g, (_, c) => c.toUpperCase())
// First level only: what is inside a JSON column (photos, detections, context) is never touched.
export const renameKeys = (row, rename) => row && Object.fromEntries(Object.entries(row).map(([k, v]) => [rename(k), v]))

/** The translation of one table, in both directions. An unknown name is an error, never a silent blank. */
export function translator({ name, fields, renamed }) {
  const column = (field) => {
    if (!fields.includes(field)) throw new Error(`Unknown column "${field}" in table "${name}" (see schema.js)`)
    return renamed[field] ?? toSnake(field)
  }
  return {
    column,
    toRow: (data) => renameKeys(data, column),
    /** @returns {any} */
    fromRow: (row) => row && Object.fromEntries(fields.filter((f) => column(f) in row).map((f) => [f, row[column(f)]])),
  }
}

/**
 * Every query to the tables goes through here. Each function takes and returns the names of the code.
 * `where` compares each field with a value, with a list of values, or with null (nothing in it).
 * `returning`: 'single' = exactly one row, or an error; 'maybeSingle' = one row or null.
 * @template {keyof Tables} T
 */
function openTable(db, definition, unwrap) {
  const { column, toRow, fromRow } = translator(definition)
  const filter = (query, where) =>
    Object.entries(where).reduce((q, [f, v]) => (Array.isArray(v) ? q.in(column(f), v) : v === null ? q.is(column(f), v) : q.eq(column(f), v)), query)
  const finish = async (query, returning) => {
    const data = unwrap(await (returning ? query.select()[returning]() : query))
    return returning ? fromRow(data) : undefined
  }
  const from = () => db.from(definition.name)
  return {
    /**
     * @param {{ where?: Partial<Row<T>>, fields?: Field<T>[], orderBy?: Field<T>[], newestBy?: Field<T>, before?: any, limit?: number }} [options]
     * `before`: only the rows older than this value of `newestBy`, to read the next page.
     * @returns {Promise<Row<T>[]>}
     */
    async list({ where = {}, fields, orderBy = [], newestBy, before, limit } = {}) {
      let query = filter(from().select(fields?.map(column).join() ?? '*'), where)
      for (const f of orderBy) query = query.order(column(f))
      if (newestBy) query = query.order(column(newestBy), { ascending: false })
      if (newestBy && before !== undefined) query = query.lt(column(newestBy), before)
      if (limit) query = query.limit(limit)
      return unwrap(await query).map(fromRow)
    },
    /** @param {Partial<Row<T>>} where @param {'single'|'maybeSingle'} [expect] @returns {Promise<Row<T>>} */
    get: async (where, expect = 'maybeSingle') => fromRow(unwrap(await filter(from().select('*'), where)[expect]())),
    /** @param {Partial<Row<T>>} data @param {'single'} [returning] @returns {Promise<Row<T>>} */
    insert: async (data, returning) => finish(from().insert(toRow(data)), returning),
    /** @param {Partial<Row<T>>[]} list */
    upsert: async (list, options) => finish(from().upsert(list.map(toRow), options)),
    /** @param {Partial<Row<T>>} where @param {Partial<Row<T>>} data @param {'single'|'maybeSingle'} [returning] @returns {Promise<Row<T>>} */
    update: async (where, data, returning) => finish(filter(from().update(toRow(data)), where), returning),
    /** @param {Partial<Row<T>>} where @param {'single'} [returning] */
    remove: async (where, returning) => finish(filter(from().delete(), where), returning),
  }
}

/**
 * @param {(answer: { data: any, error: any }) => any} unwrap Returns the data, or throws the error in the caller's own way
 * @returns {{ [T in keyof Tables]: ReturnType<typeof openTable<T>> }}
 */
export const openTables = (db, unwrap) =>
  /** @type {any} */ (Object.fromEntries(Object.entries(TABLES).map(([key, definition]) => [key, openTable(db, definition, unwrap)])))
