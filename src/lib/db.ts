import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { HistoryRecord } from '../types/soniox';

interface StudioDB extends DBSchema {
  history: {
    key: string;
    value: HistoryRecord;
    indexes: { 'by-createdAt': number };
  };
}

const DB_NAME = 'soniox-subtitle-studio';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<StudioDB>> | null = null;

function getDb(): Promise<IDBPDatabase<StudioDB>> {
  if (!dbPromise) {
    dbPromise = openDB<StudioDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('history')) {
          const store = db.createObjectStore('history', { keyPath: 'id' });
          store.createIndex('by-createdAt', 'createdAt');
        }
      },
    });
  }
  return dbPromise;
}

export async function saveHistoryRecord(record: HistoryRecord): Promise<void> {
  const db = await getDb();
  await db.put('history', record);
}

export async function listHistoryRecords(): Promise<HistoryRecord[]> {
  const db = await getDb();
  const items = await db.getAllFromIndex('history', 'by-createdAt');
  return items.reverse();
}

export async function getHistoryRecord(id: string): Promise<HistoryRecord | undefined> {
  const db = await getDb();
  return db.get('history', id);
}

export async function deleteHistoryRecord(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('history', id);
}

export async function clearAllHistory(): Promise<void> {
  const db = await getDb();
  await db.clear('history');
}
