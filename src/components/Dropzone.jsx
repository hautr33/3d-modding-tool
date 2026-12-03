import { useState, useCallback, useRef } from 'react';
import { useAppStore } from '../store/useAppStore';
import { parseDirectXInWorker, parseContainerInWorker } from '../core/WorkerClient';

export default function Dropzone({ children }) {
    const [isDragging, setIsDragging] = useState(false);
    const folderInputRef = useRef(null);

    const modelUrl = useAppStore((s) => s.modelUrl);
    const bundleLoaded = useAppStore((s) => s.bundleLoaded);
    const bundleFolderName = useAppStore((s) => s.bundleFolderName);
    const selectPhidoiBundleFolder = useAppStore((s) => s.selectPhidoiBundleFolder);
    const setModelData = useAppStore((s) => s.setModelData);
    const addTextureFiles = useAppStore((s) => s.addTextureFiles);
    const addCarvedAssets = useAppStore((s) => s.addCarvedAssets);
    const setLoading = useAppStore((s) => s.setLoading);

    const handlePickBundleFolder = async () => {
        if ('showDirectoryPicker' in window) {
            await selectPhidoiBundleFolder(null);
        } else {
            folderInputRef.current?.click();
        }
    };

    const handleFiles = useCallback(
        async (fileList) => {
            const files = Array.from(fileList);
            const texFiles = files.filter((f) => /\.(tga|png|jpg|jpeg)$/i.test(f.name));
            if (texFiles.length > 0) addTextureFiles(texFiles);

            const containerFiles = files.filter((f) =>
                /\.(obj|eff|tex|map|sky|cld|inf)$/i.test(f.name)
            );
            for (const cf of containerFiles) {
                try {
                    setLoading(true);
                    const buf = await cf.arrayBuffer();
                    const parsed = await parseContainerInWorker(buf, cf.name);
                    if (parsed.extractedImages.length > 0) {
                        addCarvedAssets(parsed.extractedImages);
                        addTextureFiles(parsed.extractedImages.map((im) => im.file));
                    }
                    if (parsed.dxBuffer && parsed.dxPartName) {
                        const modelData = await parseDirectXInWorker(parsed.dxBuffer, parsed.dxPartName);
                        setModelData(modelData);
                    }
                } finally {
                    setLoading(false);
                }
            }

            const xFile = files.find((f) => f.name.toLowerCase().endsWith('.x'));
            if (xFile) {
                try {
                    setLoading(true);
                    const buf = await xFile.arrayBuffer();
                    const parsedData = await parseDirectXInWorker(buf, xFile.name);
                    setModelData(parsedData);
                } catch (err) {
                    alert(err.message);
                } finally {
                    setLoading(false);
                }
            }
        },
        [addTextureFiles, addCarvedAssets, setModelData, setLoading]
    );

    return (
        <div
            style={{ width: '100%', height: '100%', position: 'relative' }}
            onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files?.length > 0) handleFiles(e.dataTransfer.files);
            }}
        >
            {children}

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

            {!modelUrl && (
                <div
                    style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        pointerEvents: 'none',
                        background: 'rgba(15, 17, 23, 0.82)',
                    }}
                >
                    <div
                        style={{
                            padding: '32px 44px',
                            border: '2px dashed #3b82f6',
                            borderRadius: '14px',
                            background: '#161b22',
                            textAlign: 'center',
                            pointerEvents: 'auto',
                            maxWidth: '540px',
                        }}
                    >
                        <h2 style={{ marginBottom: '8px', fontSize: '20px' }}>
                            Phi Đội 3D Studio — Model & Texture Viewer
                        </h2>
                        <p style={{ color: '#9ca3af', marginBottom: '20px', fontSize: '13.5px', lineHeight: 1.5 }}>
                            Bước 1: Chọn thư mục cha <b>PhiDoi-Bundle</b> (chứa <code>data/</code> và <code>images/</code>).<br />
                            Bước 2: Kéo thả tệp <b>.x</b>, <b>.tga</b> hoặc container <b>.obj/.eff/.tex</b> vào màn hình.
                        </p>
                        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
                            <button
                                onClick={handlePickBundleFolder}
                                style={{
                                    background: bundleLoaded ? '#059669' : '#2563eb',
                                    border: 'none',
                                    color: '#fff',
                                    padding: '10px 18px',
                                    borderRadius: '8px',
                                    cursor: 'pointer',
                                    fontWeight: 600,
                                    fontSize: '13.5px',
                                }}
                            >
                                {bundleLoaded ? `✓ Đã nạp: ${bundleFolderName}` : '1. Chọn thư mục PhiDoi-Bundle'}
                            </button>
                            <label
                                style={{
                                    background: '#27272a',
                                    border: '1px solid #3f3f46',
                                    padding: '10px 18px',
                                    borderRadius: '8px',
                                    cursor: 'pointer',
                                    fontWeight: 600,
                                    fontSize: '13.5px',
                                }}
                            >
                                2. Mở file Model (.x) / Texture
                                <input
                                    type="file"
                                    multiple
                                    accept=".x,.tga,.png,.jpg,.jpeg,.obj,.eff,.tex,.map,.sky,.cld,.inf"
                                    style={{ display: 'none' }}
                                    onChange={(e) => handleFiles(e.target.files)}
                                />
                            </label>
                        </div>
                    </div>
                </div>
            )}

            {isDragging && (
                <div
                    style={{
                        position: 'absolute',
                        inset: 12,
                        border: '3px dashed #3b82f6',
                        borderRadius: '12px',
                        background: 'rgba(59, 130, 246, 0.12)',
                        pointerEvents: 'none',
                        zIndex: 50,
                    }}
                />
            )}
        </div>
    );
}