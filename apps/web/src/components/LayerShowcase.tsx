'use client';
/**
 * The hero phone: the three layers, one after the other (12 s each), with chips to jump to one.
 * With reduced motion it does not move on by itself, and each scene shows its final state.
 */
import { useEffect, useState } from 'react';
import { LEVELS, type Level } from '@/lib/layers';
import { LayerScene } from './LayerScene';

export function LayerShowcase() {
  const [level, setLevel] = useState<Level>('L1');
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setTimeout(() => setLevel((l) => (l === 'L1' ? 'L2' : l === 'L2' ? 'L3' : 'L1')), 12_000);
    return () => clearTimeout(t);
  }, [level, auto]);
  const info = LEVELS.find((l) => l.id === level)!;
  return (
    <div className="ls-show">
      <div className="ls-phone" aria-hidden="true"><LayerScene key={level} level={level} /></div>
      <div className="ls-switch" role="group" aria-label="See a layer">
        {LEVELS.map((l) => (
          <button key={l.id} type="button" className={l.id === level ? 'on' : ''} aria-pressed={l.id === level} onClick={() => { setAuto(false); setLevel(l.id); }}>
            {l.name.split(' · ')[0]}
          </button>
        ))}
      </div>
      <p className="ls-caption" aria-live="polite"><strong>{info.name.split(' · ')[1]}</strong> · {info.short}</p>
    </div>
  );
}
