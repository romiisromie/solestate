import type { AssetId } from '@/lib/portfolio';

export type AssetView = {
  id: AssetId;
  href: string;
  kind: string;
  details: string;
  priceLabel: string;
  sold: number;
  accent: string;
};

export const ASSET_VIEWS: AssetView[] = [
  { id: 'almaty', href: '/asset-almaty', kind: 'Коммерческая', details: 'Бизнес-центр, 450 м²', priceLabel: '$500,000', sold: 847, accent: '#4fc3ff' },
  { id: 'astana', href: '/asset-astana', kind: 'Жилая', details: 'ЖК Нурлы Жол, 85 м²', priceLabel: '$120,000', sold: 340, accent: '#a67bff' },
  { id: 'shymkent', href: '/asset-shymkent', kind: 'Торговая', details: 'Торговая площадь, 120 м²', priceLabel: '$85,000', sold: 120, accent: '#ff9f43' },
];
