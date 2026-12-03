import { useState, useMemo, useRef } from 'react';
import { useAppStore } from '../store/useAppStore';
import {
    classifyResourceId,
    classifyGear,
    parseColoredSegments,
    plainName,
} from '../core/phidoiRules';
import { loadTextureFromFile } from '../core/TgaLoaderExt';

function ColoredText({ text }) {
    const segments = parseColoredSegments(text);
    return (
        <>
            {segments.map((seg, i) =>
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

export default function PhidoiInspector() {
    const folderInputRef = useRef(null);
    const hotSwapInputRef = useRef(null);

    const activeResourceId = useAppStore((s) => s.activeResourceId);
    const bundleLoaded = useAppStore((s) => s.bundleLoaded);
    const bundleFolderName = useAppStore((s) => s.bundleFolderName);
    const phidoiDb = useAppStore((s) => s.phidoiDb);
    const carvedAssets = useAppStore((s) => s.carvedAssets);
    const selectedMesh = useAppStore((s) => s.selectedMesh);
    const selectedMeshPreview = useAppStore((s) => s.selectedMeshPreview);

    const lookupIdMetadata = useAppStore((s) => s.lookupIdMetadata);
    const selectPhidoiBundleFolder = useAppStore((s) => s.selectPhidoiBundleFolder);
    const getBundleImageFile = useAppStore((s) => s.getBundleImageFile);
    const refreshSelectedMeshPreview = useAppStore((s) => s.refreshSelectedMeshPreview);

    const [tab, setTab] = useState('current'); // 'current' | 'search' | 'armor' | 'carved'
    const [query, setQuery] = useState('');
    const [gearFilter, setGearFilter] = useState('ALL');

    const currentMeta = useMemo(
        () => (activeResourceId ? lookupIdMetadata(activeResourceId) : null),
        [activeResourceId, phidoiDb, lookupIdMetadata]
    );

    // Tìm kiếm trong 14.289+ vật phẩm & gear (omi.tex CP1258)
    const searchResults = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q || !bundleLoaded) return [];
        const out = [];
        for (const [id, [name, desc]] of Object.entries(phidoiDb.namesMap)) {
            if (
                id.includes(q) ||
                plainName(name).toLowerCase().includes(q) ||
                plainName(desc).toLowerCase().includes(q)
            ) {
                out.push({ id, name, desc });
                if (out.length >= 80) break;
            }
        }
        return out;
    }, [query, bundleLoaded, phidoiDb]);

    // Danh sách giáp phân loại theo 4 từ khóa chuẩn (Guarder / Binder / Defender / Veil)
    const armorResults = useMemo(() => {
        if (!bundleLoaded) return [];
        const q = query.trim().toLowerCase();
        const out = [];
        for (const [id, [name]] of Object.entries(phidoiDb.namesMap)) {
            if (!id.startsWith('08') || !name || /\?\?/.test(name)) continue;
            const g = classifyGear(name);
            if (gearFilter !== 'ALL' && g.gear !== gearFilter) continue;
            if (q && !id.includes(q) && !plainName(name).toLowerCase().includes(q)) continue;
            out.push({ id, name, gearLabel: g.label });
            if (out.length >= 100) break;
        }
        return out;
    }, [query, gearFilter, bundleLoaded, phidoiDb]);

    const applyRecordTextureToMesh = async (imgRecord) => {
        if (!selectedMesh?.material) {
            alert('Hãy click chọn một bộ phận trên model 3D trước khi áp texture.');
            return;
        }
        const file = await getBundleImageFile(imgRecord, false);
        if (!file) {
            alert(`Không tìm thấy file images/${imgRecord.path} trong thư mục đã chọn.`);
            return;
        }
        const tex = await loadTextureFromFile(file);
        selectedMesh.material.map = tex;
        selectedMesh.material.color.set('#ffffff');
        selectedMesh.material.needsUpdate = true;
        refreshSelectedMeshPreview();
    };

    const applyCarvedTextureToMesh = async (asset) => {
        if (!selectedMesh?.material) {
            alert('Hãy click chọn một bộ phận trên model 3D trước khi áp texture.');
            return;
        }
        const tex = await loadTextureFromFile(asset.file);
        selectedMesh.material.map = tex;
        selectedMesh.material.color.set('#ffffff');
        selectedMesh.material.needsUpdate = true;
        refreshSelectedMeshPreview();
    };

    const handleHotSwapFromDisk = async (e) => {
        const f = e.target.files?.[0];
        if (!f || !selectedMesh?.material) return;
        try {
            const tex = await loadTextureFromFile(f);
            selectedMesh.material.map = tex;
            selectedMesh.material.color.set('#ffffff');
            selectedMesh.material.needsUpdate = true;
            refreshSelectedMeshPreview();
        } catch {
            alert('Không thể đọc file texture này.');
        }
        e.target.value = '';
    };

    const handlePickFolder = async () => {
        if ('showDirectoryPicker' in window) {
            await selectPhidoiBundleFolder(null);
        } else {
            folderInputRef.current?.click();
        }
    };

    return (
        <div
            style={{
                position: 'absolute',
                left: 12,
                top: 12,
                bottom: 12,
                width: '340px',
                background: 'rgba(18, 22, 29, 0.92)',
                backdropFilter: 'blur(8px)',
                border: '1px solid #2d3748',
                borderRadius: '10px',
                display: 'flex',
                flexDirection: 'column',
                zIndex: 30,
                fontSize: '12.5px',
            }}
        >
            <input
                ref={folderInputRef}
                type="file"
                webkitdirectory=""
                directory=""
                multiple
                style={{ display: 'none' }}
                onChange={(e) => {
                    if (e.target.files?.length) selectPhidoiBundleFolder(e.target.files);
                }}
            />

            <input
                ref={hotSwapInputRef}
                type="file"
                accept=".tga,.png,.jpg,.jpeg"
                style={{ display: 'none' }}
                onChange={handleHotSwapFromDisk}
            />

            {/* Header & Tabs */}
            <div style={{ padding: '12px 14px', borderBottom: '1px solid #2d3748' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 700, fontSize: '13.5px', color: '#93c5fd' }}>
                        Phi Đội Legend Inspector
                    </span>
                    <button
                        onClick={handlePickFolder}
                        style={{
                            padding: '4px 8px',
                            borderRadius: '5px',
                            border: '1px solid #3b82f6',
                            background: bundleLoaded ? '#064e3b' : '#1d4ed8',
                            color: '#fff',
                            cursor: 'pointer',
                            fontSize: '11px',
                            fontWeight: 600,
                        }}
                    >
                        {bundleLoaded ? `📁 ${bundleFolderName}` : 'Chọn Folder'}
                    </button>
                </div>

                {bundleLoaded && (
                    <div style={{ color: '#9ca3af', fontSize: '11px', marginTop: '4px' }}>
                        DB: {Object.keys(phidoiDb.namesMap).length.toLocaleString('vi-VN')} tên ·{' '}
                        {phidoiDb.imagesIndex.length.toLocaleString('vi-VN')} ảnh
                    </div>
                )}

                <div style={{ display: 'flex', gap: '4px', marginTop: '8px' }}>
                    {[
                        ['current', 'Model ID'],
                        ['search', 'Tra cứu VI'],
                        ['armor', 'Giáp (Armor)'],
                        ['carved', `Ảnh cắt (${carvedAssets.length})`],
                    ].map(([key, label]) => (
                        <button
                            key={key}
                            onClick={() => setTab(key)}
                            style={{
                                flex: 1,
                                padding: '5px 4px',
                                borderRadius: '6px',
                                border: '1px solid #374151',
                                background: tab === key ? '#2563eb' : '#1f2937',
                                color: '#f3f4f6',
                                cursor: 'pointer',
                                fontSize: '11px',
                                fontWeight: 600,
                            }}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Khung Preview Texture 2D khi click chọn Mesh trên 3D */}
            {selectedMesh && (
                <div
                    style={{
                        padding: '10px 14px',
                        background: '#0f172a',
                        borderBottom: '1px solid #2d3748',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                    }}
                >
                    {selectedMeshPreview ? (
                        <img
                            src={selectedMeshPreview.dataUrl}
                            alt="Texture 2D"
                            style={{
                                width: '56px',
                                height: '56px',
                                objectFit: 'contain',
                                background: '#020617',
                                border: '1px solid #334155',
                                borderRadius: '6px',
                                imageRendering: 'pixelated',
                                flexShrink: 0,
                            }}
                        />
                    ) : (
                        <div
                            style={{
                                width: '56px',
                                height: '56px',
                                background: '#1e293b',
                                borderRadius: '6px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '10px',
                                color: '#94a3b8',
                                textAlign: 'center',
                                flexShrink: 0,
                            }}
                        >
                            Chưa có Map
                        </div>
                    )}

                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                            style={{
                                fontWeight: 700,
                                color: '#38bdf8',
                                fontSize: '12px',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            Mesh: {selectedMesh.name || 'Unnamed'}
                        </div>
                        <div
                            style={{
                                color: '#94a3b8',
                                fontSize: '11px',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {selectedMeshPreview
                                ? `${selectedMeshPreview.width}×${selectedMeshPreview.height} · ${selectedMeshPreview.name}`
                                : `Material: ${selectedMesh.material?.name || 'Default'}`}
                        </div>
                        <button
                            onClick={() => hotSwapInputRef.current?.click()}
                            style={{
                                marginTop: '5px',
                                padding: '3px 8px',
                                background: '#2563eb',
                                border: 'none',
                                borderRadius: '4px',
                                color: '#fff',
                                fontSize: '11px',
                                fontWeight: 600,
                                cursor: 'pointer',
                            }}
                        >
                            Đổi Texture 2D
                        </button>
                    </div>
                </div>
            )}

            {/* Nội dung từng Tab */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '12px 14px' }}>
                {tab === 'current' && (
                    <div>
                        {!currentMeta ? (
                            <p style={{ color: '#9ca3af' }}>Chưa nạp model nào.</p>
                        ) : (
                            <>
                                <div style={{ marginBottom: '10px' }}>
                                    <span style={{ color: '#9ca3af' }}>ID Tài nguyên: </span>
                                    <code style={{ color: '#60a5fa', fontWeight: 700 }}>{currentMeta.id}</code>
                                    {currentMeta.ownerId && currentMeta.ownerId !== currentMeta.id && (
                                        <span style={{ color: '#9ca3af', fontSize: '11px' }}>
                                            {' '}
                                            (Chủ: <code>{currentMeta.ownerId}</code>)
                                        </span>
                                    )}
                                    <div style={{ color: '#a1a1aa', fontSize: '11.5px', marginTop: '2px' }}>
                                        Phân loại: {classifyResourceId(currentMeta.id)}
                                    </div>
                                </div>

                                {currentMeta.viName && (
                                    <div style={{ padding: '8px', background: '#1f2937', borderRadius: '6px', marginBottom: '8px' }}>
                                        <div style={{ fontSize: '13px' }}>
                                            <ColoredText text={currentMeta.viName} />
                                        </div>
                                        {currentMeta.viDesc && (
                                            <div style={{ color: '#9ca3af', fontSize: '11.5px', marginTop: '4px' }}>
                                                <ColoredText text={currentMeta.viDesc} />
                                            </div>
                                        )}
                                    </div>
                                )}

                                {currentMeta.effectName && (
                                    <div style={{ marginBottom: '6px' }}>
                                        <b>Effect:</b> <span style={{ color: '#34d399' }}>{currentMeta.effectName}</span>
                                    </div>
                                )}
                                {currentMeta.petName && (
                                    <div style={{ marginBottom: '6px' }}>
                                        <b>Pet:</b> <span style={{ color: '#fbbf24' }}>{currentMeta.petName}</span>
                                    </div>
                                )}
                                {currentMeta.mapName && (
                                    <div style={{ marginBottom: '6px' }}>
                                        <b>Map:</b> <span style={{ color: '#c084fc' }}>{currentMeta.mapName}</span>
                                    </div>
                                )}

                                {/* Danh sách texture liên kết từ thư mục images/ */}
                                {currentMeta.linkedImages?.length > 0 && (
                                    <div style={{ marginTop: '10px' }}>
                                        <div style={{ fontWeight: 600, color: '#93c5fd', marginBottom: '4px' }}>
                                            Texture liên kết trong images/ ({currentMeta.linkedImages.length}):
                                        </div>
                                        {currentMeta.linkedImages.slice(0, 15).map((im) => (
                                            <div
                                                key={im.id}
                                                style={{
                                                    display: 'flex',
                                                    justifyContent: 'space-between',
                                                    alignItems: 'center',
                                                    padding: '6px 8px',
                                                    background: '#111827',
                                                    borderRadius: '6px',
                                                    marginBottom: '5px',
                                                    border: '1px solid #374151',
                                                }}
                                            >
                                                <div style={{ minWidth: 0, paddingRight: '6px' }}>
                                                    <code style={{ color: '#60a5fa' }}>{im.pid || im.id}</code>
                                                    <div
                                                        style={{
                                                            color: '#9ca3af',
                                                            fontSize: '10.5px',
                                                            overflow: 'hidden',
                                                            textOverflow: 'ellipsis',
                                                            whiteSpace: 'nowrap',
                                                        }}
                                                    >
                                                        {im.w}×{im.h} · {im.path}
                                                    </div>
                                                </div>
                                                <button
                                                    onClick={() => applyRecordTextureToMesh(im)}
                                                    style={{
                                                        padding: '4px 8px',
                                                        background: '#2563eb',
                                                        border: 'none',
                                                        borderRadius: '5px',
                                                        color: '#fff',
                                                        cursor: 'pointer',
                                                        fontSize: '11px',
                                                        flexShrink: 0,
                                                    }}
                                                >
                                                    Áp Mesh
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {currentMeta.objRecords.length > 0 && (
                                    <div style={{ marginTop: '10px' }}>
                                        <div style={{ fontWeight: 600, color: '#93c5fd', marginBottom: '4px' }}>
                                            Liên kết ObjectInfo ({currentMeta.objRecords.length}):
                                        </div>
                                        {currentMeta.objRecords.slice(0, 5).map((o) => (
                                            <div
                                                key={o.i}
                                                style={{
                                                    padding: '6px',
                                                    background: '#111827',
                                                    borderRadius: '6px',
                                                    marginBottom: '6px',
                                                    border: '1px solid #374151',
                                                }}
                                            >
                                                <div>
                                                    <code>{o.i}</code> {o.n ? `— ${o.n}` : ''}
                                                </div>
                                                {o.e?.length > 0 && (
                                                    <div style={{ color: '#9ca3af', fontSize: '11px', marginTop: '3px' }}>
                                                        Gọi Effect: {o.e.join(', ')}
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {currentMeta.effRecords.length > 0 && (
                                    <div style={{ marginTop: '10px' }}>
                                        <div style={{ fontWeight: 600, color: '#6ee7b7', marginBottom: '4px' }}>
                                            Liên kết EffectInfo ({currentMeta.effRecords.length}):
                                        </div>
                                        {currentMeta.effRecords.slice(0, 5).map((e) => (
                                            <div
                                                key={e.i}
                                                style={{
                                                    padding: '6px',
                                                    background: '#111827',
                                                    borderRadius: '6px',
                                                    marginBottom: '6px',
                                                    border: '1px solid #374151',
                                                }}
                                            >
                                                <div>
                                                    <code>{e.i}</code> · Size: {e.z} B
                                                </div>
                                                {e.sp?.length > 0 && (
                                                    <div style={{ color: '#fbbf24', fontSize: '11px', marginTop: '3px' }}>
                                                        Atlas spreff.tex: {e.sp.map((s) => `${s.n} (${s.w}×${s.h})`).join(', ')}
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                )}

                {(tab === 'search' || tab === 'armor') && (
                    <div>
                        {!bundleLoaded && (
                            <p style={{ color: '#fbbf24', marginBottom: '8px' }}>
                                Hãy bấm "Chọn Folder" ở góc trên để nạp thư mục PhiDoi-Bundle trước.
                            </p>
                        )}
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Tìm ID 8 số hoặc tên tiếng Việt..."
                            style={{
                                width: '100%',
                                padding: '7px 10px',
                                borderRadius: '6px',
                                border: '1px solid #374151',
                                background: '#111827',
                                color: '#f3f4f6',
                                marginBottom: '8px',
                            }}
                        />

                        {tab === 'armor' && (
                            <select
                                value={gearFilter}
                                onChange={(e) => setGearFilter(e.target.value)}
                                style={{
                                    width: '100%',
                                    padding: '6px',
                                    borderRadius: '6px',
                                    background: '#1f2937',
                                    color: '#f3f4f6',
                                    border: '1px solid #374151',
                                    marginBottom: '8px',
                                }}
                            >
                                <option value="ALL">Tất cả dòng Gear</option>
                                <option value="A-Gear">A-Gear - Guarder</option>
                                <option value="B-Gear">B-Gear - Veil</option>
                                <option value="I-Gear">I-Gear - Binder</option>
                                <option value="M-Gear">M-Gear - Defender</option>
                                <option value="Khác">Khác</option>
                            </select>
                        )}

                        {(tab === 'search' ? searchResults : armorResults).map((item) => (
                            <div
                                key={item.id}
                                style={{
                                    padding: '7px 8px',
                                    borderBottom: '1px solid #27272a',
                                }}
                            >
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <code style={{ color: '#60a5fa' }}>{item.id}</code>
                                    {item.gearLabel && (
                                        <span style={{ color: '#fbbf24', fontSize: '11px' }}>{item.gearLabel}</span>
                                    )}
                                </div>
                                <div style={{ marginTop: '2px' }}>
                                    <ColoredText text={item.name} />
                                </div>
                                {item.desc && (
                                    <div style={{ color: '#9ca3af', fontSize: '11px', marginTop: '2px' }}>
                                        <ColoredText text={item.desc} />
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}

                {tab === 'carved' && (
                    <div>
                        {carvedAssets.length === 0 ? (
                            <p style={{ color: '#9ca3af' }}>
                                Kéo thả file container game (<code>.obj</code>, <code>.eff</code>, <code>.tex</code>, <code>.map</code>) vào màn hình để cắt ảnh nhúng.
                            </p>
                        ) : (
                            carvedAssets.map((asset, idx) => (
                                <div
                                    key={idx}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        padding: '6px 8px',
                                        borderBottom: '1px solid #27272a',
                                    }}
                                >
                                    <div>
                                        <code style={{ color: '#93c5fd' }}>{asset.partId}</code>
                                        <div style={{ color: '#9ca3af', fontSize: '11px' }}>
                                            {asset.w}×{asset.h} · {asset.ext.toUpperCase()}
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => applyCarvedTextureToMesh(asset)}
                                        style={{
                                            padding: '4px 8px',
                                            background: '#2563eb',
                                            border: 'none',
                                            borderRadius: '5px',
                                            color: '#fff',
                                            cursor: 'pointer',
                                            fontSize: '11px',
                                        }}
                                    >
                                        Áp lên Mesh
                                    </button>
                                </div>
                            ))
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}