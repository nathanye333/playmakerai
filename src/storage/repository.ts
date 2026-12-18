import { validFormation, validPlay, validSavedRoute, type Formation, type Play, type SavedRoute } from "../domain/play";

interface Collection {
  plays: Play;
  formations: Formation;
  routes: SavedRoute;
}

type Store = keyof Collection;
const stores = ["plays", "formations", "routes"] as const;
const validators = { plays: validPlay, formations: validFormation, routes: validSavedRoute };

export interface Stored<T> {
  id: string;
  schemaVersion: 1;
  revision: number;
  updatedAt: number;
  data: T;
}

export class SaveConflict extends Error {
  constructor() {
    super("This item changed in another tab.");
    this.name = "SaveConflict";
  }
}

let connection: Promise<IDBDatabase> | undefined;

function database() {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("playmaker", 1);
    request.onupgradeneeded = () => {
      for (const store of stores) request.result.createObjectStore(store, { keyPath: "id" });
    };
    request.onblocked = () => reject(new Error("Close other Playmaker tabs and retry."));
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        connection = undefined;
      };
      resolve(db);
    };
  }).catch((error: unknown) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

function validate<K extends Store>(store: K, value: unknown): Stored<Collection[K]> {
  const record = value as Partial<Stored<Collection[K]>> | null;
  if (record?.schemaVersion !== 1 || !Number.isSafeInteger(record.revision) || record.revision! < 1
    || !Number.isFinite(record.updatedAt) || !validators[store](record.data) || record.id !== record.data?.id) {
    throw new Error("Saved data could not be read.");
  }
  return record as Stored<Collection[K]>;
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function write<K extends Store>(store: K, id: string, revision: number, update: (collection: IDBObjectStore) => void) {
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(store, "readwrite");
    const collection = transaction.objectStore(store);
    const request = collection.get(id);
    let failure: unknown;
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(failure ?? transaction.error ?? new Error("The change was interrupted."));
    request.onsuccess = () => {
      try {
        const current = request.result === undefined ? undefined : validate(store, request.result);
        if ((current?.revision ?? 0) !== revision) throw new SaveConflict();
        update(collection);
      } catch (error) {
        failure = error;
        transaction.abort();
      }
    };
  });
}

export const repository = {
  async list<K extends Store>(store: K) {
    const db = await database();
    const records = await result(db.transaction(store).objectStore(store).getAll());
    return records.map((record) => validate(store, record)).sort((a, b) => b.updatedAt - a.updatedAt);
  },

  async load<K extends Store>(store: K, id: string) {
    const db = await database();
    const record: unknown = await result(db.transaction(store).objectStore(store).get(id));
    return record === undefined ? undefined : validate(store, record);
  },

  async save<K extends Store>(store: K, data: Collection[K], revision = 0) {
    if (!validators[store](data)) throw new Error("This document contains invalid values.");
    const record = { id: data.id, data, schemaVersion: 1 as const, revision: revision + 1, updatedAt: Date.now() };
    await write(store, data.id, revision, (collection) => collection.put(record));
    return record;
  },

  async remove(store: Store, id: string, revision: number) {
    await write(store, id, revision, (collection) => collection.delete(id));
  },
};
