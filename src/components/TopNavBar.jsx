import { useRef } from 'react';
import { useAppStore } from '../store/useAppStore';

export default function TopNavBar() {
    const folderInputRef = useRef(null);
    const activeModule = useAppStore((s) => s.activeModule);
    const setActiveModule = useAppStore((s) => s.setActiveModule);
    const bundleLoaded = useAppStore((s) => s.bundleLoaded);
    const bundleFolderName = useAppStore((s) => s.bundleFolderName);
    const selectPhidoiBundleFolder = useAppStore((s) => s.selectPhidoiBundleFolder);

    const handlePickFolder = async () => {
        if ('showDirectoryPicker' in window) {
            await selectPhidoiBundleFolder(null);
        } else {
            folderInputRef.current?.click();
        }
    };

    const tabs = [
        ['studio', '🧊 3D Model & Texture Studio'],
        ['gallery', '🖼️ Thư viện Ảnh, Map / Pet / Effect / Armor'],
        ['inflinks', '🔗 Sơ đồ ObjectInfo ↔ EffectInfo ↔ Spreff'],
        ['filemap', '🗂️ Bản đồ 10.632 File & Đồ thị'],
    ];

    return (
        <header
            style={{
                height: '48px',
                background: '#0d1117',
                borderBottom: '1px solid #21262d',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 16px',
                zIndex: 45,
                position: 'relative',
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

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontWeight: 700, color: '#60a5fa', marginRight: '10px', fontSize: '14px' }}>
                    PHI ĐỘI STUDIO
                </span>
                {tabs.map(([key, label]) => (
                    <button
                        key={key}
                        onClick={() => setActiveModule(key)}
                        style={{
                            padding: '6px 12px',
                            borderRadius: '6px',
                            border: activeModule === key ? '1px solid #3b82f6' : '1px solid transparent',
                            background: activeModule === key ? '#1d4ed8' : 'transparent',
                            color: activeModule === key ? '#ffffff' : '#9ca3af',
                            cursor: 'pointer',
                            fontSize: '12.5px',
                            fontWeight: 600,
                        }}
                    >
                        {label}
                    </button>
                ))}
            </div>

            <button
                onClick={handlePickFolder}
                style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: '1px solid #3b82f6',
                    background: bundleLoaded ? '#065f46' : '#2563eb',
                    color: '#fff',
                    cursor: 'pointer',
                    fontSize: '12px',
                    fontWeight: 600,
                }}
            >
                {bundleLoaded ? `📁 Đã nạp: ${bundleFolderName}` : '📁 Chọn thư mục PhiDoi-Bundle'}
            </button>
        </header>
    );
}