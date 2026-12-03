import * as assimpNamespace from 'assimpjs';
import assimpWasmUrl from 'assimpjs/dist/assimpjs.wasm?url';

const initAssimp = assimpNamespace.default || assimpNamespace;
let ajsInstance = null;

async function getAssimp(origin) {
    if (!ajsInstance) {
        const resolvedWasm = assimpWasmUrl.startsWith('http')
            ? assimpWasmUrl
            : new URL(assimpWasmUrl, origin).href;

        ajsInstance = await initAssimp({
            locateFile: (file) => (file.endsWith('.wasm') ? resolvedWasm : file),
        });
    }
    return ajsInstance;
}

async function inflateRawBytes(compressedUint8) {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(compressedUint8);
    writer.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(buf);
}

async function normalizeDirectXBuffer(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    if (bytes.length < 24) return bytes;

    const header = new TextDecoder('latin1').decode(bytes.subarray(0, 16));
    if (!header.startsWith('xof ') || header.slice(8, 12) !== 'bzip') {
        return bytes;
    }

    const view = new DataView(arrayBuffer);
    const totalUncompSize = view.getUint32(16, true);
    const floatSize = header.slice(12, 16);
    const newHeader = new TextEncoder().encode(`xof 0303bin ${floatSize}`);

    const chunks = [newHeader];
    let offset = 20;

    while (offset + 6 <= bytes.length) {
        const chunkUncomp = view.getUint16(offset, true);
        const chunkComp = view.getUint16(offset + 2, true);
        if (bytes[offset + 4] === 0x43 && bytes[offset + 5] === 0x4b && chunkComp >= 2) {
            const deflateEnd = Math.min(bytes.length, offset + 4 + chunkComp);
            const decompressed = await inflateRawBytes(bytes.subarray(offset + 6, deflateEnd));
            chunks.push(decompressed.subarray(0, chunkUncomp));
            offset += 4 + chunkComp;
        } else {
            break;
        }
    }

    const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
    if (totalLen <= 16) return bytes;

    const merged = new Uint8Array(Math.max(totalLen, totalUncompSize));
    let cursor = 0;
    for (const c of chunks) {
        merged.set(c, cursor);
        cursor += c.length;
    }
    return merged.subarray(0, cursor);
}

async function handleParseDirectX({ arrayBuffer, fileName, origin }) {
    const ajs = await getAssimp(origin);
    const cleanBytes = await normalizeDirectXBuffer(arrayBuffer);

    const fileList = new ajs.FileList();
    fileList.AddFile(fileName, cleanBytes);

    const result = ajs.ConvertFileList(fileList, 'gltf2');
    if (!result.IsSuccess() || result.FileCount() === 0) {
        throw new Error(`Không thể giải mã model DirectX: ${fileName}`);
    }

    let gltfFile = null;
    let binFile = null;
    for (let i = 0; i < result.FileCount(); i++) {
        const f = result.GetFile(i);
        if (f.GetPath().endsWith('.gltf')) gltfFile = f;
        if (f.GetPath().endsWith('.bin')) binFile = f;
    }

    const gltfText = new TextDecoder().decode(gltfFile.GetContent());
    const gltfJson = JSON.parse(gltfText);

    const materialTextureMap = {};
    const images = gltfJson.images || [];
    const textures = gltfJson.textures || [];
    const materials = gltfJson.materials || [];

    materials.forEach((mat, idx) => {
        const matName = mat.name || `Material_${idx}`;
        mat.name = matName;
        const baseTexInfo = mat.pbrMetallicRoughness?.baseColorTexture;
        if (baseTexInfo !== undefined) {
            const texObj = textures[baseTexInfo.index];
            const imgObj = texObj ? images[texObj.source] : null;
            if (imgObj?.uri) {
                materialTextureMap[matName] = imgObj.uri.split(/[/\\]/).pop().toLowerCase();
            }
        }
        if (mat.pbrMetallicRoughness) delete mat.pbrMetallicRoughness.baseColorTexture;
        delete mat.normalTexture;
        delete mat.emissiveTexture;
    });

    delete gltfJson.images;
    delete gltfJson.textures;

    let binBuffer = null;
    if (binFile) {
        const content = binFile.GetContent();
        binBuffer = content.buffer.slice(content.byteOffset, content.byteOffset + content.byteLength);
    }

    return {
        payload: {
            gltfJsonString: JSON.stringify(gltfJson),
            binBuffer,
            fileName,
            materialTextureMap,
        },
        transfer: binBuffer ? [binBuffer] : [],
    };
}

