import { useState, useMemo, useRef, useEffect } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useAppStore } from '../store/useAppStore';

const KIND_VI = {
    registry: 'Bảng đăng ký',
    atlas: 'Atlas texture',
    'same-id': 'Cùng ID (Bundle)',
    duplicate: 'Trùng lặp SHA-1',
    bgm: 'Nhạc nền ↔ Map',
    'sound-table': 'Bảng âm thanh',
};

export default function FullFileMapView() {
    const bundleLoaded = useAppStore((s) => s.bundleLoaded);
    const phidoiDb = useAppStore((s) => s.phidoiDb);

    const canvasRef = useRef(null);
    const fileListScrollRef = useRef(null);

    const [query, setQuery] = useState('');
    const [dirFilter, setDirFilter] = useState('ALL');
    const [selectedIndex, setSelectedIndex] = useState(0);

    const graph = phidoiDb.graphData;

    const { files, outMap, incMap } = useMemo(() => {
        if (!graph) return { files: [], outMap: new Map(), incMap: new Map() };
        const parsedFiles = graph.files.map(([p, s, e, h, n, g, ids, nm], i) => ({
            i,
            p,
            s,
            e,
            h,
            n,
            g,
            ids: ids ? ids.split(',') : [],
            nm: nm ? nm.split(',') : [],
        }));
        const oMap = new Map();
        const iMap = new Map();
        for (const [a, b, k] of graph.edges) {
            if (!oMap.has(a)) oMap.set(a, []);
            oMap.get(a).push([b, k]);
            if (!iMap.has(b)) iMap.set(b, []);
            iMap.get(b).push([a, k]);
        }
        return { files: parsedFiles, outMap: oMap, incMap: iMap };
    }, [graph]);

    const filteredFiles = useMemo(() => {
        const q = query.trim().toLowerCase();
        return files.filter((f) => {
            if (dirFilter !== 'ALL' && !f.p.startsWith(dirFilter + '/')) return false;
            if (q && !f.p.toLowerCase().includes(q) && !f.ids.some((id) => id.includes(q))) return false;
            return true;
        });
    }, [files, dirFilter, query]);

    const fileVirtualizer = useVirtualizer({
        count: filteredFiles.length,
        getScrollElement: () => fileListScrollRef.current,
        estimateSize: () => 36,
        overscan: 10,
    });

    const currentFile = files[selectedIndex] || null;

    // Vẽ đồ thị mạng 1 bước quanh file đang chọn
    useEffect(() => {
        const cv = canvasRef.current;
        if (!cv || !currentFile || !graph) return;
        const ctx = cv.getContext('2d');
        const W = cv.width;
        const H = cv.height;
        ctx.clearRect(0, 0, W, H);

        const neighbors = [
            ...(outMap.get(currentFile.i) || []),
            ...(incMap.get(currentFile.i) || []),
        ].slice(0, 48);

        const cx = W / 2;
        const cy = H / 2;
        const R = Math.min(W, H) / 2 - 42;
        const palette = ['#4f9cf9', '#f5a524', '#3fb950', '#a371f7', '#f85149', '#39c5cf'];

        neighbors.forEach(([j, k], idx) => {
            const angle = (idx / Math.max(neighbors.length, 1)) * Math.PI * 2 - Math.PI / 2;
            const x = cx + Math.cos(angle) * R;
            const y = cy + Math.sin(angle) * R;

            ctx.strokeStyle = palette[k % palette.length] + '88';
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(x, y);
            ctx.stroke();

            ctx.fillStyle = palette[k % palette.length];
            ctx.beginPath();
            ctx.arc(x, y, 4.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#cbd5e1';
            ctx.font = '11px monospace';
            const label = files[j]?.p.split('/').pop() || '';
            ctx.fillText(label, x + (Math.cos(angle) >= 0 ? 6 : -label.length * 6), y - 4);
        });

        ctx.fillStyle = '#60a5fa';
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px monospace';
        const centerName = currentFile.p.split('/').pop();
        ctx.fillText(centerName, cx - centerName.length * 3.5, cy + 22);
    }, [currentFile, files, outMap, incMap, graph]);

    if (!bundleLoaded || !graph) {
        return (
            <div style={{ padding: '40px', textAlign: 'center', color: '#9ca3af' }}>
                <h3>Chưa nạp Bản đồ 10.632 File</h3>
                <p style={{ marginTop: '8px' }}>
                    Hãy chọn thư mục <b>PhiDoi-Bundle</b> (có tệp <code>data/graph.json</code>).
                </p>
            </div>
        );
    }

    return (
        <div
            style={{
                height: 'calc(100vh - 48px)',
                overflowY: 'auto',
                padding: '16px 24px',
                background: '#0e1116',
            }}
        >
            {/* Thống kê tổng quan */}
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '14px' }}>
                {[
                    ['Tổng số file', graph.stats.files.toLocaleString('vi-VN')],
                    ['Tổng cạnh liên kết', graph.stats.edges.toLocaleString('vi-VN')],
                    ['ID có bundle', graph.stats.bundleIds.toLocaleString('vi-VN')],
                    ['Nhóm file trùng SHA-1', graph.stats.dupGroups.toLocaleString('vi-VN')],
                    ['Tổng Asset con (Parts)', graph.stats.parts.toLocaleString('vi-VN')],
                ].map(([k, v]) => (
                    <div
                        key={k}
                        style={{
                            background: '#161b22',
                            border: '1px solid #2a3340',
                            borderRadius: '8px',
                            padding: '10px 14px',
                        }}
                    >
                        <div style={{ fontSize: '11px', color: '#94a3b8' }}>{k}</div>
                        <div style={{ fontSize: '18px', fontWeight: 700, color: '#60a5fa' }}>{v}</div>
                    </div>
                ))}
            </div>

            {/* Bộ lọc */}
            <div style={{ display: 'flex', gap: '10px', marginBottom: '14px' }}>
                <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tìm đường dẫn file hoặc ID 8 số (vd: 06803640, 2001, interface)..."
                    style={{
                        flex: 1,
                        padding: '8px 12px',
                        borderRadius: '8px',
                        background: '#161b22',
                        border: '1px solid #2a3340',
                        color: '#fff',
                    }}
                />
                <select
                    value={dirFilter}
                    onChange={(e) => setDirFilter(e.target.value)}
                    style={{
                        padding: '8px',
                        borderRadius: '8px',
                        background: '#161b22',
                        border: '1px solid #2a3340',
                        color: '#fff',
                    }}
                >
                    <option value="ALL">Tất cả thư mục</option>
                    <option value="Res-obj">Res-obj</option>
                    <option value="Res-map">Res-map</option>
                    <option value="Res-eff">Res-eff</option>
                    <option value="Res-tex">Res-tex</option>
                    <option value="Res-snd">Res-snd</option>
                </select>
            </div>

            {/* Chia 2 cột: Danh sách file Virtualized & Chi tiết + Đồ thị */}
            <div style={{ display: 'grid', gridTemplateColumns: '380px 1fr', gap: '16px' }}>
                <div
                    ref={fileListScrollRef}
                    style={{
                        background: '#161b22',
                        border: '1px solid #2a3340',
                        borderRadius: '8px',
                        height: '68vh',
                        overflowY: 'auto',
                    }}
                >
                    <div
                        style={{
                            height: `${fileVirtualizer.getTotalSize()}px`,
                            width: '100%',
                            position: 'relative',
                        }}
                    >
                        {fileVirtualizer.getVirtualItems().map((vRow) => {
                            const f = filteredFiles[vRow.index];
                            if (!f) return null;
                            return (
                                <div
                                    key={f.i}
                                    onClick={() => setSelectedIndex(f.i)}
                                    style={{
                                        position: 'absolute',
                                        top: 0,
                                        left: 0,
                                        width: '100%',
                                        height: `${vRow.size}px`,
                                        transform: `translateY(${vRow.start}px)`,
                                        padding: '8px 12px',
                                        borderBottom: '1px solid #1e293b',
                                        background: f.i === selectedIndex ? '#1e3a8a' : 'transparent',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        fontSize: '12.5px',
                                    }}
                                >
                                    <span
                                        style={{
                                            fontFamily: 'monospace',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            whiteSpace: 'nowrap',
                                        }}
                                    >
                                        {f.p}
                                    </span>
                                    <span style={{ color: '#94a3b8', marginLeft: '8px', flexShrink: 0 }}>
                                        {(f.s / 1024).toFixed(0)} KB
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {currentFile && (
                    <div
                        style={{
                            background: '#161b22',
                            border: '1px solid #2a3340',
                            borderRadius: '8px',
                            padding: '16px',
                        }}
                    >
                        <h3 style={{ margin: '0 0 10px', color: '#60a5fa' }}>{currentFile.p}</h3>
                        <div style={{ fontSize: '13px', color: '#cbd5e1', marginBottom: '12px' }}>
                            Dung lượng: <b>{currentFile.s.toLocaleString('vi-VN')} byte</b> · Container Parts:{' '}
                            <b>{currentFile.n}</b> · SHA-1: <code>{currentFile.h}</code>
                        </div>

                        <canvas
                            ref={canvasRef}
                            width={720}
                            height={320}
                            style={{
                                width: '100%',
                                background: '#0b0e13',
                                borderRadius: '8px',
                                border: '1px solid #2a3340',
                                marginBottom: '14px',
                            }}
                        />

                        <div style={{ fontSize: '13px' }}>
                            <b>Liên kết ra ({(outMap.get(currentFile.i) || []).length}):</b>
                            <div
                                style={{
                                    display: 'flex',
                                    gap: '6px',
                                    flexWrap: 'wrap',
                                    marginTop: '6px',
                                    marginBottom: '12px',
                                }}
                            >
                                {(outMap.get(currentFile.i) || []).slice(0, 60).map(([j, k], idx) => (
                                    <span
                                        key={idx}
                                        onClick={() => setSelectedIndex(j)}
                                        style={{
                                            padding: '3px 8px',
                                            background: '#1e293b',
                                            border: '1px solid #334155',
                                            borderRadius: '6px',
                                            fontSize: '11.5px',
                                            cursor: 'pointer',
                                        }}
                                    >
                                        [{KIND_VI[graph.kinds[k]] || graph.kinds[k]}] {files[j]?.p}
                                    </span>
                                ))}
                            </div>

                            <b>Được tham chiếu bởi ({(incMap.get(currentFile.i) || []).length}):</b>
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
                                {(incMap.get(currentFile.i) || []).slice(0, 60).map(([j, k], idx) => (
                                    <span
                                        key={idx}
                                        onClick={() => setSelectedIndex(j)}
                                        style={{
                                            padding: '3px 8px',
                                            background: '#1e293b',
                                            border: '1px solid #334155',
                                            borderRadius: '6px',
                                            fontSize: '11.5px',
                                            cursor: 'pointer',
                                        }}
                                    >
                                        [{KIND_VI[graph.kinds[k]] || graph.kinds[k]}] {files[j]?.p}
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}