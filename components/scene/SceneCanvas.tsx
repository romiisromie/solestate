'use client';

import { useEffect, useRef } from 'react';

export function SceneCanvas() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = host.current;
    const root = element?.closest<HTMLElement>('[data-scene]');
    const scroller = root?.querySelector<HTMLElement>('[data-scroller]');
    if (!element || !root || !scroller) return;

    let cancelled = false;
    let destroy: (() => void) | undefined;
    import('./engine')
      .then(({ createEngine }) => {
        if (!cancelled) destroy = createEngine({ host: element, root, scroller });
      })
      .catch((error) => {
        // Без WebGL страница остаётся рабочей: стекло рисует CSS.
        console.warn('3D-сцена недоступна', error);
      });

    return () => {
      cancelled = true;
      destroy?.();
    };
  }, []);

  return <div ref={host} aria-hidden="true" className="scene-canvas" />;
}
