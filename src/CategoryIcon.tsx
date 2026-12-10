import type { CategoryId } from './categories'
import type { ReactNode } from 'react'

const paths: Record<CategoryId, ReactNode> = {
  attraction: <><path d="M4 19h16" /><path d="M6 17v-5l6-6 6 6v5" /><circle cx="12" cy="9" r="2" /></>,
  restaurant: <><path d="M6 4v7" /><path d="M4 4v4a2 2 0 0 0 4 0V4" /><path d="M6 11v9" /><path d="M15 4v16" /><path d="M15 4c3 0 4 2 4 4h-4" /></>,
  shop: <><path d="M4 9h16" /><path d="M5 9v10h14V9" /><path d="M4 9l2-5h12l2 5" /><path d="M9 19v-5h6v5" /></>,
  area: <><circle cx="12" cy="12" r="8" /><path d="M12 4v16M4 12h16" /><circle cx="12" cy="12" r="2" /></>,
  bridge_structure: <><path d="M3 18h18" /><path d="M5 18V9M19 18V9" /><path d="M5 9c4 4 10 4 14 0" /><path d="M8 12v6M16 12v6" /></>,
  plaza: <><circle cx="12" cy="12" r="8" /><path d="M12 7v10M7 12h10" /></>,
  landmark: <><path d="m12 4 2.2 4.6 5 .7-3.6 3.6.9 5.1-4.5-2.4-4.5 2.4.9-5.1-3.6-3.6 5-.7z" /></>,
  other: <><path d="M5 5h14v14H5z" /><path d="M8 9h8M8 13h5" /></>,
}

export function CategoryIcon({ categoryId, size = 18, className = '' }: { categoryId: CategoryId; size?: number; className?: string }) {
  return <svg className={`category-icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[categoryId]}</svg>
}

export const getCategoryIconSvg = (categoryId: CategoryId, size = 18) => {
  const markup: Record<CategoryId, string> = {
    attraction: '<path d="M4 19h16"/><path d="M6 17v-5l6-6 6 6v5"/><circle cx="12" cy="9" r="2"/>',
    restaurant: '<path d="M6 4v7"/><path d="M4 4v4a2 2 0 0 0 4 0V4"/><path d="M6 11v9"/><path d="M15 4v16"/><path d="M15 4c3 0 4 2 4 4h-4"/>',
    shop: '<path d="M4 9h16"/><path d="M5 9v10h14V9"/><path d="M4 9l2-5h12l2 5"/><path d="M9 19v-5h6v5"/>',
    area: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16"/><circle cx="12" cy="12" r="2"/>',
    bridge_structure: '<path d="M3 18h18"/><path d="M5 18V9M19 18V9"/><path d="M5 9c4 4 10 4 14 0"/><path d="M8 12v6M16 12v6"/>',
    plaza: '<circle cx="12" cy="12" r="8"/><path d="M12 7v10M7 12h10"/>',
    landmark: '<path d="m12 4 2.2 4.6 5 .7-3.6 3.6.9 5.1-4.5-2.4-4.5 2.4.9-5.1-3.6-3.6 5-.7z"/>',
    other: '<path d="M5 5h14v14H5z"/><path d="M8 9h8M8 13h5"/>',
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${markup[categoryId]}</svg>`
}