// --- Carve ảnh từ Container VTC ---
const TGA_FOOTER = [84, 82, 85, 69, 86, 73, 83, 73, 79, 78, 45, 88, 70, 73, 76, 69, 46];

function matchBytesAt(buf, offset, pattern) {
    if (offset + pattern.length > buf.length) return false;
    for (let i = 0; i < pattern.length; i++) {
        if (buf[offset + i] !== pattern[i]) return false;
    }
    return true;
}

function parseTgaHeader(bytes, view, o) {
    if (o + 18 > bytes.length) return null;
    const type = bytes[o + 2];
    if ((type !== 2 && type !== 3 && type !== 10 && type !== 11) || bytes[o + 1] !== 0) return null;
    const bpp = bytes[o + 16];
    if (bpp !== 8 && bpp !== 24 && bpp !== 32) return null;
    const w = view.getUint16(o + 12, true);
    const h = view.getUint16(o + 14, true);
    if (w < 1 || h < 1 || w > 8192 || h > 8192) return null;

    let p = o + 18 + bytes[o];
    if (type === 2 || type === 3) {
        p += w * h * (bpp >> 3);
    } else {
        const total = w * h;
        const px = bpp >> 3;
        let got = 0;
        while (got < total) {
            if (p + 1 > bytes.length) return null;
            const hd = bytes[p++];
            const n = (hd & 0x7f) + 1;
            p += hd & 0x80 ? px : n * px;
            if (p > bytes.length) return null;
            got += n;
        }
    }
    return { start: o, end: p, w, h, bpp };
}

function parseJpeg(bytes, view, o) {
    if (bytes[o] !== 0xff || bytes[o + 1] !== 0xd8) return null;
    let p = o + 2;
    let w = 0;
    let h = 0;
    while (p + 3 < bytes.length) {
        if (bytes[p] !== 0xff) { p++; continue; }
        const m = bytes[p + 1];
        if (m === 0xff) { p++; continue; }
        if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7)) { p += 2; continue; }
        if (m === 0xd9) return { start: o, end: p + 2, w, h, ext: 'jpg' };
        if (m === 0xda) {
            p += 2;
            while (p + 1 < bytes.length) {
                if (bytes[p] === 0xff) {
                    const q = bytes[p + 1];
                    if (q === 0x00 || (q >= 0xd0 && q <= 0xd7)) { p += 2; continue; }
                    if (q === 0xd9) return { start: o, end: p + 2, w, h, ext: 'jpg' };
                    break;
                }
                p++;
            }
            continue;
        }
        const len = view.getUint16(p + 2, true);
        if (len < 2) return null;
        if (m >= 0xc0 && m <= 0xc3 && !w) {
            h = view.getUint16(p + 5, false);
            w = view.getUint16(p + 7, false);
        }
        p += 2 + len;
    }
    return null;
}

