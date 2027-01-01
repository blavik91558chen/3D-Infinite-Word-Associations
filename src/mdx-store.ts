import type { MdxTableInfo } from './mdx';

export interface StoredMdxRecord extends MdxTableInfo {
  data: ArrayBuffer;
}

const DB_NAME = '3d-infinite-word-associations';
const DB_VERSION = 1;
const STORE_NAME = 'mdx-tables';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前环境不支持 IndexedDB。'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('无法打开本地存储。'));
    request.onblocked = () => reject(new Error('本地存储被其他窗口占用。'));
  });
}

export async function listStoredMdx(): Promise<StoredMdxRecord[]> {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readonly');
      const request = transaction.objectStore(STORE_NAME).getAll();
      request.onsuccess = () => resolve(request.result as StoredMdxRecord[]);
      request.onerror = () => reject(request.error ?? new Error('无法读取已导入的联想 MDX。'));
      transaction.onerror = () => reject(transaction.error ?? new Error('无法读取已导入的联想 MDX。'));
    });
  } finally {
    database.close();
  }
}

export async function saveStoredMdx(record: StoredMdxRecord): Promise<void> {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put(record);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('无法保存联想 MDX。'));
      transaction.onabort = () => reject(transaction.error ?? new Error('无法保存联想 MDX。'));
    });
  } finally {
    database.close();
  }
}

export async function deleteStoredMdx(id: string): Promise<void> {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).delete(id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('无法删除联想 MDX。'));
      transaction.onabort = () => reject(transaction.error ?? new Error('无法删除联想 MDX。'));
    });
  } finally {
    database.close();
  }
}
