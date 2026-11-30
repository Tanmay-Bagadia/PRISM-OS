import type { VaultFolder, VaultSession } from '../../types/longitudinal';

const DB_NAME = 'prism_local_vault.db';
const VAULT_KEY_STORAGE = 'prism_vault_aes_key_v1';

interface EncryptedSessionFields {
  v: 1 | 2;
  iv: string;
  ct: string;
  tag?: string;
}

type StoredVaultSession = VaultSession & { _encrypted?: EncryptedSessionFields };

interface SessionRow {
  id: string;
  timestamp: string;
  title: string;
  domainTag: string;
  folderId: string | null;
  metricsJson: string;
  rawSnippet: string;
  hydratedReport: string;
  redactionMapJson: string | null;
  encryptedJson: string | null;
}

interface FolderRow {
  id: string;
  name: string;
  color: string | null;
  createdAt: string;
}

interface SqliteDatabase {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, ...params: unknown[]): Promise<unknown>;
  getFirstAsync<T>(source: string, ...params: unknown[]): Promise<T | null>;
  getAllAsync<T>(source: string, ...params: unknown[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

const memoryVault = new Map<string, StoredVaultSession>();
const memoryFolders = new Map<string, VaultFolder>();
let dbPromise: Promise<SqliteDatabase | null> | null = null;

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i]!.toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const len = Math.floor(hex.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function getExpoCrypto(): typeof import('expo-crypto') | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-crypto') as typeof import('expo-crypto');
  } catch {
    return null;
  }
}

function getSecureStore(): typeof import('expo-secure-store') | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-secure-store') as typeof import('expo-secure-store');
  } catch {
    return null;
  }
}

async function getRandomBytes(length: number): Promise<Uint8Array | null> {
  const expoCrypto = getExpoCrypto();
  if (expoCrypto?.getRandomBytesAsync) {
    return expoCrypto.getRandomBytesAsync(length);
  }
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    return globalThis.crypto.getRandomValues(new Uint8Array(length));
  }
  return null;
}

async function sha256Bytes(input: Uint8Array): Promise<Uint8Array | null> {
  const expoCrypto = getExpoCrypto();
  if (typeof expoCrypto?.digest === 'function') {
    const ab = input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength) as ArrayBuffer;
    const digest = await expoCrypto.digest(expoCrypto.CryptoDigestAlgorithm.SHA256, ab);
    return new Uint8Array(digest);
  }
  if (globalThis.crypto?.subtle) {
    const ab = input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength) as ArrayBuffer;
    const digest = await globalThis.crypto.subtle.digest('SHA-256', ab);
    return new Uint8Array(digest);
  }
  return null;
}

/**
 * Retrieves or generates a 256-bit vault key stored in Keychain / Keystore via expo-secure-store.
 */
