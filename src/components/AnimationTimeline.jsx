import { useEffect } from 'react';
import { useAppStore } from '../store/useAppStore';

export default function AnimationTimeline({ sliderRef, timeLabelRef }) {
    const animationNames = useAppStore((s) => s.animationNames);
    const activeAnimation = useAppStore((s) => s.activeAnimation);
    const isPlaying = useAppStore((s) => s.isPlaying);
    const animDuration = useAppStore((s) => s.animDuration);
    const playbackSpeed = useAppStore((s) => s.playbackSpeed);

    const setActiveAnimation = useAppStore((s) => s.setActiveAnimation);
    const setIsPlaying = useAppStore((s) => s.setIsPlaying);
    const setPlaybackSpeed = useAppStore((s) => s.setPlaybackSpeed);
    const requestScrubTime = useAppStore((s) => s.requestScrubTime);

    useEffect(() => {
        if (sliderRef.current) sliderRef.current.value = 0;
        if (timeLabelRef.current) {
            timeLabelRef.current.textContent = `0.00s / ${animDuration.toFixed(2)}s`;
        }
    }, [activeAnimation, animDuration, sliderRef, timeLabelRef]);

    if (animationNames.length === 0) return null;

    return (
        <div
            style={{
                position: 'absolute',
                bottom: 14,
                left: '366px',
                right: '300px',
                background: 'rgba(18, 22, 29, 0.92)',
                backdropFilter: 'blur(8px)',
                border: '1px solid #2d3748',
                borderRadius: '10px',
                padding: '10px 14px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                zIndex: 25,
                fontSize: '12px',
            }}
        >
            <button
                onClick={() => setIsPlaying(!isPlaying)}
                style={{
                    padding: '5px 12px',
                    borderRadius: '6px',
                    border: 'none',
                    background: isPlaying ? '#d97706' : '#2563eb',
                    color: '#fff',
                    fontWeight: 700,
                    cursor: 'pointer',
                    minWidth: '64px',
                }}
            >
                {isPlaying ? '⏸ Dừng' : '▶ Chạy'}
            </button>

            <select
                value={activeAnimation}
                onChange={(e) => setActiveAnimation(e.target.value)}
                style={{
                    padding: '5px 8px',
                    borderRadius: '6px',
                    background: '#111827',
                    color: '#f3f4f6',
                    border: '1px solid #374151',
                    maxWidth: '160px',
                }}
            >
                {animationNames.map((name) => (
                    <option key={name} value={name}>
                        {name}
                    </option>
                ))}
            </select>

            <input
                ref={sliderRef}
                type="range"
                min={0}
                max={animDuration || 1}
                step={0.005}
                defaultValue={0}
                onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    requestScrubTime(val);
                    if (timeLabelRef.current) {
                        timeLabelRef.current.textContent = `${val.toFixed(2)}s / ${animDuration.toFixed(2)}s`;
                    }
                }}
                style={{ flex: 1, cursor: 'pointer', accentColor: '#3b82f6' }}
            />

            <span
                ref={timeLabelRef}
                style={{
                    fontFamily: 'monospace',
                    color: '#93c5fd',
                    minWidth: '92px',
                    textAlign: 'right',
                }}
            >
                0.00s / {animDuration.toFixed(2)}s
            </span>

            <select
                value={playbackSpeed}
                onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value))}
                style={{
                    padding: '5px 6px',
                    borderRadius: '6px',
                    background: '#111827',
                    color: '#cbd5e1',
                    border: '1px solid #374151',
                }}
            >
                <option value={0.25}>0.25x</option>
                <option value={0.5}>0.5x</option>
                <option value={1}>1.0x</option>
                <option value={1.5}>1.5x</option>
                <option value={2}>2.0x</option>
            </select>
        </div>
    );
}