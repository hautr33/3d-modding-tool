import { useState, useMemo, useRef, useEffect } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useAppStore } from '../store/useAppStore';
import {
    parseColoredSegments,
    plainName,
    buildArmorRows,
} from '../core/phidoiRules';
import BundleImage from './BundleImage';

function ColoredText({ text }) {
    return (
        <>
            {parseColoredSegments(text).map((seg, i) =>
                seg.color ? (
                    <span key={i} style={{ color: seg.color, fontWeight: 700 }}>
                        {seg.text}
                    </span>
                ) : (
                    <span key={i}>{seg.text}</span>
                )
            )}
        </>
    );
}

export default function FullGalleryView() {
    const bundleLoaded = useAppStore((s) => s.bundleLoaded);
    const phidoiDb = useAppStore((s) => s.phidoiDb);
    const sendShaTextureTo3D = useAppStore((s) => s.sendShaTextureTo3D);

    const [subTab, setSubTab] = useState('lib'); // 'lib' | 'dup' | 'near' | 'atlas' | 'ids' | 'names' | 'map' | 'pet' | 'effect' | 'armor'
    const [query, setQuery] = useState('');
    const [dirFilter, setDirFilter] = useState('ALL');
    const [extFilter, setExtFilter] = useState('ALL');
    const [sortBy, setSortBy] = useState('default');
    const [gearSubFilter, setGearSubFilter] = useState('ALL');
    const [modalItem, setModalItem] = useState(null); // { type: 'image' | 'container', data }

    const gridScrollRef = useRef(null);
    const [colCount, setColCount] = useState(6);

    const links = phidoiDb.imagesLinks;
    const items = links?.items || [];
    const containers = links?.containers || [];
    const nearGroups = links?.near || [];
    const idGroups = links?.ids || [];
    const namesMap = phidoiDb.namesMap || {};
    const userMerged = phidoiDb.userMerged || {};

    const byShaMap = useMemo(() => {
        const m = new Map();
        items.forEach((it, idx) => m.set(it.s, { it, idx }));
        return m;
    }, [items]);

    const idToShaMap = useMemo(() => {
        const m = new Map();
        for (const it of items) {
            for (const p of it.p || []) {
                if (p && !m.has(p)) m.set(p, it.s);
            }
        }
        return m;
    }, [items]);

    const { rows: armorList, hiddenCount: armorHiddenCount } = useMemo(
        () => buildArmorRows(namesMap, idToShaMap),
        [namesMap, idToShaMap]
    );

    const nameOf = (id) => (id && namesMap[id] ? namesMap[id][0] : '');
    const descOf = (id) => (id && namesMap[id] ? namesMap[id][1] : '');
    const effOf = (id) => userMerged.effects?.[id] || '';
    const mapOf = (id) => {
        const s = String(id || '');
        return s.length >= 4 ? userMerged.maps?.[s.slice(0, 4)] || '' : '';
    };

    // Lọc danh sách Thư viện ảnh
    const filteredImages = useMemo(() => {
        if (subTab !== 'lib') return [];
        const q = query.trim().toLowerCase();
        const res = items.filter((it) => {
            if (dirFilter !== 'ALL' && !it.c.some((c) => c.startsWith(dirFilter + '/'))) return false;
            if (extFilter !== 'ALL' && it.e !== extFilter) return false;
            if (q) {
                const ids = (it.p || []).join(' ');
                const nms = (it.p || [])
                    .map((p) => `${nameOf(p)} ${effOf(p)} ${mapOf(p)} ${descOf(p)}`)
                    .join(' ');
                const hay = `${it.s} ${it.w}x${it.h} ${it.c.join(' ')} ${ids} ${nms}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        if (sortBy === 'copies') res.sort((a, b) => b.n - a.n || b.w * b.h - a.w * a.h);
        else if (sortBy === 'size') res.sort((a, b) => b.b - a.b);
        else if (sortBy === 'px') res.sort((a, b) => b.w * b.h - a.w * a.h);
        return res;
    }, [subTab, items, dirFilter, extFilter, query, sortBy, namesMap, userMerged]);

    // Theo dõi chiều rộng vùng lưới để tự chia số cột Virtualizer
    useEffect(() => {
        const el = gridScrollRef.current;
        if (!el || subTab !== 'lib') return;
        const ro = new ResizeObserver((entries) => {
            const width = entries[0]?.contentRect?.width || 960;
            setColCount(Math.max(2, Math.floor(width / 162)));
        });
        ro.observe(el);
        return () => ro.disconnect();
    }, [subTab, bundleLoaded, links]);

    const rowCount = Math.ceil(filteredImages.length / colCount);
    const rowVirtualizer = useVirtualizer({
        count: rowCount,
        getScrollElement: () => gridScrollRef.current,
        estimateSize: () => 176,
        overscan: 4,
    });

    // Danh sách Map / Pet / Effect / Armor
    const categoryRows = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (subTab === 'map') {
            return Object.entries(userMerged.maps || {})
                .map(([id, n]) => {
                    const hit = idGroups.find((g) => g.i.startsWith(id));
                    return { id, name: n, group: 'Bản đồ', sha: hit?.s?.[0] || null };
                })
                .filter((r) => !q || r.id.includes(q) || r.name.toLowerCase().includes(q));
        }
        if (subTab === 'pet') {
            return Object.entries(userMerged.petOf || {})
                .map(([id, n]) => {
                    const hit = items.find((it) => it.c.some((c) => c.includes(id)));
                    return { id, name: n, group: 'Pet / Object', sha: hit?.s || null };
                })
                .filter((r) => !q || r.id.includes(q) || r.name.toLowerCase().includes(q));
        }
        if (subTab === 'effect') {
            return Object.entries(userMerged.effects || {})
                .map(([id, n]) => ({
                    id,
                    name: n,
                    group: id.startsWith('079') ? 'Effect Quái (079)' : 'Vũ khí / Effect (07)',
                    sha: idToShaMap.get(id) || null,
                }))
                .filter((r) => !q || r.id.includes(q) || r.name.toLowerCase().includes(q));
        }
        if (subTab === 'armor') {
            return armorList.filter((r) => {
                if (gearSubFilter !== 'ALL' && r.g !== gearSubFilter && r.f !== gearSubFilter) return false;
                if (q && !r.i.includes(q) && !plainName(r.n).toLowerCase().includes(q)) return false;
                return true;
            });
        }
        return [];
    }, [subTab, query, userMerged, idGroups, items, idToShaMap, armorList, gearSubFilter]);

    if (!bundleLoaded || !links) {
        return (
            <div style={{ padding: '40px', textAlign: 'center', color: '#9ca3af' }}>
                <h3>Chưa nạp dữ liệu Thư viện Ảnh</h3>
                <p style={{ marginTop: '8px' }}>
                    Hãy bấm <b>"Chọn thư mục PhiDoi-Bundle"</b> ở góc trên bên phải (đảm bảo có đủ{' '}
                    <code>data/images-links.json</code> và thư mục <code>images/</code>).
                </p>
            </div>
        );
    }

    const tabButtons = [
        ['lib', `Thư viện (${items.length.toLocaleString('vi-VN')})`],
        ['dup', `Trùng khít (${links.stats.exactGroups.toLocaleString('vi-VN')})`],
        ['near', `Gần giống dHash (${nearGroups.length.toLocaleString('vi-VN')})`],
        ['atlas', `Theo Container (${containers.length.toLocaleString('vi-VN')})`],
        ['ids', `Theo ID nguồn (${idGroups.length.toLocaleString('vi-VN')})`],
        ['names', `Tên vật phẩm VI (${Object.keys(namesMap).length.toLocaleString('vi-VN')})`],
        ['map', 'Map (123)'],
        ['pet', 'Pet (88)'],
        ['effect', 'Effect (178)'],
        ['armor', `Armor (${armorList.length})`],
    ];

    return (
        <div
            style={{
                height: 'calc(100vh - 48px)',
                overflowY: 'auto',
                padding: '16px 24px',
                background: '#0e1116',
            }}
        >
            {/* Thanh Tabs */}
            <div
                style={{
                    display: 'flex',
                    gap: '6px',
                    flexWrap: 'wrap',
                    borderBottom: '1px solid #2a3340',
                    paddingBottom: '10px',
                    marginBottom: '14px',
                }}
            >
                {tabButtons.map(([key, label]) => (
                    <button
                        key={key}
                        onClick={() => setSubTab(key)}
                        style={{
                            padding: '6px 12px',
                            borderRadius: '6px',
                            border: '1px solid #2a3340',
                            background: subTab === key ? '#2563eb' : '#161b22',
                            color: subTab === key ? '#fff' : '#cbd5e1',
                            cursor: 'pointer',
                            fontSize: '12px',
                            fontWeight: 600,
                        }}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {/* Bộ lọc tìm kiếm chung */}
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '14px' }}>
                <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tìm theo ID 8 số, tên tiếng Việt, tên container, kích thước (vd 256x256)..."
                    style={{
                        flex: 1,
                        minWidth: '280px',
                        padding: '8px 12px',
                        borderRadius: '8px',
                        border: '1px solid #2a3340',
                        background: '#161b22',
                        color: '#f1f5f9',
                    }}
                />

                {subTab === 'lib' && (
                    <>
                        <select
                            value={dirFilter}
                            onChange={(e) => setDirFilter(e.target.value)}
                            style={{
                                padding: '8px',
                                borderRadius: '8px',
                                background: '#161b22',
                                color: '#f1f5f9',
                                border: '1px solid #2a3340',
                            }}
                        >
                            <option value="ALL">Tất cả gói thư mục</option>
                            <option value="Res-tex">Res-tex</option>
                            <option value="Res-obj">Res-obj</option>
                            <option value="Res-eff">Res-eff</option>
                            <option value="Res-map">Res-map</option>
                            <option value="Res-snd">Res-snd</option>
                        </select>
                        <select
                            value={extFilter}
                            onChange={(e) => setExtFilter(e.target.value)}
                            style={{
                                padding: '8px',
                                borderRadius: '8px',
                                background: '#161b22',
                                color: '#f1f5f9',
                                border: '1px solid #2a3340',
                            }}
                        >
                            <option value="ALL">Tất cả định dạng</option>
                            <option value="tga">TGA</option>
                            <option value="jpg">JPEG</option>
                            <option value="bmp">BMP</option>
                        </select>
                        <select
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value)}
                            style={{
                                padding: '8px',
                                borderRadius: '8px',
                                background: '#161b22',
                                color: '#f1f5f9',
                                border: '1px solid #2a3340',
                            }}
                        >
                            <option value="default">Mặc định</option>
                            <option value="copies">Nhiều bản sao nhất</option>
                            <option value="size">Dung lượng lớn nhất</option>
                            <option value="px">Độ phân giải cao nhất</option>
                        </select>
                    </>
                )}

                {subTab === 'armor' && (
                    <select
                        value={gearSubFilter}
                        onChange={(e) => setGearSubFilter(e.target.value)}
                        style={{
                            padding: '8px',
                            borderRadius: '8px',
                            background: '#161b22',
                            color: '#f1f5f9',
                            border: '1px solid #2a3340',
                        }}
                    >
                        <option value="ALL">Tất cả dòng Giáp (Đã gộp {armorHiddenCount} biến thể)</option>
                        <option value="A-Gear">A-Gear - Guarder</option>
                        <option value="B-Gear">B-Gear - Veil</option>
                        <option value="I-Gear">I-Gear - Binder</option>
                        <option value="M-Gear">M-Gear - Defender</option>
                        <option value="Khác">Khác</option>
                    </select>
                )}
            </div>

            {/* TAB 1: THƯ VIỆN LƯỚI ẢNH (VIRTUALIZED) */}
            {subTab === 'lib' && (
                <div>
                    <div style={{ marginBottom: '8px', color: '#94a3b8', fontSize: '12.5px' }}>
                        Hiển thị toàn bộ <b>{filteredImages.length.toLocaleString('vi-VN')}</b> ảnh (Virtual Scroll)
                    </div>

                    <div
                        ref={gridScrollRef}
                        style={{
                            height: 'calc(100vh - 190px)',
                            overflowY: 'auto',
                            border: '1px solid #1e293b',
                            borderRadius: '8px',
                            padding: '8px',
                        }}
                    >
                        <div
                            style={{
                                height: `${rowVirtualizer.getTotalSize()}px`,
                                width: '100%',
                                position: 'relative',
                            }}
                        >
                            {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                                const startIdx = virtualRow.index * colCount;
                                const rowItems = filteredImages.slice(startIdx, startIdx + colCount);

                                return (
                                    <div
                                        key={virtualRow.key}
                                        style={{
                                            position: 'absolute',
                                            top: 0,
                                            left: 0,
                                            width: '100%',
                                            transform: `translateY(${virtualRow.start}px)`,
                                            display: 'grid',
                                            gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))`,
                                            gap: '10px',
                                            paddingBottom: '10px',
                                        }}
                                    >
                                        {rowItems.map((it) => {
                                            const pid = (it.p || []).find(Boolean) || '';
                                            const viName = nameOf(pid) || effOf(pid) || mapOf(pid);
                                            return (
                                                <div
                                                    key={it.s}
                                                    onClick={() => setModalItem({ type: 'image', data: it })}
                                                    style={{
                                                        background: '#161b22',
                                                        border: '1px solid #2a3340',
                                                        borderRadius: '8px',
                                                        padding: '8px',
                                                        cursor: 'pointer',
                                                        textAlign: 'center',
                                                    }}
                                                >
                                                    <BundleImage
                                                        sha1={it.s}
                                                        ext={it.e}
                                                        fallbackPath={it.f?.[0]}
                                                        style={{
                                                            width: '92px',
                                                            height: '92px',
                                                            objectFit: 'contain',
                                                            background: '#0b0e13',
                                                            borderRadius: '4px',
                                                        }}
                                                    />
                                                    <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '4px' }}>
                                                        {it.w}×{it.h} {it.n > 1 ? `· ×${it.n}` : ''}
                                                    </div>
                                                    <div style={{ fontSize: '11.5px', color: '#60a5fa', fontFamily: 'monospace' }}>
                                                        {pid || it.c[0]?.split('/').pop()}
                                                    </div>
                                                    {viName && (
                                                        <div
                                                            style={{
                                                                fontSize: '11px',
                                                                marginTop: '2px',
                                                                overflow: 'hidden',
                                                                textOverflow: 'ellipsis',
                                                                whiteSpace: 'nowrap',
                                                            }}
                                                        >
                                                            <ColoredText text={viName} />
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 2: TRÙNG KHÍT SHA-1 */}
            {subTab === 'dup' && (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                    <thead>
                        <tr style={{ borderBottom: '1px solid #2a3340', color: '#94a3b8', textAlign: 'left' }}>
                            <th style={{ padding: '8px' }}>Ảnh</th>
                            <th>Số bản</th>
                            <th>Kích thước</th>
                            <th>Nơi xuất hiện</th>
                            <th>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {items
                            .filter((x) => x.n > 1)
                            .sort((a, b) => b.n - a.n)
                            .slice(0, 250)
                            .map((it) => (
                                <tr key={it.s} style={{ borderBottom: '1px solid #1e293b' }}>
                                    <td style={{ padding: '6px' }}>
                                        <BundleImage
                                            sha1={it.s}
                                            ext={it.e}
                                            fallbackPath={it.f?.[0]}
                                            style={{ width: '42px', height: '42px', objectFit: 'contain' }}
                                        />
                                    </td>
                                    <td>×{it.n}</td>
                                    <td>
                                        {it.w}×{it.h}
                                    </td>
                                    <td style={{ color: '#94a3b8', fontSize: '12px' }}>{it.c.slice(0, 5).join(', ')}</td>
                                    <td>
                                        <button
                                            onClick={() => sendShaTextureTo3D(it.s)}
                                            style={{
                                                padding: '4px 8px',
                                                background: '#2563eb',
                                                border: 'none',
                                                borderRadius: '4px',
                                                color: '#fff',
                                                cursor: 'pointer',
                                                fontSize: '11px',
                                            }}
                                        >
                                            Áp lên 3D
                                        </button>
                                    </td>
                                </tr>
                            ))}
                    </tbody>
                </table>
            )}

            {/* TAB 3: GẦN GIỐNG dHash */}
            {subTab === 'near' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {nearGroups.slice(0, 150).map((grp, idx) => (
                        <div
                            key={idx}
                            style={{
                                background: '#161b22',
                                border: '1px solid #2a3340',
                                borderRadius: '8px',
                                padding: '10px',
                            }}
                        >
                            <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '6px' }}>
                                Nhóm #{idx + 1} — {grp.n} ảnh gần giống (dHash)
                            </div>
                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                {grp.m.map((sha) => (
                                    <BundleImage
                                        key={sha}
                                        sha1={sha}
                                        onClick={() => {
                                            const hit = byShaMap.get(sha);
                                            if (hit) setModalItem({ type: 'image', data: hit.it });
                                        }}
                                        style={{
                                            width: '56px',
                                            height: '56px',
                                            objectFit: 'contain',
                                            background: '#0b0e13',
                                            borderRadius: '4px',
                                            cursor: 'pointer',
                                            border: '1px solid #334155',
                                        }}
                                    />
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* TAB 4: THEO CONTAINER (ATLAS) */}
            {subTab === 'atlas' && (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                    <thead>
                        <tr style={{ borderBottom: '1px solid #2a3340', color: '#94a3b8', textAlign: 'left' }}>
                            <th style={{ padding: '8px' }}>Container</th>
                            <th>Số ảnh</th>
                            <th>Định dạng</th>
                            <th>Được tham chiếu bởi</th>
                            <th>Xem</th>
                        </tr>
                    </thead>
                    <tbody>
                        {containers
                            .filter((c) => !query || c.p.toLowerCase().includes(query.toLowerCase()))
                            .sort((a, b) => b.n - a.n)
                            .slice(0, 250)
                            .map((c) => (
                                <tr key={c.p} style={{ borderBottom: '1px solid #1e293b' }}>
                                    <td style={{ padding: '8px', fontFamily: 'monospace', color: '#60a5fa' }}>{c.p}</td>
                                    <td>{c.n}</td>
                                    <td>{c.e}</td>
                                    <td style={{ color: '#94a3b8', fontSize: '12px' }}>
                                        {(c.r || []).slice(0, 4).join(', ') || '—'}
                                    </td>
                                    <td>
                                        <button
                                            onClick={() => setModalItem({ type: 'container', data: c.p })}
                                            style={{
                                                padding: '4px 10px',
                                                background: '#1e293b',
                                                border: '1px solid #334155',
                                                borderRadius: '5px',
                                                color: '#e2e8f0',
                                                cursor: 'pointer',
                                                fontSize: '12px',
                                            }}
                                        >
                                            Mở Atlas
                                        </button>
                                    </td>
                                </tr>
                            ))}
                    </tbody>
                </table>
            )}

            {/* TAB 5 & 6: THEO ID NGUỒN & TÊN VẬT PHẨM VI */}
            {(subTab === 'ids' || subTab === 'names') && (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                    <thead>
                        <tr style={{ borderBottom: '1px solid #2a3340', color: '#94a3b8', textAlign: 'left' }}>
                            <th style={{ padding: '8px' }}>ID / Tên nguồn</th>
                            <th>Tên vật phẩm (VI) / Mô tả</th>
                            <th>Ảnh minh họa</th>
                            <th>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {(subTab === 'ids'
                            ? idGroups.filter(
                                (g) =>
                                    !query ||
                                    g.i.toLowerCase().includes(query.toLowerCase()) ||
                                    plainName(nameOf(g.i)).toLowerCase().includes(query.toLowerCase())
                            )
                            : Object.keys(namesMap)
                                .filter(
                                    (k) =>
                                        !query ||
                                        k.includes(query) ||
                                        plainName(namesMap[k][0]).toLowerCase().includes(query.toLowerCase())
                                )
                                .map((k) => ({ i: k, s: idToShaMap.get(k) ? [idToShaMap.get(k)] : [] }))
                        )
                            .slice(0, 200)
                            .map((g) => {
                                const sha = g.s?.[0];
                                return (
                                    <tr key={g.i} style={{ borderBottom: '1px solid #1e293b' }}>
                                        <td style={{ padding: '8px', fontFamily: 'monospace', color: '#60a5fa' }}>{g.i}</td>
                                        <td>
                                            <div>
                                                <ColoredText text={nameOf(g.i) || effOf(g.i) || mapOf(g.i) || '—'} />
                                            </div>
                                            {descOf(g.i) && (
                                                <div style={{ color: '#94a3b8', fontSize: '11.5px' }}>
                                                    <ColoredText text={descOf(g.i)} />
                                                </div>
                                            )}
                                        </td>
                                        <td>
                                            {sha ? (
                                                <BundleImage
                                                    sha1={sha}
                                                    style={{
                                                        width: '44px',
                                                        height: '44px',
                                                        objectFit: 'contain',
                                                        background: '#0b0e13',
                                                        borderRadius: '4px',
                                                    }}
                                                />
                                            ) : (
                                                <span style={{ color: '#64748b' }}>—</span>
                                            )}
                                        </td>
                                        <td>
                                            {sha && (
                                                <button
                                                    onClick={() => sendShaTextureTo3D(sha)}
                                                    style={{
                                                        padding: '4px 8px',
                                                        background: '#2563eb',
                                                        border: 'none',
                                                        borderRadius: '4px',
                                                        color: '#fff',
                                                        cursor: 'pointer',
                                                        fontSize: '11px',
                                                    }}
                                                >
                                                    Áp lên 3D
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                    </tbody>
                </table>
            )}

            {/* TAB 7, 8, 9, 10: MAP / PET / EFFECT / ARMOR */}
            {['map', 'pet', 'effect', 'armor'].includes(subTab) && (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                    <thead>
                        <tr style={{ borderBottom: '1px solid #2a3340', color: '#94a3b8', textAlign: 'left' }}>
                            <th style={{ padding: '8px' }}>ID</th>
                            <th>Tên</th>
                            <th>Phân loại</th>
                            <th>Ảnh minh họa</th>
                            <th>Áp 3D</th>
                        </tr>
                    </thead>
                    <tbody>
                        {categoryRows.slice(0, 250).map((r) => {
                            const id = r.i || r.id;
                            const name = r.n || r.name;
                            const group = r.f || r.group;
                            return (
                                <tr key={id} style={{ borderBottom: '1px solid #1e293b' }}>
                                    <td style={{ padding: '8px', fontFamily: 'monospace', color: '#60a5fa' }}>{id}</td>
                                    <td>
                                        <ColoredText text={name} />
                                    </td>
                                    <td style={{ color: '#fbbf24', fontSize: '12px' }}>{group}</td>
                                    <td>
                                        {r.sha ? (
                                            <BundleImage
                                                sha1={r.sha}
                                                big={subTab === 'map' || subTab === 'pet'}
                                                style={{
                                                    maxHeight: subTab === 'map' || subTab === 'pet' ? '96px' : '56px',
                                                    objectFit: 'contain',
                                                    background: '#0b0e13',
                                                    borderRadius: '4px',
                                                }}
                                            />
                                        ) : (
                                            <span style={{ color: '#64748b' }}>—</span>
                                        )}
                                    </td>
                                    <td>
                                        {r.sha && (
                                            <button
                                                onClick={() => sendShaTextureTo3D(r.sha)}
                                                style={{
                                                    padding: '4px 8px',
                                                    background: '#2563eb',
                                                    border: 'none',
                                                    borderRadius: '4px',
                                                    color: '#fff',
                                                    cursor: 'pointer',
                                                    fontSize: '11px',
                                                }}
                                            >
                                                Áp lên 3D
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            )}

            {/* MODAL XEM CHI TIẾT ẢNH / ATLAS */}
            {modalItem && (
                <div
                    onClick={() => setModalItem(null)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(0,0,0,0.78)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 90,
                        padding: '24px',
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            background: '#161b22',
                            border: '1px solid #334155',
                            borderRadius: '12px',
                            maxWidth: '960px',
                            width: '100%',
                            maxHeight: '85vh',
                            overflowY: 'auto',
                            padding: '20px',
                        }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '14px' }}>
                            <h3 style={{ margin: 0 }}>
                                {modalItem.type === 'image'
                                    ? `Chi tiết ảnh ${modalItem.data.w}×${modalItem.data.h} (${modalItem.data.e.toUpperCase()})`
                                    : `Atlas Container: ${modalItem.data}`}
                            </h3>
                            <button onClick={() => setModalItem(null)} style={{ padding: '4px 10px', cursor: 'pointer' }}>
                                Đóng ✕
                            </button>
                        </div>

                        {modalItem.type === 'image' ? (
                            <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
                                <div style={{ textAlign: 'center' }}>
                                    <BundleImage
                                        sha1={modalItem.data.s}
                                        ext={modalItem.data.e}
                                        fallbackPath={modalItem.data.f?.[0]}
                                        big
                                        style={{
                                            maxWidth: '320px',
                                            maxHeight: '320px',
                                            background: '#0b0e13',
                                            borderRadius: '8px',
                                            border: '1px solid #334155',
                                        }}
                                    />
                                    <div style={{ marginTop: '10px' }}>
                                        <button
                                            onClick={() => {
                                                sendShaTextureTo3D(modalItem.data.s);
                                                setModalItem(null);
                                            }}
                                            style={{
                                                padding: '8px 16px',
                                                background: '#2563eb',
                                                border: 'none',
                                                borderRadius: '6px',
                                                color: '#fff',
                                                fontWeight: 600,
                                                cursor: 'pointer',
                                            }}
                                        >
                                            🧊 Áp Texture này lên Model 3D
                                        </button>
                                    </div>
                                </div>

                                <div style={{ flex: 1, minWidth: '280px', fontSize: '13px' }}>
                                    <p>
                                        <b>SHA-1:</b> <code>{modalItem.data.s}</code>
                                    </p>
                                    <p>
                                        <b>ID Part:</b>{' '}
                                        <code>{(modalItem.data.p || []).filter(Boolean).join(', ') || '—'}</code>
                                    </p>
                                    <p>
                                        <b>Container chủ:</b>{' '}
                                        <code>{(modalItem.data.r || []).filter(Boolean).join(', ') || '—'}</code>
                                    </p>
                                    <p>
                                        <b>Xuất hiện tại:</b>
                                    </p>
                                    <ul style={{ color: '#94a3b8', paddingLeft: '18px' }}>
                                        {(modalItem.data.o || []).map((occ, i) => (
                                            <li key={i}>
                                                <code>{occ}</code>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </div>
                        ) : (
                            <div
                                style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))',
                                    gap: '8px',
                                }}
                            >
                                {items
                                    .filter((x) => x.c.includes(modalItem.data))
                                    .map((it) => (
                                        <div
                                            key={it.s}
                                            onClick={() => setModalItem({ type: 'image', data: it })}
                                            style={{
                                                background: '#0f172a',
                                                padding: '6px',
                                                borderRadius: '6px',
                                                textAlign: 'center',
                                                cursor: 'pointer',
                                            }}
                                        >
                                            <BundleImage
                                                sha1={it.s}
                                                ext={it.e}
                                                fallbackPath={it.f?.[0]}
                                                style={{ width: '64px', height: '64px', objectFit: 'contain' }}
                                            />
                                            <div style={{ fontSize: '10.5px', color: '#94a3b8' }}>
                                                {(it.p || [])[0] || `${it.w}×${it.h}`}
                                            </div>
                                        </div>
                                    ))}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}