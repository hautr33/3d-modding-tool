import { useRef } from 'react';
import { useControls, button } from 'leva';
import { useAppStore } from '../store/useAppStore';
import { loadTextureFromFile } from '../core/TgaLoaderExt';
import { exportSceneToGLB } from '../core/GLBExporter';

export default function FloatingUI({ setBgColor, setLightIntensity }) {
    const fileInputRef = useRef(null);

    const selectedMesh = useAppStore((s) => s.selectedMesh);
    const sceneRef = useAppStore((s) => s.sceneRef);
    const animationsRef = useAppStore((s) => s.animationsRef);
    const modelName = useAppStore((s) => s.modelName);

    const setWireframe = useAppStore((s) => s.setWireframe);
    const setShowSkeleton = useAppStore((s) => s.setShowSkeleton);
    const setEnvPreset = useAppStore((s) => s.setEnvPreset);
    const setShowEnvBg = useAppStore((s) => s.setShowEnvBg);
    const setEnableShadows = useAppStore((s) => s.setEnableShadows);
    const refreshSelectedMeshPreview = useAppStore((s) => s.refreshSelectedMeshPreview);

    useControls(
        'Studio & Môi trường HDRI',
        {
            'Môi trường HDRI': {
                value: 'studio',
                options: ['studio', 'city', 'sunset', 'dawn', 'night', 'warehouse', 'forest'],
                onChange: setEnvPreset,
            },
            'Hiện nền HDRI': { value: false, onChange: setShowEnvBg },
            'Màu nền đơn': { value: '#12161d', onChange: setBgColor },
            'Cường độ sáng': { value: 1.5, min: 0.1, max: 5, step: 0.1, onChange: setLightIntensity },
            'Đổ bóng mềm (Shadows)': { value: true, onChange: setEnableShadows },
            'Lưới (Wireframe)': { value: false, onChange: setWireframe },
            'Khung xương (Skeleton)': { value: false, onChange: setShowSkeleton },
            'Xuất file .GLB': button(() => {
                exportSceneToGLB(sceneRef, animationsRef, modelName);
            }),
        },
        [sceneRef, animationsRef, modelName]
    );

    useControls(
        'Bộ phận đang chọn (Click 3D)',
        () =>
            selectedMesh
                ? {
                    'Tên Mesh': { value: selectedMesh.name || 'Unnamed', disabled: true },
                    'Màu phủ (Tint)': {
                        value: `#${selectedMesh.material?.color?.getHexString() || 'ffffff'}`,
                        onChange: (hex) => {
                            if (selectedMesh.material) selectedMesh.material.color.set(hex);
                        },
                    },
                    'Độ nhám (Roughness)': {
                        value: selectedMesh.material?.roughness ?? 0.5,
                        min: 0,
                        max: 1,
                        onChange: (v) => {
                            if (selectedMesh.material) selectedMesh.material.roughness = v;
                        },
                    },
                    'Cắt nền Alpha': {
                        value: selectedMesh.material?.alphaTest ?? 0.1,
                        min: 0,
                        max: 1,
                        onChange: (v) => {
                            if (selectedMesh.material) {
                                selectedMesh.material.alphaTest = v;
                                selectedMesh.material.needsUpdate = true;
                            }
                        },
                    },
                    'Thay Texture (.tga/.png)': button(() => fileInputRef.current?.click()),
                }
                : { 'Gợi ý': { value: 'Click vào model để sửa texture', disabled: true } },
        [selectedMesh]
    );

    const handleHotSwapTexture = async (e) => {
        const file = e.target.files?.[0];
        if (!file || !selectedMesh?.material) return;

        try {
            const texture = await loadTextureFromFile(file);
            selectedMesh.material.map = texture;
            selectedMesh.material.color.set('#ffffff');
            selectedMesh.material.needsUpdate = true;
            refreshSelectedMeshPreview();
        } catch {
            alert('Không thể đọc file texture này.');
        }
        e.target.value = '';
    };

    return (
        <input
            ref={fileInputRef}
            type="file"
            accept=".tga,.png,.jpg,.jpeg"
            style={{ display: 'none' }}
            onChange={handleHotSwapTexture}
        />
    );
}