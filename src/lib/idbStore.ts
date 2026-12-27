import { openDB, type IDBPDatabase } from 'idb';
import type { ActiveTimerState, PendingSyncItem } from '../types/models';

const DB_NAME = 'studyforge-offline-db';
const DB_VERSION = 1;

interface StudyForgeIDB {
  activeTimer: {
    key: string; // userId
    value: ActiveTimerState;
  };
  pendingQueue: {
    key: string; // item.id
    value: PendingSyncItem;
  };
  meta: {
    key: string;
    value: { key: string; value: unknown; updatedAt: number };
  };
}

let dbPromise: Promise<IDBPDatabase<StudyForgeIDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<StudyForgeIDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('activeTimer')) {
          db.createObjectStore('activeTimer');
        }
        if (!db.objectStoreNames.contains('pendingQueue')) {
          db.createObjectStore('pendingQueue', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveLocalActiveTimer(userId: string, state: ActiveTimerState | null) {
  try {
    const db = await getDb();
    if (state) {
      await db.put('activeTimer', state, userId);
      localStorage.setItem(`sf_active_timer_${userId}`, JSON.stringify(state));
    } else {
      await db.delete('activeTimer', userId);
      localStorage.removeItem(`sf_active_timer_${userId}`);
    }
  } catch {
    // Fallback strictly to localStorage if IndexedDB is restricted
    if (state) localStorage.setItem(`sf_active_timer_${userId}`, JSON.stringify(state));
    else localStorage.removeItem(`sf_active_timer_${userId}`);
  }
}

export async function loadLocalActiveTimer(userId: string): Promise<ActiveTimerState | null> {
  try {
    const db = await getDb();
    const record = await db.get('activeTimer', userId);
    if (record) return record;
  } catch {
    // Fall through to localStorage
  }
  try {
    const raw = localStorage.getItem(`sf_active_timer_${userId}`);
    return raw ? (JSON.parse(raw) as ActiveTimerState) : null;
  } catch {
    return null;
  }
}

export async function enqueuePendingSync(item: PendingSyncItem) {
  const db = await getDb();
  await db.put('pendingQueue', item);
}

export async function getAllPendingSync(): Promise<PendingSyncItem[]> {
  try {
    const db = await getDb();
    const items = await db.getAll('pendingQueue');
    return items.sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return [];
  }
}

export async function removePendingSync(id: string) {
  try {
    const db = await getDb();
    await db.delete('pendingQueue', id);
  } catch {
    // no-op
  }
}

export async function updatePendingSyncAttempt(id: string, lastError: string) {
  try {
    const db = await getDb();
    const item = await db.get('pendingQueue', id);
    if (item) {
      item.attempts += 1;
      item.lastError = lastError;
      await db.put('pendingQueue', item);
    }
  } catch {
    // no-op
  }
}

export async function saveSnapshotMeta(key: string, value: unknown) {
  try {
    const db = await getDb();
    await db.put('meta', { key, value, updatedAt: Date.now() });
  } catch {
    // no-op
  }
}

export async function loadSnapshotMeta<T>(key: string): Promise<T | null> {
  try {
    const db = await getDb();
    const entry = await db.get('meta', key);
    return entry ? (entry.value as T) : null;
  } catch {
    return null;
  }
}
