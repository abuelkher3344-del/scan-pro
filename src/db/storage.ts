import { AppSettings, CvDraft, SavedSignature, ScannedDocument } from '../types';

const DB_NAME = 'scanpro_offline_db_v1';
const DB_VERSION = 1;

const STORES = {
  docs: 'documents',
  sigs: 'signatures',
  cvs: 'cv_drafts',
  meta: 'settings',
} as const;

const DEFAULT_SETTINGS: AppSettings = {
  lang: 'ar',
  theme: 'light',
  themeVersion: 2,
  pinEnabled: false,
  pinScope: 'ids',
  pinCode: '',
};

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.docs)) {
        db.createObjectStore(STORES.docs, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.sigs)) {
        db.createObjectStore(STORES.sigs, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.cvs)) {
        db.createObjectStore(STORES.cvs, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.meta)) {
        db.createObjectStore(STORES.meta, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getAll<T>(storeName: string): Promise<T[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

async function putItem<T>(storeName: string, item: T): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteItem(storeName: string, id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export const dbStorage = {
  async listDocuments(): Promise<ScannedDocument[]> {
    const docs = await getAll<ScannedDocument>(STORES.docs);
    return docs.sort((a, b) => b.updatedAt - a.updatedAt);
  },
  async saveDocument(doc: ScannedDocument): Promise<void> {
    await putItem(STORES.docs, doc);
  },
  async deleteDocument(id: string): Promise<void> {
    await deleteItem(STORES.docs, id);
  },

  async listSignatures(): Promise<SavedSignature[]> {
    const sigs = await getAll<SavedSignature>(STORES.sigs);
    return sigs.sort((a, b) => b.createdAt - a.createdAt);
  },
  async saveSignature(sig: SavedSignature): Promise<void> {
    await putItem(STORES.sigs, sig);
  },
  async deleteSignature(id: string): Promise<void> {
    await deleteItem(STORES.sigs, id);
  },

  async listCvDrafts(): Promise<CvDraft[]> {
    const list = await getAll<CvDraft>(STORES.cvs);
    return list.sort((a, b) => b.updatedAt - a.updatedAt);
  },
  async saveCvDraft(draft: CvDraft): Promise<void> {
    await putItem(STORES.cvs, draft);
  },
  async deleteCvDraft(id: string): Promise<void> {
    await deleteItem(STORES.cvs, id);
  },

  async getSettings(): Promise<AppSettings> {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORES.meta, 'readonly');
      const req = tx.objectStore(STORES.meta).get('app_settings');
      req.onsuccess = () => {
        if (req.result?.value) {
          const saved = req.result.value as AppSettings;
          // Upgrade v1 users to v2 Vibrant Light Mode default once
          if (!saved.themeVersion || saved.themeVersion < 2) {
            const migrated: AppSettings = { ...DEFAULT_SETTINGS, ...saved, theme: 'light', themeVersion: 2 };
            resolve(migrated);
          } else {
            resolve(saved);
          }
        } else {
          resolve({ ...DEFAULT_SETTINGS });
        }
      };
      req.onerror = () => resolve({ ...DEFAULT_SETTINGS });
    });
  },
  async saveSettings(settings: AppSettings): Promise<void> {
    await putItem(STORES.meta, { key: 'app_settings', value: { ...settings, themeVersion: 2 } });
  },
};
