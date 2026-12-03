import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF, useAnimations, Center } from '@react-three/drei';
import * as THREE from 'three';
import { useAppStore } from '../store/useAppStore';
import { loadTextureFromFile } from '../core/TgaLoaderExt';
import { resolveFloor10Owner } from '../core/phidoiRules';

export default function ModelViewer({ onTimeUpdate }) {
    const modelUrl = useAppStore((s) => s.modelUrl);
    const activeResourceId = useAppStore((s) => s.activeResourceId);
    const materialTextureMap = useAppStore((s) => s.materialTextureMap);
    const textureFiles = useAppStore((s) => s.textureFiles);
    const bundleLoaded = useAppStore((s) => s.bundleLoaded);
    const phidoiDb = useAppStore((s) => s.phidoiDb);
    const getBundleImageFile = useAppStore((s) => s.getBundleImageFile);

    const activeAnimation = useAppStore((s) => s.activeAnimation);
    const isPlaying = useAppStore((s) => s.isPlaying);
    const playbackSpeed = useAppStore((s) => s.playbackSpeed);
    const scrubRequest = useAppStore((s) => s.scrubRequest);
    const wireframe = useAppStore((s) => s.wireframe);
    const showSkeleton = useAppStore((s) => s.showSkeleton);

    const setSelectedMesh = useAppStore((s) => s.setSelectedMesh);
    const refreshSelectedMeshPreview = useAppStore((s) => s.refreshSelectedMeshPreview);
    const setSceneData = useAppStore((s) => s.setSceneData);

    const { scene, animations } = useGLTF(modelUrl);
    const { actions, mixer } = useAnimations(animations, scene);
    const skeletonHelperRef = useRef(null);

    useEffect(() => {
        scene.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
            }
        });
        setSceneData(scene, animations);
    }, [scene, animations, setSceneData]);

    // Auto-mapping Texture
    useEffect(() => {
        let cancelled = false;
        const keys = Object.keys(textureFiles);

        const resolveTextureFile = async (matName) => {
            const expected = materialTextureMap[matName];
            if (expected && textureFiles[expected]) return textureFiles[expected];

            if (/^\d{8}$/.test(activeResourceId)) {
                const byOwner = keys.find((k) => {
                    const stem = k.replace(/\.[^.]+$/, '');
                    return stem === activeResourceId || resolveFloor10Owner(stem) === activeResourceId;
                });
                if (byOwner) return textureFiles[byOwner];
            }

            if (keys.length === 1) return textureFiles[keys[0]];

            if (bundleLoaded && /^\d{8}$/.test(activeResourceId)) {
                const ownerId = resolveFloor10Owner(activeResourceId) || activeResourceId;
                const candidates =
                    phidoiDb.byOwnerId.get(ownerId) ||
                    phidoiDb.byPartId.get(activeResourceId) ||
                    [];

                if (candidates.length > 0) {
                    const exact = expected
                        ? candidates.find((c) => `${c.pid}.${c.ext}`.toLowerCase() === expected)
                        : null;
                    return await getBundleImageFile(exact || candidates[0], false);
                }
            }
            return null;
        };

        scene.traverse(async (child) => {
            if (child.isMesh && child.material) {
                const matchedFile = await resolveTextureFile(child.material.name);
                if (matchedFile && !cancelled) {
                    try {
                        const texture = await loadTextureFromFile(matchedFile);
                        child.material.map = texture;
                        child.material.color.set('#ffffff');
                        child.material.side = THREE.DoubleSide;
                        child.material.alphaTest = 0.1;
                        child.material.needsUpdate = true;
                        refreshSelectedMeshPreview();
                    } catch (err) {
                        console.error(`Lỗi nạp texture ${matchedFile.name}:`, err);
                    }
                }
            }
        });

        return () => {
            cancelled = true;
        };
    }, [
        scene,
        textureFiles,
        materialTextureMap,
        activeResourceId,
        bundleLoaded,
        phidoiDb,
        getBundleImageFile,
        refreshSelectedMeshPreview,
    ]);

    useEffect(() => {
        scene.traverse((child) => {
            if (child.isMesh && child.material) {
                child.material.wireframe = wireframe;
            }
        });
    }, [scene, wireframe]);

    useEffect(() => {
        if (showSkeleton) {
            const helper = new THREE.SkeletonHelper(scene);
            scene.parent?.add(helper);
            skeletonHelperRef.current = helper;
        } else if (skeletonHelperRef.current) {
            skeletonHelperRef.current.parent?.remove(skeletonHelperRef.current);
            skeletonHelperRef.current.dispose();
            skeletonHelperRef.current = null;
        }
        return () => {
            if (skeletonHelperRef.current) {
                skeletonHelperRef.current.parent?.remove(skeletonHelperRef.current);
                skeletonHelperRef.current.dispose();
            }
        };
    }, [scene, showSkeleton]);

    // Kích hoạt & điều khiển tốc độ Animation
    useEffect(() => {
        Object.values(actions).forEach((action) => action?.stop());
        const currentAction = actions[activeAnimation];
        if (currentAction) {
            currentAction.reset().fadeIn(0.15).play();
            currentAction.paused = !isPlaying;
            currentAction.timeScale = playbackSpeed;
        }
    }, [actions, activeAnimation]);

    useEffect(() => {
        const currentAction = actions[activeAnimation];
        if (currentAction) {
            currentAction.paused = !isPlaying;
            currentAction.timeScale = playbackSpeed;
        }
    }, [actions, activeAnimation, isPlaying, playbackSpeed]);

    // Tua trực tiếp tới khung hình (Scrubbing)
    useEffect(() => {
        if (!scrubRequest) return;
        const currentAction = actions[activeAnimation];
        if (currentAction) {
            currentAction.paused = true;
            currentAction.time = scrubRequest.time;
            mixer.update(0);
        }
    }, [scrubRequest, actions, activeAnimation, mixer]);

    // Đồng bộ thời gian chạy lên thanh Timeline (không gây re-render React)
    useFrame(() => {
        const currentAction = actions[activeAnimation];
        if (currentAction && onTimeUpdate) {
            onTimeUpdate(currentAction.time);
        }
    });

    const handlePointerDown = (e) => {
        e.stopPropagation();
        const clickedMesh = e.object;
        if (clickedMesh.isMesh) {
            setSelectedMesh(clickedMesh);
            const prevEmissive = clickedMesh.material.emissive.getHex();
            clickedMesh.material.emissive.setHex(0x334155);
            setTimeout(() => {
                clickedMesh.material.emissive.setHex(prevEmissive);
            }, 180);
        }
    };

    return (
        <Center>
            <primitive object={scene} onPointerDown={handlePointerDown} />
        </Center>
    );
}