const worker = new Worker(new URL('../workers/assetWorker.js', import.meta.url), {
    type: 'module',
});

let seq = 0;
const pending = new Map();

worker.onmessage = (e) => {
    const { id, ok, payload, error } = e.data;
    const task = pending.get(id);
    if (!task) return;
    pending.delete(id);
    if (ok) task.resolve(payload);
    else task.reject(new Error(error));
};

function runWorkerTask(type, data, transfer = []) {
    return new Promise((resolve, reject) => {
        const id = ++seq;
        pending.set(id, { resolve, reject });
        worker.postMessage({ id, type, data }, transfer);
    });
}

export async function parseDirectXInWorker(arrayBuffer, fileName) {
    const res = await runWorkerTask(
        'PARSE_DIRECTX',
        { arrayBuffer, fileName, origin: window.location.origin },
        [arrayBuffer]
    );

    const gltfJson = JSON.parse(res.gltfJsonString);
    if (res.binBuffer && gltfJson.buffers?.[0]) {
        const binBlob = new Blob([res.binBuffer], { type: 'application/octet-stream' });
        gltfJson.buffers[0].uri = URL.createObjectURL(binBlob);
    }

    const finalBlob = new Blob([JSON.stringify(gltfJson)], { type: 'model/gltf+json' });
    return {
        modelUrl: URL.createObjectURL(finalBlob),
        modelName: res.fileName,
        materialTextureMap: res.materialTextureMap,
    };
}

export async function parseContainerInWorker(arrayBuffer, fileName) {
    const res = await runWorkerTask(
        'PARSE_CONTAINER',
        { arrayBuffer, fileName },
        [arrayBuffer]
    );

    const extractedImages = res.extractedImages.map((im) => {
        const blob = new Blob([im.imgBuf], {
            type: im.ext === 'jpg' ? 'image/jpeg' : im.ext === 'png' ? 'image/png' : 'application/octet-stream',
        });
        return {
            w: im.w,
            h: im.h,
            ext: im.ext,
            partId: im.partId,
            file: new File([blob], `${im.partId}.${im.ext}`, { type: blob.type }),
        };
    });

    return {
        extractedImages,
        dxPartName: res.dxPartName,
        dxBuffer: res.dxBuffer,
    };
}