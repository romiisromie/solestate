import { useSyncExternalStore } from 'react';

import type { AssetId } from '@/lib/portfolio';

export type GlassSettings = {
  refraction: number;
  thickness: number;
  blur: number;
  dispersion: number;
  specular: number;
  lightAngle: number;
  tint: number;
  tintColor: string;
  radius: number;
  elasticity: number;
};

export type SceneState = {
  glass: GlassSettings;
  day: boolean;
  zoom: number;
  shares: Record<AssetId, number>;
};

// tintColor '' = подобрать автоматически под день или ночь.
export const PRESETS: Record<string, GlassSettings> = {
  'Прозрачное': { refraction: 70, thickness: 34, blur: 3, dispersion: 0.25, specular: 0.8, lightAngle: 125, tint: 0.4, tintColor: '', radius: 30, elasticity: 0.5 },
  'Матовое': { refraction: 45, thickness: 26, blur: 18, dispersion: 0.1, specular: 0.55, lightAngle: 125, tint: 0.45, tintColor: '', radius: 26, elasticity: 0.3 },
  'Призма': { refraction: 120, thickness: 56, blur: 1, dispersion: 1, specular: 1.2, lightAngle: 60, tint: 0.28, tintColor: '', radius: 40, elasticity: 0.9 },
};

export const DEFAULT_GLASS = PRESETS['Прозрачное'];

const STORAGE_KEY = 'solestate-glass-v1';

const SERVER_STATE: SceneState = {
  glass: DEFAULT_GLASS,
  day: false,
  zoom: 1,
  shares: { almaty: 10, astana: 25, shymkent: 50 },
};

let state: SceneState | null = null;
const listeners = new Set<() => void>();

function loadGlass(): GlassSettings {
  const glass = { ...DEFAULT_GLASS };
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, unknown>;
    for (const key of Object.keys(glass) as (keyof GlassSettings)[]) {
      const value = saved[key];
      if (key === 'tintColor') {
        if (typeof value === 'string' && /^(#[0-9a-f]{6})?$/i.test(value)) glass.tintColor = value;
      } else if (typeof value === 'number' && Number.isFinite(value)) {
        glass[key] = value;
      }
    }
  } catch {
    // Повреждённые или недоступные настройки: остаёмся на значениях по умолчанию.
  }
  return glass;
}

export function getScene(): SceneState {
  if (!state) state = { ...SERVER_STATE, glass: loadGlass() };
  return state;
}

export function setScene(patch: Partial<SceneState>) {
  state = { ...getScene(), ...patch };
  if (patch.glass) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(patch.glass));
    } catch {
      // Хранилище может быть отключено: настройки проживут до перезагрузки.
    }
  }
  listeners.forEach((notify) => notify());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useScene(): SceneState {
  return useSyncExternalStore(subscribe, getScene, () => SERVER_STATE);
}
