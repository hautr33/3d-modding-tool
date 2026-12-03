import { useState, useEffect } from 'react';
import { bundleReader } from '../core/BundleLoader';
import { useAppStore } from '../store/useAppStore';

export default function BundleImage({ sha1, ext = 'tga', fallbackPath = '', big = false, style = {}, alt = '', onClick, title }) {
    const bundleLoaded = useAppStore((s) => s.bundleLoaded);
    const [src, setSrc] = useState(null);

    useEffect(() => {
        let alive = true;
        if (!bundleLoaded) return;

        const load = async () => {
            let rel = '';
            if (sha1 && ext === 'tga') {
                rel = big ? `images/_png/${sha1}.png` : `images/_thumbs/${sha1}.png`;
            } else if (fallbackPath) {
                rel = fallbackPath.startsWith('images/') ? fallbackPath : `images/${fallbackPath}`;
            } else if (sha1) {
                rel = `images/_thumbs/${sha1}.png`;
            }

            if (!rel) return;
            let url = await bundleReader.getImageUrl(rel);
            if (!url && sha1 && ext === 'tga' && !big) {
                url = await bundleReader.getImageUrl(`images/_png/${sha1}.png`);
            }
            if (alive) setSrc(url);
        };

        load();
        return () => {
            alive = false;
        };
    }, [bundleLoaded, sha1, ext, fallbackPath, big]);

    if (!src) {
        return (
            <div
                onClick={onClick}
                title={title}
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: '#0f172a',
                    color: '#64748b',
                    fontSize: '10px',
                    ...style,
                }}
            >
                {ext?.toUpperCase() || 'IMG'}
            </div>
        );
    }

    return (
        <img
            src={src}
            alt={alt}
            title={title}
            onClick={onClick}
            loading="lazy"
            style={{ imageRendering: 'pixelated', ...style }}
        />
    );
}