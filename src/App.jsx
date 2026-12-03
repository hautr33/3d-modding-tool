import { useState, useRef, useCallback } from 'react';
import { useAppStore } from './store/useAppStore';
import TopNavBar from './components/TopNavBar';
import Dropzone from './components/Dropzone';
import FloatingUI from './components/FloatingUI';
import PhidoiInspector from './components/PhidoiInspector';
import AnimationTimeline from './components/AnimationTimeline';
import FullGalleryView from './components/FullGalleryView';
import FullInfLinksView from './components/FullInfLinksView';
import FullFileMapView from './components/FullFileMapView';
import SceneGraph from './scene/SceneGraph';

export default function App() {
  const [bgColor, setBgColor] = useState('#12161d');
  const [lightIntensity, setLightIntensity] = useState(1.5);
  const activeModule = useAppStore((s) => s.activeModule);
  const animDuration = useAppStore((s) => s.animDuration);
  const isLoading = useAppStore((s) => s.isLoading);

  const sliderRef = useRef(null);
  const timeLabelRef = useRef(null);

  const handleTimeUpdate = useCallback(
    (currentTime) => {
      if (sliderRef.current) sliderRef.current.value = currentTime;
      if (timeLabelRef.current) {
        timeLabelRef.current.textContent = `${currentTime.toFixed(2)}s / ${animDuration.toFixed(2)}s`;
      }
    },
    [animDuration]
  );

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
      <TopNavBar />

      <div
        style={{
          flex: 1,
          position: 'relative',
          display: activeModule === 'studio' ? 'block' : 'none',
        }}
      >
        <Dropzone>
          <SceneGraph
            bgColor={bgColor}
            lightIntensity={lightIntensity}
            onTimeUpdate={handleTimeUpdate}
          />
          <PhidoiInspector />
          <AnimationTimeline sliderRef={sliderRef} timeLabelRef={timeLabelRef} />
          <FloatingUI setBgColor={setBgColor} setLightIntensity={setLightIntensity} />
        </Dropzone>
      </div>

      {activeModule === 'gallery' && <FullGalleryView />}
      {activeModule === 'inflinks' && <FullInfLinksView />}
      {activeModule === 'filemap' && <FullFileMapView />}

      {isLoading && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100,
            fontSize: '16px',
            fontWeight: 600,
          }}
        >
          Đang xử lý dữ liệu trên Web Worker...
        </div>
      )}
    </div>
  );
}