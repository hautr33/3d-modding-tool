export const COLOR_OF = {
    a: '#d9dee5', b: '#4f9cf9', c: '#4dd0e1', d: '#9aa7b4', e: '#ffd54f',
    g: '#81c784', i: '#9d8bff', k: '#7d8590', l: '#b5e35b', m: '#c792ea',
    n: '#6b8cff', o: '#ff9f43', p: '#ff8fb1', q: '#d8cfc0', r: '#ff6b6b',
    s: '#ced6de', t: '#26c6a6', v: '#b388ff', w: '#f2f4f7', y: '#ffd54f',
};

export const stripCodes = (s) => String(s || '').replace(/\\[a-zA-Z]/g, '');
export const plainName = (s) => stripCodes(s).trim();

export function parseColoredSegments(s) {
    const src = String(s || '');
    const segments = [];
    let last = 0;
    for (const m of src.matchAll(/\\([a-zA-Z])([^\\]*?)\\\1/gi)) {
        if (m.index > last) {
            segments.push({ text: stripCodes(src.slice(last, m.index)), color: null });
        }
        segments.push({
            text: stripCodes(m[2]),
            color: COLOR_OF[m[1].toLowerCase()] || '#e6edf3',
        });
        last = m.index + m[0].length;
    }
    if (last < src.length) {
        segments.push({ text: stripCodes(src.slice(last)), color: null });
    }
    return segments;
}

const ID_PREFIX_KIND = {
    '00': 'Hiệu ứng gốc (Effect)',
    '01': 'Nhân vật (Character)',
    '02': 'Quái / Vật thể',
    '03': 'Vật thể / Quái',
    '04': 'Cảnh vật / Pet',
    '05': 'Cảnh vật',
    '06': 'Hiệu ứng (Effect)',
    '07': 'Vật phẩm / Vũ khí (Item)',
    '08': 'Giáp / Hiệu ứng phụ (Gear)',
    '10': 'UI / Khác',
    '92': 'Đặc biệt',
    '93': 'Đặc biệt',
};

export function classifyResourceId(id) {
    const clean = String(id || '').replace(/\.[^.]+$/, '');
    if (/^\d{8}$/.test(clean)) return ID_PREFIX_KIND[clean.slice(0, 2)] || 'Tài nguyên 8 số';
    if (/^\d{4}$/.test(clean)) return 'Bản đồ (Map 4 số)';
    if (/^\d{6}$/.test(clean)) return 'Mảnh bản đồ / Bầu trời (6 số)';
    return 'Tên định danh game';
}

export function resolveFloor10Owner(id) {
    const clean = String(id || '').replace(/\.[^.]+$/, '');
    if (!/^\d{8}$/.test(clean)) return null;
    const last2 = Number(clean.slice(6));
    return clean.slice(0, 6) + String(Math.floor(last2 / 10) * 10).padStart(2, '0');
}

const GEAR_CANON = {
    'A-Gear': 'Guarder',
    'M-Gear': 'Defender',
    'B-Gear': 'Veil',
    'I-Gear': 'Binder',
};

const GEAR_RULES = [
    ['binder', 'I-Gear'],
    ['defender', 'M-Gear'],
    ['veil', 'B-Gear'],
    ['bail', 'B-Gear'],
    ['guarder', 'A-Gear'],
    ['guard', 'A-Gear'],
];

export function classifyGear(name) {
    const s = plainName(name).toLowerCase();
    let hit = null;
    for (const [kw, g] of GEAR_RULES) {
        const p = s.indexOf(kw);
        if (p >= 0 && (!hit || p < hit.p)) hit = { p, g };
    }
    if (hit) {
        return { gear: hit.g, sub: GEAR_CANON[hit.g], label: `${hit.g} - ${GEAR_CANON[hit.g]}` };
    }
    const cm = s.match(/\b(AG|MG|BG|IG|ARMOU?R\s*[ABMI]|[ABMI][\s-]?GEAR)\b/i);
    if (cm) {
        const t = cm[0].toUpperCase().replace(/\s+/g, ' ');
        const letter = /^ARMOU?R /.test(t) ? t.slice(-1) : t[0];
        const g = /^(AG|MG|BG|IG)$/.test(t)
            ? { AG: 'A-Gear', MG: 'M-Gear', BG: 'B-Gear', IG: 'I-Gear' }[t]
            : { A: 'A-Gear', M: 'M-Gear', B: 'B-Gear', I: 'I-Gear' }[letter];
        return { gear: g, sub: GEAR_CANON[g], label: `${g} - ${GEAR_CANON[g]}` };
    }
    return { gear: 'Khác', sub: '', label: 'Khác' };
}

