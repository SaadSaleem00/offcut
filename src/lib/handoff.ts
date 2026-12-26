// Carries files dropped on the home page over to the tool page. Stored on this device only,
// and deleted as soon as the tool picks them up.
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('offcut', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('handoff');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('handoff', 'readwrite');
      const req = work(tx.objectStore('handoff'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const putFiles = (files: File[]) => run((s) => s.put(files, 'files'));
export const clearFiles = () => run((s) => s.delete('files'));
export async function takeFiles(): Promise<File[]> {
  try {
    const files = (await run((s) => s.get('files'))) as File[] | undefined;
    if (files) await clearFiles();
    return files ?? [];
  } catch {
    return []; // private windows can block storage; the tool still works without it
  }
}
