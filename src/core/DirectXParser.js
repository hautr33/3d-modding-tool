import * as assimpNamespace from 'assimpjs';
import assimpWasmUrl from 'assimpjs/dist/assimpjs.wasm?url';

const initAssimp = assimpNamespace.default || assimpNamespace;
let ajsInstance = null;

async function getAssimp() {
    if (!ajsInstance) {
        ajsInstance = await initAssimp({
            locateFile: (file) => (file.endsWith('.wasm') ? assimpWasmUrl : file),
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

/**
 * Giải nén định dạng DirectX "xof 0303bzip0032" sử dụng MSZIP chunks ('CK')
 * thành chuẩn nhị phân "xof 0303bin 0032" để AssimpJS đọc trực tiếp.
 */
export async function normalizeDirectXBuffer(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    if (bytes.length < 24) return bytes;

    const header = new TextDecoder('latin1').decode(bytes.subarray(0, 16));
    if (!header.startsWith('xof ') || header.slice(8, 12) !== 'bzip') {
        return bytes;
    }

    const view = new DataView(arrayBuffer);
    const totalUncompSize = view.getUint32(16, true);
    const floatSize = header.slice(12, 16); // '0032' hoặc '0064'
    const newHeader = new TextEncoder().encode(`xof 0303bin ${floatSize}`);

    const chunks = [newHeader];
    let offset = 20;

    while (offset + 6 <= bytes.length) {
        const chunkUncomp = view.getUint16(offset, true);
        const chunkComp = view.getUint16(offset + 2, true);
        const sig0 = bytes[offset + 4];
        const sig1 = bytes[offset + 5];

        if (sig0 === 0x43 && sig1 === 0x4b && chunkComp >= 2) {
            // 'CK' = MSZIP raw deflate stream
            const deflateEnd = Math.min(bytes.length, offset + 4 + chunkComp);
            const rawDeflate = bytes.subarray(offset + 6, deflateEnd);
            const decompressed = await inflateRawBytes(rawDeflate);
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

export async function parseDirectXBuffer(arrayBuffer, fileName = 'model.x') {
    const ajs = await getAssimp();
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

    // Trích xuất tên texture gốc gắn với từng Material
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
                const cleanFileName = imgObj.uri.split(/[/\\]/).pop().toLowerCase();
                materialTextureMap[matName] = cleanFileName;
            }
        }

        if (mat.pbrMetallicRoughness) {
            delete mat.pbrMetallicRoughness.baseColorTexture;
        }
        delete mat.normalTexture;
        delete mat.emissiveTexture;
    });

    delete gltfJson.images;
    delete gltfJson.textures;

    if (binFile && gltfJson.buffers?.[0]) {
        const binBlob = new Blob([binFile.GetContent()], {
            type: 'application/octet-stream',
        });
        gltfJson.buffers[0].uri = URL.createObjectURL(binBlob);
    }

    const finalBlob = new Blob([JSON.stringify(gltfJson)], {
        type: 'model/gltf+json',
    });

    return {
        modelUrl: URL.createObjectURL(finalBlob),
        modelName: fileName,
        materialTextureMap,
    };
}