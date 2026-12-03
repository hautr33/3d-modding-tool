import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Environment, Grid, ContactShadows } from '@react-three/drei';
import { useAppStore } from '../store/useAppStore';
import ModelViewer from './ModelViewer';

export default function SceneGraph({ bgColor, lightIntensity, onTimeUpdate }) {
    const modelUrl = useAppStore((s) => s.modelUrl);
    const envPreset = useAppStore((s) => s.envPreset);
    const showEnvBg = useAppStore((s) => s.showEnvBg);
    const enableShadows = useAppStore((s) => s.enableShadows);
    const setSelectedMesh = useAppStore((s) => s.setSelectedMesh);

    return (
        <Canvas
            shadows={enableShadows}
            camera={{ position: [0, 1.5, 4], fov: 45 }}
            onPointerMissed={() => setSelectedMesh(null)}
        >
            {!showEnvBg && <color attach="background" args={[bgColor]} />}
            <ambientLight intensity={lightIntensity * 0.5} />
            <directionalLight
                position={[5, 10, 5]}
                intensity={lightIntensity}
                castShadow={enableShadows}
                shadow-mapSize={[1024, 1024]}
            />
            <Environment preset={envPreset} background={showEnvBg} />

            {enableShadows && (
                <ContactShadows
                    position={[0, -0.01, 0]}
                    opacity={0.48}
                    scale={12}
                    blur={2.2}
                    far={4}
                />
            )}

            <Grid infiniteGrid fadeDistance={25} sectionColor="#3f3f46" cellColor="#27272a" />

            {modelUrl && (
                <Suspense fallback={null}>
                    <ModelViewer onTimeUpdate={onTimeUpdate} />
                </Suspense>
            )}

            <OrbitControls makeDefault />
        </Canvas>
    );
}