async function getRawVaultKey(createIfMissing: boolean): Promise<Uint8Array | null> {
  const secureStore = getSecureStore();
  if (!secureStore) return null;

  try {
    const existingHex = await secureStore.getItemAsync(VAULT_KEY_STORAGE);
    if (existingHex && existingHex.length === 64) {
      return hexToBytes(existingHex);
    }

    if (!createIfMissing) return null;

    const raw = await getRandomBytes(32);
    if (!raw || raw.length !== 32) return null;

    await secureStore.setItemAsync(VAULT_KEY_STORAGE, bytesToHex(raw));
    return raw;
  } catch {
    return null;
  }
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function xorCtrTransform(
  key: Uint8Array,
  iv: Uint8Array,
  data: Uint8Array
): Promise<Uint8Array | null> {
  const out = new Uint8Array(data.length);
  const blockCount = Math.ceil(data.length / 32);

  for (let block = 0; block < blockCount; block++) {
    const counter = new Uint8Array(4);
    counter[0] = (block >>> 24) & 0xff;
    counter[1] = (block >>> 16) & 0xff;
    counter[2] = (block >>> 8) & 0xff;
    counter[3] = block & 0xff;

    const keystream = await sha256Bytes(concatBytes(key, iv, counter));
    if (!keystream) return null;

    const start = block * 32;
    const end = Math.min(data.length, start + 32);
    for (let i = start; i < end; i++) {
      out[i] = data[i]! ^ keystream[i - start]!;
    }
  }
  return out;
}

async function encryptSession(session: VaultSession): Promise<StoredVaultSession> {
  const key = await getRawVaultKey(true);
  if (!key) return { ...session };

  try {
    const iv = await getRandomBytes(16);
    if (!iv) return { ...session };

    const sensitivePayload = JSON.stringify({
      rawSnippet: session.rawSnippet,
      hydratedReport: session.hydratedReport,
      ...(session.redactionMap !== undefined ? { redactionMap: session.redactionMap } : {}),
    });
    const encoded = new TextEncoder().encode(sensitivePayload);
    const ct = await xorCtrTransform(key, iv, encoded);
    if (!ct) return { ...session };

    const tagBytes = await sha256Bytes(concatBytes(key, iv, ct));
    if (!tagBytes) return { ...session };

    const { rawSnippet: _r, hydratedReport: _h, redactionMap: _m, ...safeMeta } = session;
    return {
      ...safeMeta,
      rawSnippet: '',
      hydratedReport: '',
      _encrypted: {
        v: 2,
        iv: bytesToHex(iv),
        ct: bytesToHex(ct),
        tag: bytesToHex(tagBytes),
      },
    };
  } catch {
    return { ...session };
  }
}

async function decryptSession(stored: StoredVaultSession): Promise<VaultSession> {
  if (!stored._encrypted) return stored;

  const { _encrypted, ...base } = stored;
  if (!_encrypted.iv || !_encrypted.ct) {
    return {
      ...base,
      rawSnippet: base.rawSnippet ?? '',
      hydratedReport: base.hydratedReport ?? '',
    };
  }

  const key = await getRawVaultKey(false);
  if (!key) {
    return { ...base, rawSnippet: '', hydratedReport: '' };
  }

  try {
    const iv = hexToBytes(_encrypted.iv);
    const ct = hexToBytes(_encrypted.ct);

    if (_encrypted.v === 2 && _encrypted.tag) {
      const expectedTag = await sha256Bytes(concatBytes(key, iv, ct));
      if (!expectedTag || bytesToHex(expectedTag) !== _encrypted.tag) {
        return { ...base, rawSnippet: '', hydratedReport: '' };
      }
      const plain = await xorCtrTransform(key, iv, ct);
      if (!plain) return { ...base, rawSnippet: '', hydratedReport: '' };

      const parsed = JSON.parse(new TextDecoder().decode(plain)) as {
        rawSnippet?: string;
        hydratedReport?: string;
        redactionMap?: Record<string, string>;
      };
      return {
        ...base,
        rawSnippet: parsed.rawSnippet ?? '',
        hydratedReport: parsed.hydratedReport ?? '',
        ...(parsed.redactionMap !== undefined ? { redactionMap: parsed.redactionMap } : {}),
      };
    }

    return { ...base, rawSnippet: '', hydratedReport: '' };
  } catch {
    return { ...base, rawSnippet: '', hydratedReport: '' };
  }
}

async function openVaultDb(): Promise<SqliteDatabase | null> {
  if (!dbPromise) {
    dbPromise = (async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const sqlite = require('expo-sqlite') as {
          openDatabaseAsync?: (name: string) => Promise<SqliteDatabase>;
        };
        if (!sqlite.openDatabaseAsync) return null;

        const db = await sqlite.openDatabaseAsync(DB_NAME);
        await db.execAsync(`
          CREATE TABLE IF NOT EXISTS folders (
            id TEXT PRIMARY KEY NOT NULL,
            name TEXT NOT NULL,
            color TEXT,
            createdAt TEXT NOT NULL
          );
          CREATE TABLE IF NOT EXISTS sessions (
            id TEXT PRIMARY KEY NOT NULL,
            timestamp TEXT NOT NULL,
            title TEXT NOT NULL,
            domainTag TEXT NOT NULL,
            folderId TEXT,
            metricsJson TEXT NOT NULL,
            rawSnippet TEXT NOT NULL,
            hydratedReport TEXT NOT NULL,
            redactionMapJson TEXT,
            encryptedJson TEXT
          );
        `);
        return db;
      } catch {
        return null;
      }
    })();
  }
  return dbPromise;
}

function rowToStoredSession(row: SessionRow): StoredVaultSession {
  const session: StoredVaultSession = {
    id: row.id,
    timestamp: row.timestamp,
    title: row.title,
    domainTag: row.domainTag,
    folderId: row.folderId ?? null,
    metrics: JSON.parse(row.metricsJson || '[]'),
    rawSnippet: row.rawSnippet,
    hydratedReport: row.hydratedReport,
    ...(row.redactionMapJson ? { redactionMap: JSON.parse(row.redactionMapJson) } : {}),
    ...(row.encryptedJson ? { _encrypted: JSON.parse(row.encryptedJson) } : {}),
  };
  return session;
}

function rowToFolder(row: FolderRow): VaultFolder {
  return {
    id: row.id,
    name: row.name,
    ...(row.color !== null ? { color: row.color } : {}),
    createdAt: row.createdAt,
  };
}

