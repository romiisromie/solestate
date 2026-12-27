'use client';

import { X } from 'lucide-react';

import { PRESETS, setScene, useScene, type GlassSettings } from './store';

type NumericKey = Exclude<keyof GlassSettings, 'tintColor'>;

const CONTROLS: { key: NumericKey; label: string; min: number; max: number; step: number; unit?: string }[] = [
  { key: 'refraction', label: 'Преломление', min: 0, max: 200, step: 1 },
  { key: 'thickness', label: 'Толщина края', min: 4, max: 90, step: 1, unit: ' px' },
  { key: 'blur', label: 'Размытие', min: 0, max: 40, step: 0.5, unit: ' px' },
  { key: 'dispersion', label: 'Радужные края', min: 0, max: 1.5, step: 0.05 },
  { key: 'specular', label: 'Блики', min: 0, max: 2, step: 0.05 },
  { key: 'lightAngle', label: 'Угол света', min: 0, max: 360, step: 1, unit: '°' },
  { key: 'tint', label: 'Плотность оттенка', min: 0, max: 0.9, step: 0.01 },
  { key: 'radius', label: 'Скругление', min: 0, max: 60, step: 1, unit: ' px' },
  { key: 'elasticity', label: 'Упругость', min: 0, max: 1.5, step: 0.05 },
];

const TINTS = [
  { value: '', label: 'Авто' },
  { value: '#0a1226', label: 'Тёмный' },
  { value: '#ffffff', label: 'Белый' },
  { value: '#0b5cad', label: 'Синий' },
  { value: '#5b2bb5', label: 'Фиолетовый' },
];

export function GlassPanel({ onClose }: { onClose: () => void }) {
  const { glass } = useScene();
  const update = (patch: Partial<GlassSettings>) => setScene({ glass: { ...glass, ...patch } });

  return (
    <aside
      data-panel
      id="glass-panel"
      aria-label="Настройки стекла"
      className="glass-panel"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-semibold">Жидкое стекло</h2>
        <button type="button" onClick={onClose} aria-label="Закрыть настройки" className="icon-button" autoFocus>
          <X size={18} />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2 mb-5">
        {Object.entries(PRESETS).map(([name, preset]) => {
          const active = (Object.keys(preset) as (keyof GlassSettings)[]).every((key) => preset[key] === glass[key]);
          return (
            <button key={name} type="button" aria-pressed={active} className="chip" onClick={() => setScene({ glass: preset })}>
              {name}
            </button>
          );
        })}
      </div>

      <div className="space-y-3">
        {CONTROLS.map(({ key, label, min, max, step, unit = '' }) => (
          <label key={key} className="block text-sm">
            <span className="flex justify-between mb-1">
              <span>{label}</span>
              <span className="tabular-nums opacity-70">{glass[key]}{unit}</span>
            </span>
            <input type="range" className="range" min={min} max={max} step={step} value={glass[key]} onChange={(e) => update({ [key]: Number(e.target.value) })} />
          </label>
        ))}
      </div>

      <div className="mt-4 text-sm">
        <div className="mb-2">Оттенок</div>
        <div className="flex items-center gap-2">
          {TINTS.map(({ value, label }) => (
            <button
              key={label}
              type="button"
              title={label}
              aria-label={`Оттенок: ${label}`}
              aria-pressed={glass.tintColor === value}
              className="swatch"
              style={{ background: value || 'linear-gradient(135deg, #0a1226 50%, #fff 50%)' }}
              onClick={() => update({ tintColor: value })}
            />
          ))}
          <input type="color" aria-label="Свой оттенок" className="swatch" value={glass.tintColor || '#0a1226'} onChange={(e) => update({ tintColor: e.target.value })} />
        </div>
      </div>
    </aside>
  );
}
