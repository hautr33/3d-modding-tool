// src/core/GLBExporter.js
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

export function exportSceneToGLB(scene, animations = [], originalName = 'model') {
    if (!scene) return;
    const exporter = new GLTFExporter();
    const exportName = originalName.replace(/\.(x|obj|eff)$/i, '') + '_web.glb';

    exporter.parse(
        scene,
        (gltfBinary) => {
            const blob = new Blob([gltfBinary], { type: 'application/octet-stream' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = exportName;
            link.click();
            URL.revokeObjectURL(link.href);
        },
        (error) => console.error('Lỗi xuất file GLB:', error),
        { binary: true, animations }
    );
}