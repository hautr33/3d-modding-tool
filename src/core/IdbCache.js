const DB_NAME = 'phidoi-studio-cache';
const STORE_NAME = 'media-blobs';
const MAX_ENTRIES = 600;

function openDb() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
                store.createIndex('ts', 'ts', { unique: false });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

export async function getCachedBlob(key) {
    try {
        const db = await openDb();
        return await new Promise((resolve) => {
            const tx = db.transaction(STORE_NAME, 'readonly');
            const req = tx.objectStore(STORE_NAME).get(key);
            req.onsuccess = () => resolve(req.result?.blob || null);
            req.onerror = () => resolve(null);
        });
    } catch {
        return null;
    }
}

export async function putCachedBlob(key, blob) {
    try {
        const db = await openDb();
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put({ key, blob, ts: Date.now() });

        // Dọn dẹp nếu vượt quá MAX_ENTRIES
        const countReq = store.count();
        countReq.onsuccess = () => {
            if (countReq.result > MAX_ENTRIES) {
                const cursorReq = store.index('ts').openCursor();
                let toDelete = countReq.result - MAX_ENTRIES;
                cursorReq.onsuccess = (e) => {
                    const cursor = e.target.result;
                    if (cursor && toDelete > 0) {
                        cursor.delete();
                        toDelete--;
                        cursor.continue();
                    }
                };
            }
        };
    } catch {
        // Bỏ qua nếu trình duyệt chặn storage
    }
}