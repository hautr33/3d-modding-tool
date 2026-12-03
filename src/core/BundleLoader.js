import { getCachedBlob, putCachedBlob } from './IdbCache';

export class PhidoiBundleReader {
    constructor() {
        this.mode = null;
        this.rootHandle = null;
        this.fileMap = new Map();
        this.folderName = '';
        this.urlCache = new Map();
    }

    clearUrlCache() {
        for (const url of this.urlCache.values()) {
            URL.revokeObjectURL(url);
        }
        this.urlCache.clear();
    }

    async openWithDirectoryPicker() {
        const handle = await window.showDirectoryPicker({ mode: 'read' });
        this.clearUrlCache();
        this.mode = 'handle';
        this.rootHandle = handle;
        this.fileMap.clear();
        this.folderName = handle.name;
        return this.loadDatabases();
    }

    async openWithFileList(fileList) {
        this.clearUrlCache();
        this.mode = 'filelist';
        this.rootHandle = null;
        this.fileMap.clear();

        const files = Array.from(fileList);
        if (files.length === 0) throw new Error('Thư mục trống.');

        const firstRel = files[0].webkitRelativePath || files[0].name;
        this.folderName = firstRel.split('/')[0] || 'PhiDoi-Bundle';

        for (const f of files) {
            const rel = (f.webkitRelativePath || f.name).replace(/\\/g, '/');
            const subPath = rel.includes('/') ? rel.slice(rel.indexOf('/') + 1) : rel;
            this.fileMap.set(subPath.toLowerCase(), f);
        }
        return this.loadDatabases();
    }

    async getFileByRelPath(relPath) {
        const clean = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
        if (!clean) return null;

        if (this.mode === 'filelist') {
            return this.fileMap.get(clean.toLowerCase()) || null;
        }

        if (this.mode === 'handle' && this.rootHandle) {
            try {
                const parts = clean.split('/');
                let dir = this.rootHandle;
                for (let i = 0; i < parts.length - 1; i++) {
                    dir = await dir.getDirectoryHandle(parts[i]);
                }
                const fileHandle = await dir.getFileHandle(parts[parts.length - 1]);
                return await fileHandle.getFile();
            } catch {
                return null;
            }
        }
        return null;
    }

    async getImageUrl(relPath) {
        const cacheKey = `${this.folderName}:${relPath.toLowerCase()}`;
        if (this.urlCache.has(cacheKey)) {
            const existing = this.urlCache.get(cacheKey);
            this.urlCache.delete(cacheKey);
            this.urlCache.set(cacheKey, existing);
            return existing;
        }

        // 1. Kiểm tra IndexedDB trước
        let blob = await getCachedBlob(cacheKey);
        if (!blob) {
            // 2. Đọc từ ổ đĩa và lưu vào IndexedDB
            const file = await this.getFileByRelPath(relPath);
            if (!file) return null;
            blob = file;
            putCachedBlob(cacheKey, blob);
        }

        const url = URL.createObjectURL(blob);
        if (this.urlCache.size >= 1500) {
            const oldestKey = this.urlCache.keys().next().value;
            URL.revokeObjectURL(this.urlCache.get(oldestKey));
            this.urlCache.delete(oldestKey);
        }
        this.urlCache.set(cacheKey, url);
        return url;
    }

    async readJson(relPath, fallback = null) {
        const file = await this.getFileByRelPath(relPath);
        if (!file) return fallback;
        return JSON.parse(await file.text());
    }

    async loadDatabases() {
        const [namesMap, userMerged, infLinks, imagesLinks, graphData, imagesIndex] =
            await Promise.all([
                this.readJson('data/names-map.json', {}),
                this.readJson('data/user-merged.json', {}),
                this.readJson('data/inf-links.json', null),
                this.readJson('data/images-links.json', null),
                this.readJson('data/graph.json', null),
                this.readJson('data/images-index.json', []),
            ]);

        return {
            folderName: this.folderName,
            namesMap: namesMap || {},
            userMerged: userMerged || {},
            infLinks: infLinks || null,
            imagesLinks: imagesLinks || null,
            graphData: graphData || null,
            imagesIndex: Array.isArray(imagesIndex) ? imagesIndex : [],
        };
    }
}

export const bundleReader = new PhidoiBundleReader();