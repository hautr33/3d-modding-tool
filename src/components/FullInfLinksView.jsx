import { useState, useMemo } from 'react';
import { useAppStore } from '../store/useAppStore';
import BundleImage from './BundleImage';

export default function FullInfLinksView() {
    const bundleLoaded = useAppStore((s) => s.bundleLoaded);
    const phidoiDb = useAppStore((s) => s.phidoiDb);
    const sendShaTextureTo3D = useAppStore((s) => s.sendShaTextureTo3D);

    const [tab, setTab] = useState('diagram'); // 'diagram' | 'oe' | 'eo' | 'spreff'
    const [targetId, setTargetId] = useState('07001460');
    const [selectedEffectId, setSelectedEffectId] = useState(null);
    const [query, setQuery] = useState('');

    const inf = phidoiDb.infLinks;
    const O = inf?.O || [];
    const E = inf?.E || [];

    const { oMap, eMap, revMap, sprRows } = useMemo(() => {
        const om = new Map(O.map((x) => [x.i, x]));
        const em = new Map(E.map((x) => [x.i, x]));
        const rev = new Map();
        for (const o of O) {
            for (const e of o.e || []) {
                if (!rev.has(e)) rev.set(e, []);
                rev.get(e).push(o.i);
            }
        }
        const spr = [];
        for (const e of E) {
            for (const a of e.sp || []) {
                spr.push({ effId: e.i, atlas: a, users: rev.get(e.i) || [] });
            }
        }
        return { oMap: om, eMap: em, revMap: rev, sprRows: spr };
    }, [O, E]);

    if (!bundleLoaded || !inf) {
        return (
            <div style={{ padding: '40px', textAlign: 'center', color: '#9ca3af' }}>
                <h3>Chưa nạp dữ liệu liên kết ObjectInfo ↔ EffectInfo</h3>
                <p style={{ marginTop: '8px' }}>Hãy chọn thư mục <b>PhiDoi-Bundle</b> (có tệp <code>data/inf-links.json</code>).</p>
            </div>
        );
    }

    const currentObj = oMap.get(targetId.trim());
    const linkedEffects = (currentObj?.e || []).filter((id) => eMap.has(id));
    const activeEff = selectedEffectId ? eMap.get(selectedEffectId) : null;

    return (
        <div style={{ height: 'calc(100vh - 48px)', overflowY: 'auto', padding: '16px 24px', background: '#0e1216' }}>
            <div style={{ display: 'flex', gap: '8px', marginBottom: '14px', flexWrap: 'wrap' }}>
                {[
                    ['diagram', 'Sơ đồ nhánh ID (SVG)'],
                    ['oe', `Objectinfo → Effectinfo (${O.length.toLocaleString('vi-VN')})`],
                    ['eo', `Effectinfo → Objectinfo (${revMap.size.toLocaleString('vi-VN')})`],
                    ['spreff', `Effectinfo → spreff.tex (${sprRows.length.toLocaleString('vi-VN')})`],
                ].map(([k, label]) => (
                    <button
                        key={k}
                        onClick={() => setTab(k)}
                        style={{
                            padding: '6px 12px',
                            borderRadius: '6px',
                            border: '1px solid #25313d',
                            background: tab === k ? '#2563eb' : '#141a21',
                            color: '#fff',
                            cursor: 'pointer',
                            fontSize: '12.5px',
                            fontWeight: 600,
                        }}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {/* TAB 1: SƠ ĐỒ SVG VẼ NHÁNH */}
            {tab === 'diagram' && (
                <div>
                    <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', alignItems: 'center' }}>
                        <input
                            type="text"
                            value={targetId}
                            onChange={(e) => setTargetId(e.target.value)}
                            placeholder="Nhập ID ObjectInfo (vd: 07001460)..."
                            style={{ padding: '8px 12px', borderRadius: '6px', background: '#141a21', border: '1px solid #25313d', color: '#fff', width: '240px' }}
                        />
                        <span style={{ color: '#94a3b8', fontSize: '13px' }}>
                            {currentObj ? (
                                <>
                                    <b style={{ color: '#60a5fa' }}>{currentObj.i}</b> · {currentObj.n || '(không tên)'} ·{' '}
                                    <b>{linkedEffects.length}</b> nhánh effect (Bấm vào nhánh bên phải để xem chi tiết)
                                </>
                            ) : (
                                'Không tìm thấy ID objectinfo này (thử 07001460 hoặc 07509050)'
                            )}
                        </span>
                    </div>

                    {currentObj && (
                        <svg
                            viewBox={`0 0 1100 ${Math.max(200, 70 + linkedEffects.length * 60)}`}
                            style={{ width: '100%', maxHeight: '520px', background: '#0b1015', border: '1px solid #25313d', borderRadius: '8px' }}
                        >
                            {linkedEffects.map((eid, idx) => {
                                const y = 60 + idx * 60;
                                const ee = eMap.get(eid);
                                return (
                                    <g key={eid} style={{ cursor: 'pointer' }} onClick={() => setSelectedEffectId(eid)}>
                                        <path
                                            d={`M 260 55 C 420 55, 480 ${y + 20}, 560 ${y + 20}`}
                                            fill="none"
                                            stroke={idx % 2 ? '#4d79a8' : '#34d399'}
                                            strokeWidth="1.8"
                                        />
                                        <rect
                                            x="560"
                                            y={y}
                                            width="480"
                                            height="42"
                                            rx="6"
                                            fill={selectedEffectId === eid ? '#1e3a8a' : '#1b2530'}
                                            stroke="#4d79a8"
                                        />
                                        <text x="574" y={y + 17} fill="#93c5fd" fontFamily="monospace" fontSize="13">
                                            {eid}.bin
                                        </text>
                                        <text x="574" y={y + 34} fill="#cbd5e1" fontSize="12">
                                            {ee?.n || ee?.f || ee?.t || 'resource'} · {ee?.z || 0} B
                                            {ee?.sp?.length ? ` · spreff (${ee.sp.length})` : ''}
                                        </text>
                                    </g>
                                );
                            })}

                            <g>
                                <rect x="30" y="30" width="230" height="52" rx="6" fill="#26405c" stroke="#7aa7d4" />
                                <text x="44" y="51" fill="#fff" fontFamily="monospace" fontSize="13">{currentObj.i}.bin</text>
                                <text x="44" y="70" fill="#dbe4ec" fontSize="12">{currentObj.n || '(không tên)'}</text>
                            </g>
                        </svg>
                    )}

                    {activeEff && (
                        <div style={{ marginTop: '14px', padding: '14px', background: '#141a21', border: '1px solid #25313d', borderRadius: '8px' }}>
                            <div style={{ fontWeight: 700, color: '#60a5fa', marginBottom: '6px' }}>
                                Chi tiết Effect: {activeEff.i}.bin (Dùng chung bởi {(revMap.get(activeEff.i) || []).length} Object)
                            </div>
                            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '8px' }}>
                                {(activeEff.sp || []).map((sp, i) => (
                                    <div key={i} style={{ background: '#0b1015', padding: '8px', borderRadius: '6px', border: '1px solid #334155', textAlign: 'center' }}>
                                        <BundleImage sha1={sp.s} style={{ width: '64px', height: '64px', objectFit: 'contain' }} />
                                        <div style={{ fontSize: '11px', color: '#93c5fd', marginTop: '4px' }}>{sp.n} ({sp.w}×{sp.h})</div>
                                        {sp.s && (
                                            <button
                                                onClick={() => sendShaTextureTo3D(sp.s)}
                                                style={{ marginTop: '4px', padding: '3px 8px', background: '#2563eb', border: 'none', borderRadius: '4px', color: '#fff', fontSize: '11px', cursor: 'pointer' }}
                                            >
                                                Áp lên 3D
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* TAB 2, 3, 4: BẢNG TRA CỨU */}
            {tab !== 'diagram' && (
                <>
                    <input
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Lọc theo ID 8 số hoặc tên..."
                        style={{ width: '100%', maxWidth: '400px', padding: '8px 12px', borderRadius: '6px', background: '#141a21', border: '1px solid #25313d', color: '#fff', marginBottom: '12px' }}
                    />

                    {tab === 'oe' && (
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid #25313d', color: '#94a3b8', textAlign: 'left' }}>
                                    <th style={{ padding: '8px' }}>Object ID</th>
                                    <th>Tên Object</th>
                                    <th>Các Effect gọi tới</th>
                                </tr>
                            </thead>
                            <tbody>
                                {O.filter((o) => !query || o.i.includes(query) || (o.n || '').toLowerCase().includes(query.toLowerCase()))
                                    .slice(0, 120)
                                    .map((o) => (
                                        <tr key={o.i} style={{ borderBottom: '1px solid #1e293b' }}>
                                            <td style={{ padding: '8px', fontFamily: 'monospace', color: '#60a5fa', cursor: 'pointer' }} onClick={() => { setTargetId(o.i); setTab('diagram'); }}>
                                                {o.i}.bin
                                            </td>
                                            <td>{o.n || '—'}</td>
                                            <td style={{ color: '#94a3b8', fontSize: '12px' }}>{(o.e || []).join(', ') || '—'}</td>
                                        </tr>
                                    ))}
                            </tbody>
                        </table>
                    )}

                    {tab === 'eo' && (
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid #25313d', color: '#94a3b8', textAlign: 'left' }}>
                                    <th style={{ padding: '8px' }}>Effect ID</th>
                                    <th>Số Object dùng chung</th>
                                    <th>Danh sách Object</th>
                                </tr>
                            </thead>
                            <tbody>
                                {[...revMap.entries()]
                                    .filter(([eid]) => !query || eid.includes(query))
                                    .sort((a, b) => b[1].length - a[1].length)
                                    .slice(0, 120)
                                    .map(([eid, users]) => (
                                        <tr key={eid} style={{ borderBottom: '1px solid #1e293b' }}>
                                            <td style={{ padding: '8px', fontFamily: 'monospace', color: '#34d399' }}>{eid}.bin</td>
                                            <td>{users.length}</td>
                                            <td style={{ color: '#94a3b8', fontSize: '12px' }}>{users.slice(0, 15).join(', ')}</td>
                                        </tr>
                                    ))}
                            </tbody>
                        </table>
                    )}

                    {tab === 'spreff' && (
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid #25313d', color: '#94a3b8', textAlign: 'left' }}>
                                    <th style={{ padding: '8px' }}>Sprite</th>
                                    <th>Effect ID</th>
                                    <th>Part Atlas</th>
                                    <th>Object dùng chung</th>
                                    <th>Áp 3D</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sprRows
                                    .filter((r) => !query || r.effId.includes(query) || r.atlas.n.includes(query))
                                    .slice(0, 150)
                                    .map((r, idx) => (
                                        <tr key={idx} style={{ borderBottom: '1px solid #1e293b' }}>
                                            <td style={{ padding: '6px' }}>
                                                <BundleImage sha1={r.atlas.s} style={{ width: '48px', height: '48px', objectFit: 'contain' }} />
                                            </td>
                                            <td style={{ fontFamily: 'monospace', color: '#60a5fa' }}>{r.effId}.bin</td>
                                            <td>{r.atlas.n} ({r.atlas.w}×{r.atlas.h})</td>
                                            <td style={{ color: '#94a3b8', fontSize: '12px' }}>{r.users.slice(0, 8).join(', ')}</td>
                                            <td>
                                                {r.atlas.s && (
                                                    <button onClick={() => sendShaTextureTo3D(r.atlas.s)} style={{ padding: '4px 8px', background: '#2563eb', border: 'none', borderRadius: '4px', color: '#fff', fontSize: '11px', cursor: 'pointer' }}>
                                                        Áp lên 3D
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                            </tbody>
                        </table>
                    )}
                </>
            )}
        </div>
    );
}