// Gộp biến thể Ver.1 / V1 / S-I và chia sẻ ảnh dùng chung (từ images.template.html)
const VARIANT_RE = /^(.*?)\s*(ver\.?\s*(?:\d+|Final)|s[\s-]?(?:VI|IV|Final|I{1,5}|V|\d+)|\bv\d+)\s*$/i;
const S_RANK = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, final: 7 };

export function variantOf(name) {
    const s = String(name || '').replace(/\\[a-zA-Z]/g, ' ').trim().replace(/\s+/g, ' ');
    const m = s.match(VARIANT_RE);
    if (!m) return null;
    const base = m[1].trim().toLowerCase();
    const suf = m[2].replace(/\s+/g, '').toLowerCase();
    const ver = suf.match(/^(?:ver\.?|v)(\d+)$/);
    const verFinal = /^ver\.?final$/.test(suf);
    return {
        base,
        key: s.toLowerCase(),
        isFirst: ver ? +ver[1] === 1 : suf === 's-i',
        rank: ver ? +ver[1] : verFinal ? 99 : S_RANK[suf.replace(/^s-?/, '')] || 99,
    };
}

export function armorImageKey(n) {
    return plainName(n)
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .replace(/\s*(?:ver\.?\s*(?:\d+|final)|v[\s-]?(?:x|final|\d+)|s[\s-]?(?:vi|iv|final|i{1,5}|v|\d+|\?))\s*$/i, '')
        .replace(/\s*-\s*[a-z]\s*$/i, '')
        .trim();
}

export function buildArmorRows(namesMap, idToShaMap) {
    const all = Object.keys(namesMap)
        .filter((k) => /^08/.test(k) && namesMap[k][0] && !/\?\?/.test(namesMap[k][0]))
        .map((k) => {
            const gr = classifyGear(namesMap[k][0]);
            return {
                i: k,
                n: namesMap[k][0],
                desc: namesMap[k][1] || '',
                g: gr.gear,
                f: gr.label,
                sha: idToShaMap.get(k) || null,
            };
        });

    // Chia sẻ ảnh giữa các biến thể cùng gốc (-E, -D, -R, S-?, Ver.1...)
    const byName = new Map();
    for (const r of all) {
        const key = armorImageKey(r.n);
        if (!byName.has(key)) byName.set(key, []);
        byName.get(key).push(r);
    }
    for (const arr of byName.values()) {
        const rep = arr.find((r) => r.sha);
        if (!rep) continue;
        for (const r of arr) {
            if (r !== rep) r.sha = rep.sha;
        }
    }

    // Gộp biến thể: chỉ giữ Ver.1 / V1 / S-I
    const groups = new Map();
    for (const r of all) {
        const v = variantOf(r.n);
        if (!v) continue;
        if (!groups.has(v.base)) groups.set(v.base, []);
        groups.get(v.base).push({ r, v });
    }

    const keep = new Set();
    for (const arr of groups.values()) {
        let chosen = arr.filter((x) => x.v.isFirst);
        if (!chosen.length) {
            const min = Math.min(...arr.map((x) => x.v.rank));
            chosen = [arr.find((x) => x.v.rank === min)];
        }
        const seen = new Set();
        for (const x of chosen) {
            if (seen.has(x.v.key)) continue;
            seen.add(x.v.key);
            keep.add(x.r.i);
        }
    }

    let hiddenCount = 0;
    const rows = all.filter((r) => {
        const v = variantOf(r.n);
        if (!v || keep.has(r.i)) return true;
        hiddenCount++;
        return false;
    });

    return { rows, hiddenCount };
}