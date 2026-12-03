/**
 * Bộ phân tích container Phi Đội Legend (header 1000 | 1000 | payloadSize | partCount)
 * và cắt ảnh nhúng (TGA footer TRUEVISION-XFILE., JPEG, PNG, BMP) từ phidoi-analysis/extract.js
 */
const TGA_FOOTER = [84, 82, 85, 69, 86, 73, 83, 73, 79, 78, 45, 88, 70, 73, 76, 69, 46]; // "TRUEVISION-XFILE."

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
    if (type !== 2 && type !== 3 && type !== 10 && type !== 11) return null;
    if (bytes[o + 1] !== 0) return null;
    const bpp = bytes[o + 16];
    if (bpp !== 8 && bpp !== 24 && bpp !== 32) return null;
    const w = view.getUint16(o + 12, true);
    const h = view.getUint16(o + 14, true);
    if (w < 1 || h < 1 || w > 8192 || h > 8192) return null;

    const idLen = bytes[o];
    let p = o + 18 + idLen;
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
    return { start: o, end: p, w, h, bpp, type };
}

function parseJpeg(bytes, view, o) {
    if (bytes[o] !== 0xff || bytes[o + 1] !== 0xd8) return null;
    let p = o + 2;
    let w = 0;
    let h = 0;
    while (p + 3 < bytes.length) {
        if (bytes[p] !== 0xff) {
            p++;
            continue;
        }
        const m = bytes[p + 1];
        if (m === 0xff) {
            p++;
            continue;
        }
        if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7)) {
            p += 2;
            continue;
        }
        if (m === 0xd9) return { start: o, end: p + 2, w, h, ext: 'jpg' };
        if (m === 0xda) {
            p += 2;
            while (p + 1 < bytes.length) {
                if (bytes[p] === 0xff) {
                    const q = bytes[p + 1];
                    if (q === 0x00 || (q >= 0xd0 && q <= 0xd7)) {
                        p += 2;
                        continue;
                    }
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

export function carveImagesFromBuffer(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);
    const n = bytes.length;
    const out = [];

    // 1. Dò JPEG / PNG
    let pos = 0;
    while (pos < n - 4) {
        let cand = -1;
        let kind = null;
        for (let i = pos; i < n - 4; i++) {
            if (bytes[i] === 0xff && bytes[i + 1] === 0xd8 && bytes[i + 2] === 0xff) {
                cand = i;
                kind = 'jpg';
                break;
            }
            if (bytes[i] === 0x89 && bytes[i + 1] === 0x50 && bytes[i + 2] === 0x4e && bytes[i + 3] === 0x47) {
                cand = i;
                kind = 'png';
                break;
            }
        }
        if (cand < 0) break;
        if (kind === 'jpg') {
            const r = parseJpeg(bytes, view, cand);
            if (r && r.end > cand) {
                out.push(r);
                pos = r.end;
                continue;
            }
        }
        pos = cand + 1;
    }

    // 2. Dò TGA từ footer TRUEVISION-XFILE.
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
                out.push({
                    start: hdr.start,
                    end: fp + 18,
                    w: hdr.w,
                    h: hdr.h,
                    bpp: hdr.bpp,
                    ext: 'tga',
                });
            }
        }
    }

    out.sort((a, b) => a.start - b.start);
    const clean = [];
    for (const im of out) {
        if (clean.length && im.start < clean[clean.length - 1].end) continue;
        clean.push(im);
    }
    return clean;
}

export function parseVtcContainer(arrayBuffer, fileName) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);
    const parts = [];
    let isContainer = false;

    if (bytes.length >= 20 && view.getUint32(0, true) === 1000 && view.getUint32(4, true) === 1000) {
        isContainer = true;
        const count = view.getUint32(12, true);
        let p = 20;
        const decoder = new TextDecoder('latin1');

        for (let i = 0; i < count; i++) {
            if (p + 22 > bytes.length) break;
            const type = view.getUint32(p, true);
            const size = view.getUint32(p + 4, true);
            const flag = view.getUint32(p + 8, true);
            const rawName = decoder.decode(bytes.subarray(p + 12, p + 20)).replace(/\0+$/, '');
            const dataOff = p + 22;
            if (dataOff + size > bytes.length) break;

            const payload = bytes.subarray(dataOff, dataOff + size);
            const isDirectX =
                payload.length >= 4 &&
                payload[0] === 0x78 &&
                payload[1] === 0x6f &&
                payload[2] === 0x66 &&
                payload[3] === 0x20;

            parts.push({
                index: i,
                type,
                size,
                flag,
                name: rawName || `part_${i}`,
                dataOff,
                isDirectX,
                payload,
            });
            p = dataOff + size;
        }
    }

    const carved = carveImagesFromBuffer(arrayBuffer);
    const extractedImages = carved.map((im, idx) => {
        const part = parts.find((pt) => im.start >= pt.dataOff && im.start < pt.dataOff + pt.size);
        const partId = part ? part.name : `${fileName.replace(/\.[^.]+$/, '')}_${idx}`;
        const slice = bytes.subarray(im.start, im.end);
        const blob = new Blob([slice], {
            type: im.ext === 'jpg' ? 'image/jpeg' : im.ext === 'png' ? 'image/png' : 'application/octet-stream',
        });
        const file = new File([blob], `${partId}.${im.ext}`, { type: blob.type });
        return {
            ...im,
            partId,
            partIndex: part?.index ?? null,
            partType: part?.type ?? null,
            file,
            previewUrl: im.ext !== 'tga' ? URL.createObjectURL(blob) : null,
        };
    });

    return {
        fileName,
        isContainer,
        parts,
        extractedImages,
    };
}