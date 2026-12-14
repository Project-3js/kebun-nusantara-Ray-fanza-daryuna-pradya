import type { ReactElement } from 'react';
import { ITEM_DRAWINGS } from './itemDrawings';

/**
 * An item's picture. Items without a drawing (none in the game today; a safety net for new
 * ones) fall back to the colour dot used before v1.4.
 */
export function ItemIcon({ itemId, size = 32, className, color }: { itemId: string; size?: number; className?: string; color?: string }): ReactElement {
  const draw = ITEM_DRAWINGS[itemId];
  if (!draw) return <span className={`item-icon item-icon--dot${className ? ` ${className}` : ''}`} style={{ width: size * 0.62, height: size * 0.62, background: color ?? '#888' }} aria-hidden="true" />;
  return (
    <svg className={`item-icon${className ? ` ${className}` : ''}`} width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      {draw()}
    </svg>
  );
}