/** Persist or update a session strictly on-device. */
export async function saveVaultSession(session: VaultSession): Promise<void> {
  const stored = await encryptSession(session);
  const db = await openVaultDb();
  if (!db) {
    memoryVault.set(stored.id, stored);
    return;
  }

  await db.runAsync(
    `INSERT OR REPLACE INTO sessions
      (id, timestamp, title, domainTag, folderId, metricsJson, rawSnippet, hydratedReport, redactionMapJson, encryptedJson)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    stored.id,
    stored.timestamp,
    stored.title,
    stored.domainTag,
    stored.folderId ?? null,
    JSON.stringify(stored.metrics),
    stored.rawSnippet,
    stored.hydratedReport,
    stored.redactionMap ? JSON.stringify(stored.redactionMap) : null,
    stored._encrypted ? JSON.stringify(stored._encrypted) : null
  );
}

/** Retrieve and decrypt a single locally stored session by ID. */
export async function getVaultSession(id: string): Promise<VaultSession | null> {
  const db = await openVaultDb();
  if (!db) {
    const mem = memoryVault.get(id);
    return mem ? decryptSession(mem) : null;
  }

  const row = await db.getFirstAsync<SessionRow>('SELECT * FROM sessions WHERE id = ?', id);
  if (!row) return null;
  return decryptSession(rowToStoredSession(row));
}

/** List all locally stored sessions, sorted newest-first by timestamp. */
export async function listVaultSessions(): Promise<VaultSession[]> {
  const db = await openVaultDb();
  const storedSessions = db
    ? (await db.getAllAsync<SessionRow>('SELECT * FROM sessions ORDER BY timestamp DESC')).map(
        rowToStoredSession
      )
    : Array.from(memoryVault.values());

  const decrypted = await Promise.all(storedSessions.map(decryptSession));
  return decrypted.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

/** Delete a single session by ID from the local vault. */
export async function deleteVaultSession(id: string): Promise<void> {
  const db = await openVaultDb();
  if (!db) {
    memoryVault.delete(id);
    return;
  }
  await db.runAsync('DELETE FROM sessions WHERE id = ?', id);
}

/** Remove all sessions from the local vault. */
export async function clearVaultSessions(): Promise<void> {
  const db = await openVaultDb();
  if (!db) {
    memoryVault.clear();
    return;
  }
  await db.runAsync('DELETE FROM sessions');
}

/** Create a new folder strictly on-device. */
export async function createVaultFolder(name: string, color?: string): Promise<VaultFolder> {
  const folder: VaultFolder = {
    id: `folder_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim(),
    ...(color !== undefined ? { color } : {}),
    createdAt: new Date().toISOString(),
  };

  const db = await openVaultDb();
  if (!db) {
    memoryFolders.set(folder.id, folder);
    return folder;
  }

  await db.runAsync(
    'INSERT OR REPLACE INTO folders (id, name, color, createdAt) VALUES (?, ?, ?, ?)',
    folder.id,
    folder.name,
    folder.color ?? null,
    folder.createdAt
  );
  return folder;
}

/** List all locally stored folders, sorted deterministically by createdAt ascending. */
export async function listVaultFolders(): Promise<VaultFolder[]> {
  const db = await openVaultDb();
  if (!db) {
    return Array.from(memoryFolders.values()).sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt)
    );
  }
  const rows = await db.getAllAsync<FolderRow>('SELECT * FROM folders ORDER BY createdAt ASC');
  return rows.map(rowToFolder);
}

/** Rename an existing folder by ID if found. */
export async function renameVaultFolder(id: string, name: string): Promise<void> {
  const trimmed = name.trim();
  const db = await openVaultDb();
  if (!db) {
    const existing = memoryFolders.get(id);
    if (existing) {
      memoryFolders.set(id, { ...existing, name: trimmed });
    }
    return;
  }
  await db.runAsync('UPDATE folders SET name = ? WHERE id = ?', trimmed, id);
}

/**
 * Delete a folder by ID and move any sessions assigned to it back to Unfiled (folderId: null)
 * so user runs are never deleted.
 */
export async function deleteVaultFolder(id: string): Promise<void> {
  const db = await openVaultDb();
  if (!db) {
    memoryFolders.delete(id);
    for (const [sessionId, session] of memoryVault.entries()) {
      if (session.folderId === id) {
        memoryVault.set(sessionId, { ...session, folderId: null });
      }
    }
    return;
  }

  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM folders WHERE id = ?', id);
    await db.runAsync('UPDATE sessions SET folderId = NULL WHERE folderId = ?', id);
  });
}

/** Assign a session to a folder (or null for Unfiled). */
export async function moveSessionToFolder(
  sessionId: string,
  folderId: string | null
): Promise<void> {
  const db = await openVaultDb();
  if (!db) {
    const existing = memoryVault.get(sessionId);
    if (existing) {
      memoryVault.set(sessionId, { ...existing, folderId });
    }
    return;
  }
  await db.runAsync('UPDATE sessions SET folderId = ? WHERE id = ?', folderId, sessionId);
}
