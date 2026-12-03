import * as THREE from 'three';
import { TGALoader } from 'three/examples/jsm/loaders/TGALoader.js';

const tgaLoader = new TGALoader();
const standardLoader = new THREE.TextureLoader();

export function loadTextureFromFile(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const isTga = file.name.toLowerCase().endsWith('.tga');
        const loader = isTga ? tgaLoader : standardLoader;

        loader.load(
            url,
            (texture) => {
                texture.name = file.name;
                texture.colorSpace = THREE.SRGBColorSpace;
                texture.wrapS = THREE.RepeatWrapping;
                texture.wrapT = THREE.RepeatWrapping;
                texture.needsUpdate = true;
                URL.revokeObjectURL(url);
                resolve(texture);
            },
            undefined,
            (err) => {
                URL.revokeObjectURL(url);
                reject(err);
            }
        );
    });
}

export function extractTexturePreview(texture) {
    if (!texture || !texture.image) return null;
    const img = texture.image;
    const w = img.width || 128;
    const h = img.height || 128;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    if (img.data) {
        // DataTexture từ TGALoader
        const imgData = ctx.createImageData(w, h);
        const src = img.data;
        const dst = imgData.data;

        if (src.length === w * h * 4) {
            dst.set(src);
        } else if (src.length === w * h * 3) {
            for (let i = 0, j = 0; i < src.length; i += 3, j += 4) {
                dst[j] = src[i];
                dst[j + 1] = src[i + 1];
                dst[j + 2] = src[i + 2];
                dst[j + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);
    } else {
        // HTMLImageElement / ImageBitmap / Canvas
        try {
            ctx.drawImage(img, 0, 0, w, h);
        } catch {
            return null;
        }
    }

    return {
        dataUrl: canvas.toDataURL('image/png'),
        width: w,
        height: h,
        name: texture.name || 'Embedded Texture',
    };
}