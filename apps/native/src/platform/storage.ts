import { Capacitor } from '@capacitor/core'
import { CapacitorSQLite, SQLiteConnection, type capSQLiteSet, type SQLiteDBConnection } from '@capacitor-community/sqlite'
import type { DayEntry, Settings, Storage } from '@eb-en-vloed/app'

/**
 * Native storage: a SQLite database in the app's own data directory (iOS: Library/CapacitorDatabase, Android: the
 * app's databases directory). Unlike IndexedDB in a web view, the OS never evicts it when space runs low.
 * Each diary day is a row with the entry as JSON; settings live in a key/value table.
 */

const DB_NAME = 'ebenvloed'

/** Append-only: each step upgrades the schema to `toVersion`. */
const UPGRADES = [
  {
    toVersion: 1,
    statements: [
      `CREATE TABLE IF NOT EXISTS entries (
        date TEXT PRIMARY KEY NOT NULL,
        data TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );`,
    ],
  },
]
const SCHEMA_VERSION = UPGRADES.at(-1)!.toVersion

const UPSERT_ENTRY = 'INSERT INTO entries (date, data, updated_at) VALUES (?, ?, ?) ON CONFLICT (date) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at;'
const UPSERT_META = 'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value;'

let dbPromise: Promise<SQLiteDBConnection> | undefined

function openDb(): Promise<SQLiteDBConnection> {
  dbPromise ??= (async () => {
    const sqlite = new SQLiteConnection(CapacitorSQLite)
    await sqlite.addUpgradeStatement(DB_NAME, UPGRADES)
    // After a web view reload (e.g. live reload) the native connection still exists.
    const consistent = (await sqlite.checkConnectionsConsistency()).result
    const exists = (await sqlite.isConnection(DB_NAME, false)).result
    const db = consistent && exists ? await sqlite.retrieveConnection(DB_NAME, false) : await sqlite.createConnection(DB_NAME, false, 'no-encryption', SCHEMA_VERSION, false)
    if (!(await db.isDBOpen()).result) await db.open()
    return db
  })()
  dbPromise.catch(() => (dbPromise = undefined))
  return dbPromise
}

const entryRow = (e: DayEntry) => [e.date, JSON.stringify(e), e.updatedAt ?? 0]

let queue: Promise<unknown> = Promise.resolve()

/** Writes run one after another, in the order they were made. */
function write(fn: (db: SQLiteDBConnection) => Promise<unknown>): Promise<void> {
  const run = queue.then(async () => void (await fn(await openDb())))
  queue = run.catch(() => {})
  return run
}

const writeSet = (set: capSQLiteSet[]) => write((db) => db.executeSet(set, true))

const sqliteStorage: Storage = {
  async loadAll() {
    const db = await openDb()
    const [rows, meta] = await Promise.all([db.query('SELECT data FROM entries;'), db.query("SELECT value FROM meta WHERE key = 'settings';")])
    const entries = (rows.values ?? []).map((r: { data: string }) => JSON.parse(r.data) as DayEntry)
    const settings = meta.values?.[0] ? (JSON.parse(meta.values[0].value) as Partial<Settings>) : undefined
    return { entries, settings }
  },
  putEntry: (entry) => write((db) => db.run(UPSERT_ENTRY, entryRow(entry))),
  deleteEntry: (date) => write((db) => db.run('DELETE FROM entries WHERE date = ?;', [date])),
  putEntries: (entries) => (entries.length ? writeSet([{ statement: UPSERT_ENTRY, values: entries.map(entryRow) }]) : Promise.resolve()),
  putSettings: (settings) => write((db) => db.run(UPSERT_META, ['settings', JSON.stringify(settings)])),
  replaceAll: (entries, settings) =>
    writeSet([
      { statement: 'DELETE FROM entries;', values: [] },
      ...(entries.length ? [{ statement: UPSERT_ENTRY, values: entries.map(entryRow) }] : []),
      { statement: UPSERT_META, values: ['settings', JSON.stringify(settings)] },
    ]),
  requestPersistence: async () => true,
  isPersisted: async () => true,
  persistedNote: 'Je gegevens staan in de database van de app op dit apparaat; het systeem ruimt ze niet zomaar op.',
}

/** In a plain browser (`pnpm dev`, to preview the app shell) nothing is stored: a reload starts empty. */
function memoryStorage(): Storage {
  const entries = new Map<string, DayEntry>()
  let settings: Settings | undefined
  const done = Promise.resolve()
  return {
    loadAll: async () => ({ entries: [...entries.values()], settings }),
    putEntry: (e) => (entries.set(e.date, e), done),
    deleteEntry: (date) => (entries.delete(date), done),
    putEntries: (list) => (list.forEach((e) => entries.set(e.date, e)), done),
    putSettings: (s) => ((settings = s), done),
    replaceAll: (list, s) => (entries.clear(), list.forEach((e) => entries.set(e.date, e)), (settings = s), done),
    requestPersistence: async () => undefined,
    isPersisted: async () => false,
    persistedNote: '',
  }
}

const base = Capacitor.isNativePlatform() ? sqliteStorage : memoryStorage()

let markLoaded = () => {}
/** Settles after the diary has been loaded for the first time (also on failure); the splash screen waits for it. */
export const firstLoad = new Promise<void>((resolve) => (markLoaded = resolve))

export const storage: Storage = {
  ...base,
  loadAll: () => base.loadAll().finally(markLoaded),
}