function handleParseContainer({ arrayBuffer, fileName }) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);
    const n = bytes.length;
    const parts = [];
    const decoder = new TextDecoder('latin1');

    if (n >= 20 && view.getUint32(0, true) === 1000 && view.getUint32(4, true) === 1000) {
        const count = view.getUint32(12, true);
        let p = 20;
        for (let i = 0; i < count; i++) {
            if (p + 22 > n) break;
            const type = view.getUint32(p, true);
            const size = view.getUint32(p + 4, true);
            const rawName = decoder.decode(bytes.subarray(p + 12, p + 20)).replace(/\0+$/, '');
            const dataOff = p + 22;
            if (dataOff + size > n) break;

            const payload = bytes.subarray(dataOff, dataOff + size);
            const isDirectX =
                payload.length >= 4 &&
                payload[0] === 0x78 &&
                payload[1] === 0x6f &&
                payload[2] === 0x66 &&
                payload[3] === 0x20;

            parts.push({ index: i, type, size, name: rawName || `part_${i}`, dataOff, isDirectX });
            p = dataOff + size;
        }
    }

    const carved = [];
    let pos = 0;
    while (pos < n - 4) {
        let cand = -1;
        for (let i = pos; i < n - 4; i++) {
            if (bytes[i] === 0xff && bytes[i + 1] === 0xd8 && bytes[i + 2] === 0xff) {
                cand = i;
                break;
            }
        }
        if (cand < 0) break;
        const r = parseJpeg(bytes, view, cand);
        if (r && r.end > cand) {
            carved.push(r);
            pos = r.end;
        } else {
            pos = cand + 1;
        }
    }

    const footers = [];
    for (let i = 0; i <= n - TGA_FOOTER.length; i++) {
        if (matchBytesAt(bytes, i, TGA_FOOTER)) {
            footers.push(i);
            i += TGA_FOOTER.length - 1;
        }
    }

    if (footers.length > 0) {
        const byEnd = new Map();
        for (let o = 0; o < n - 18; o++) {
            const t = bytes[o + 2];
            if ((t !== 2 && t !== 3 && t !== 10 && t !== 11) || bytes[o + 1] !== 0) continue;
            const bpp = bytes[o + 16];
            if (bpp !== 8 && bpp !== 24 && bpp !== 32) continue;
            const hdr = parseTgaHeader(bytes, view, o);
            if (hdr && (!byEnd.has(hdr.end) || o > byEnd.get(hdr.end).start)) {
                byEnd.set(hdr.end, hdr);
            }
        }
        for (const fp of footers) {
            const hdr = byEnd.get(fp - 8);
            if (hdr) {
                carved.push({ start: hdr.start, end: fp + 18, w: hdr.w, h: hdr.h, bpp: hdr.bpp, ext: 'tga' });
            }
        }
    }

    carved.sort((a, b) => a.start - b.start);
    const transfer = [];
    const extractedImages = [];
    let lastEnd = 0;

    for (let idx = 0; idx < carved.length; idx++) {
        const im = carved[idx];
        if (im.start < lastEnd) continue;
        lastEnd = im.end;

        const part = parts.find((pt) => im.start >= pt.dataOff && im.start < pt.dataOff + pt.size);
        const partId = part ? part.name : `${fileName.replace(/\.[^.]+$/, '')}_${idx}`;
        const imgBuf = arrayBuffer.slice(im.start, im.end);
        transfer.push(imgBuf);
        extractedImages.push({
            w: im.w,
            h: im.h,
            ext: im.ext,
            partId,
            imgBuf,
        });
    }

    const dxPart = parts.find((p) => p.isDirectX);
    let dxBuffer = null;
    if (dxPart) {
        dxBuffer = arrayBuffer.slice(dxPart.dataOff, dxPart.dataOff + dxPart.size);
        transfer.push(dxBuffer);
    }

    return {
        payload: {
            fileName,
            extractedImages,
            dxPartName: dxPart ? `${fileName}_${dxPart.name}.x` : null,
            dxBuffer,
        },
        transfer,
    };
}

self.onmessage = async (e) => {
    const { id, type, data } = e.data;
    try {
        if (type === 'PARSE_DIRECTX') {
            const res = await handleParseDirectX(data);
            self.postMessage({ id, ok: true, payload: res.payload }, res.transfer);
        } else if (type === 'PARSE_CONTAINER') {
            const res = handleParseContainer(data);
            self.postMessage({ id, ok: true, payload: res.payload }, res.transfer);
        }
    } catch (err) {
        self.postMessage({ id, ok: false, error: err.message });
    }
};