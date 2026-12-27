'use client';

import { Minus, Moon, Plus, SlidersHorizontal, Sun } from 'lucide-react';
import Link from 'next/link';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { useState } from 'react';

import { ASSET_VIEWS, type AssetView } from '@/components/scene/assets';
import { GlassPanel } from '@/components/scene/GlassPanel';
import { SceneCanvas } from '@/components/scene/SceneCanvas';
import { setScene, useScene } from '@/components/scene/store';
import { ASSETS } from '@/lib/portfolio';
import '@/components/scene/scene.css';

const STATS = [
  { value: '$2.4M', label: 'Всего заблокировано (TVL)' },
  { value: '3', label: 'Активных объекта' },
  { value: '847', label: 'Инвесторов' },
];

const usd = (value: number) => `$${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

function AssetCard({ view }: { view: AssetView }) {
  const { shares, zoom } = useScene();
  const asset = ASSETS[view.id];
  const share = shares[view.id];
  const cost = share * asset.tokenPriceUsd;

  return (
    <article className="glass w-full max-w-md p-6 md:p-8 cursor-default">
      <div className="flex justify-between items-center mb-3">
        <span className="text-sm font-medium" style={{ color: 'var(--accent)' }}>{view.kind}</span>
        <div className="flex">
          <button type="button" className="icon-button" aria-label="Отдалить здание" disabled={zoom <= 0.7} onClick={() => setScene({ zoom: Math.max(0.7, zoom - 0.2) })}><Minus size={18} /></button>
          <button type="button" className="icon-button" aria-label="Приблизить здание" disabled={zoom >= 1.7} onClick={() => setScene({ zoom: Math.min(1.7, zoom + 0.2) })}><Plus size={18} /></button>
        </div>
      </div>
      <h2 className="text-2xl md:text-3xl font-bold leading-tight">{asset.name}</h2>
      <p className="mt-1" style={{ color: 'var(--ink-soft)' }}>{view.details}</p>

      <div className="mt-5 flex justify-between items-baseline">
        <span className="font-bold text-xl">{asset.aprPercent}% годовых</span>
        <span className="font-semibold">{view.priceLabel}</span>
      </div>
      <div className="mt-3 h-2 rounded-full overflow-hidden flex" style={{ background: 'var(--track)' }}>
        <div style={{ width: `${view.sold / 10}%`, background: view.accent }} />
        <div style={{ width: `${share / 10}%`, background: '#ffc53d' }} />
      </div>
      <div className="mt-2 flex justify-between text-sm" style={{ color: 'var(--ink-soft)' }}>
        <span>{view.sold}/1000 токенов</span>
        <span>{view.sold / 10}%</span>
      </div>

      <label className="block mt-5 pt-5" style={{ borderTop: '1px solid var(--line)' }}>
        <span className="flex justify-between text-sm mb-1">
          <span>Примерить долю</span>
          <span className="font-semibold tabular-nums">{share} ток. · {usd(cost)}</span>
        </span>
        <input
          type="range"
          className="range"
          style={{ '--range': '#ffc53d' } as React.CSSProperties}
          min={1}
          max={1000 - view.sold}
          value={share}
          onChange={(e) => setScene({ shares: { ...shares, [view.id]: Number(e.target.value) } })}
        />
        <span className="block text-sm" style={{ color: 'var(--ink-soft)' }}>
          {share / 10}% здания, около {usd((cost * asset.aprPercent) / 1200)} в месяц
        </span>
      </label>
      <Link href={view.href} className="cta mt-5">Купить долю</Link>
    </article>
  );
}

export default function Home() {
  const { day } = useScene();
  const [panelOpen, setPanelOpen] = useState(false);

  return (
    <div className="scene-root" data-scene data-day={day}>
      <SceneCanvas />

      <nav className="glass absolute z-50 top-4 left-4 right-4 md:left-8 md:right-8 h-16 px-3 md:px-5 flex items-center justify-between" data-shape="pill">
        <span className="text-lg md:text-xl font-bold pl-2">SolEstate</span>
        <div className="flex items-center gap-1 md:gap-3">
          <Link href="/dashboard" className="icon-button">Портфель</Link>
          <button type="button" className="icon-button" aria-label={day ? 'Включить ночь' : 'Включить день'} onClick={() => setScene({ day: !day })}>
            {day ? <Moon size={18} /> : <Sun size={18} />}
          </button>
          <button type="button" className="icon-button" aria-label="Настройки стекла" aria-expanded={panelOpen} aria-controls="glass-panel" onClick={() => setPanelOpen(!panelOpen)}>
            <SlidersHorizontal size={18} />
            <span className="hidden lg:inline">Стекло</span>
          </button>
          <div className="hidden sm:block"><WalletMultiButton /></div>
        </div>
      </nav>

      <main className="scene-scroller" data-scroller tabIndex={0}>
        <section data-stage className="min-h-full max-w-7xl mx-auto px-5 md:px-10 pt-32 pb-8 flex flex-col justify-between gap-12">
          <div className="max-w-xl md:mt-[6vh]">
            <h1 className="scene-title text-4xl md:text-6xl font-bold leading-[1.08] tracking-tight">
              Инвестируй в&nbsp;недвижимость от&nbsp;$50
            </h1>
            <p className="scene-title mt-5 text-lg md:text-xl leading-relaxed max-w-lg">
              Покупай доли реальных объектов в виде токенов на Solana. Получай доход от аренды автоматически.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/asset" className="cta">Начать инвестировать</Link>
              <Link href="/dashboard" className="glass font-bold px-7 py-3.5" data-shape="pill">Мой портфель</Link>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 md:gap-5 md:max-w-3xl">
            {STATS.map(({ value, label }) => (
              <div key={label} className="glass p-3 md:p-5">
                <div className="text-xl md:text-3xl font-bold">{value}</div>
                <div className="mt-1 text-xs md:text-sm" style={{ color: 'var(--ink-soft)' }}>{label}</div>
              </div>
            ))}
          </div>
        </section>

        {ASSET_VIEWS.map((view, index) => (
          <section
            key={view.id}
            data-stage
            className={`min-h-[150vh] max-w-7xl mx-auto px-5 md:px-10 pt-28 flex items-end pb-6 md:items-center md:pb-0 ${index % 2 ? 'md:justify-end' : ''}`}
          >
            <AssetCard view={view} />
          </section>
        ))}
      </main>

      {panelOpen && <GlassPanel onClose={() => setPanelOpen(false)} />}
    </div>
  );
}
