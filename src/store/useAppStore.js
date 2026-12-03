import { create } from 'zustand';
import { resolveFloor10Owner } from '../core/phidoiRules';
import { bundleReader } from '../core/BundleLoader';
import { loadTextureFromFile, extractTexturePreview } from '../core/TgaLoaderExt';

export const useAppStore = create((set, get) => ({
    activeModule: 'studio',
    setActiveModule: (activeModule) => set({ activeModule }),

    // Dữ liệu 3D Model
    modelUrl: null,
    modelName: '',
    activeResourceId: '',
    materialTextureMap: {},
    textureFiles: {},
    carvedAssets: [],

    // Thư mục cha PhiDoi-Bundle
    bundleLoaded: false,
    bundleFolderName: '',
    phidoiDb: {
        namesMap: {},
        userMerged: {},
        infLinks: null,
        imagesLinks: null,
        graphData: null,
        imagesIndex: [],
        byOwnerId: new Map(),
        byPartId: new Map(),
        bySha: new Map(),
    },

    // Tương tác Mesh & Preview Texture 2D
    selectedMesh: null,
    selectedMeshPreview: null, // { dataUrl, width, height, name }
    sceneRef: null,

    // Animation & Timeline Scrubbing
    animationsRef: [],
    animationNames: [],
    activeAnimation: 'None',
    isPlaying: true,
    animDuration: 0,
    playbackSpeed: 1,
    scrubRequest: null, // { time: number, nonce: number }

    // Hiển thị & Môi trường HDRI
    wireframe: false,
    showSkeleton: false,
    envPreset: 'studio',
    showEnvBg: false,
    enableShadows: true,
    isLoading: false,

    setLoading: (isLoading) => set({ isLoading }),
    setEnvPreset: (envPreset) => set({ envPreset }),
    setShowEnvBg: (showEnvBg) => set({ showEnvBg }),
    setEnableShadows: (enableShadows) => set({ enableShadows }),

    refreshSelectedMeshPreview: () => {
        const mesh = get().selectedMesh;
        if (!mesh?.material) {
            set({ selectedMeshPreview: null });
            return;
        }
        const preview = extractTexturePreview(mesh.material.map);
        set({ selectedMeshPreview: preview });
    },

    setSelectedMesh: (mesh) => {
        const preview = mesh?.material ? extractTexturePreview(mesh.material.map) : null;
        set({ selectedMesh: mesh, selectedMeshPreview: preview });
    },

    selectPhidoiBundleFolder: async (fallbackFileList = null) => {
        try {
            set({ isLoading: true });
            const data = fallbackFileList
                ? await bundleReader.openWithFileList(fallbackFileList)
                : await bundleReader.openWithDirectoryPicker();

            const byOwnerId = new Map();
            const byPartId = new Map();
            const bySha = new Map();

            for (const item of data.imagesIndex) {
                if (item.sha1 && !bySha.has(item.sha1)) bySha.set(item.sha1, item);
                if (item.pown) {
                    if (!byOwnerId.has(item.pown)) byOwnerId.set(item.pown, []);
                    byOwnerId.get(item.pown).push(item);
                }
                if (item.pid) {
                    if (!byPartId.has(item.pid)) byPartId.set(item.pid, []);
                    byPartId.get(item.pid).push(item);
                }
            }

            set({
                bundleLoaded: true,
                bundleFolderName: data.folderName,
                phidoiDb: {
                    namesMap: data.namesMap,
                    userMerged: data.userMerged,
                    infLinks: data.infLinks,
                    imagesLinks: data.imagesLinks,
                    graphData: data.graphData,
                    imagesIndex: data.imagesIndex,
                    byOwnerId,
                    byPartId,
                    bySha,
                },
            });
        } catch (err) {
            if (err.name !== 'AbortError') {
                alert(`Không thể mở thư mục: ${err.message}`);
            }
        } finally {
            set({ isLoading: false });
        }
    },

    getBundleImageFile: async (imageRecord, preferPng = false) => {
        if (!get().bundleLoaded || !imageRecord) return null;
        if (preferPng && imageRecord.ext === 'tga' && imageRecord.sha1) {
            const pngFile = await bundleReader.getFileByRelPath(`images/_png/${imageRecord.sha1}.png`);
            if (pngFile) return pngFile;
        }
        return await bundleReader.getFileByRelPath(`images/${imageRecord.path}`);
    },

    sendShaTextureTo3D: async (sha1) => {
        const { phidoiDb, selectedMesh, sceneRef, getBundleImageFile, refreshSelectedMeshPreview } = get();
        const rec = phidoiDb.bySha.get(sha1);
        if (!rec) return;

        const file = await getBundleImageFile(rec, false);
        if (!file) return;

        const texture = await loadTextureFromFile(file);
        let targetMesh = selectedMesh;
        if (!targetMesh && sceneRef) {
            sceneRef.traverse((c) => {
                if (!targetMesh && c.isMesh) targetMesh = c;
            });
        }

        if (targetMesh?.material) {
            targetMesh.material.map = texture;
            targetMesh.material.color.set('#ffffff');
            targetMesh.material.needsUpdate = true;
            refreshSelectedMeshPreview();
            set({ activeModule: 'studio' });
        } else {
            set((s) => ({
                textureFiles: { ...s.textureFiles, [file.name.toLowerCase()]: file },
                activeModule: 'studio',
            }));
        }
    },

    setModelData: ({ modelUrl, modelName, materialTextureMap }) => {
        const stem = modelName.replace(/\.[^.]+$/, '');
        const idMatch = stem.match(/\d{8}/);
        set({
            modelUrl,
            modelName,
            activeResourceId: idMatch ? idMatch[0] : stem,
            materialTextureMap,
            selectedMesh: null,
            selectedMeshPreview: null,
            activeAnimation: 'None',
            animDuration: 0,
            activeModule: 'studio',
        });
    },

    addTextureFiles: (files) =>
        set((state) => {
            const updated = { ...state.textureFiles };
            files.forEach((file) => {
                updated[file.name.toLowerCase()] = file;
            });
            return { textureFiles: updated };
        }),

    addCarvedAssets: (items) =>
        set((state) => ({
            carvedAssets: [...items, ...state.carvedAssets].slice(0, 200),
        })),

    setSceneData: (sceneRef, animationsRef) => {
        const names = animationsRef.map((clip) => clip.name);
        const firstClip = animationsRef[0];
        set({
            sceneRef,
            animationsRef,
            animationNames: names,
            activeAnimation: names.length > 0 ? names[0] : 'None',
            animDuration: firstClip ? firstClip.duration : 0,
            isPlaying: true,
        });
    },

    setActiveAnimation: (name) => {
        const clip = get().animationsRef.find((c) => c.name === name);
        set({
            activeAnimation: name,
            animDuration: clip ? clip.duration : 0,
            isPlaying: true,
        });
    },
    setIsPlaying: (isPlaying) => set({ isPlaying }),
    setPlaybackSpeed: (playbackSpeed) => set({ playbackSpeed }),
    requestScrubTime: (time) =>
        set({
            isPlaying: false,
            scrubRequest: { time, nonce: performance.now() },
        }),

    setWireframe: (wireframe) => set({ wireframe }),
    setShowSkeleton: (showSkeleton) => set({ showSkeleton }),

    lookupIdMetadata: (rawId) => {
        const { phidoiDb } = get();
        const id = String(rawId || '').replace(/\.[^.]+$/, '');
        if (!id) return null;

        const ownerId = resolveFloor10Owner(id);
        const nameEntry = phidoiDb.namesMap[id] || (ownerId && phidoiDb.namesMap[ownerId]) || null;
        const effectName = phidoiDb.userMerged?.effects?.[id] || null;
        const petName =
            phidoiDb.userMerged?.petOf?.[id] ||
            (ownerId && phidoiDb.userMerged?.petOf?.[ownerId]) ||
            null;
        const mapName = id.length >= 4 ? phidoiDb.userMerged?.maps?.[id.slice(0, 4)] || null : null;

        const objRecords =
            phidoiDb.infLinks?.O?.filter(
                (o) => o.i === id || o.i === ownerId || o.f === id || o.e?.includes(id)
            ) || [];
        const effRecords =
            phidoiDb.infLinks?.E?.filter(
                (e) => e.i === id || e.i === ownerId || e.f === id || e.t === id
            ) || [];

        const linkedImages = [
            ...(phidoiDb.byOwnerId.get(id) || []),
            ...(ownerId && ownerId !== id ? phidoiDb.byOwnerId.get(ownerId) || [] : []),
            ...(phidoiDb.byPartId.get(id) || []),
        ];

        return {
            id,
            ownerId,
            viName: nameEntry?.[0] || '',
            viDesc: nameEntry?.[1] || '',
            effectName,
            petName,
            mapName,
            objRecords,
            effRecords,
            linkedImages,
        };
    },
}));