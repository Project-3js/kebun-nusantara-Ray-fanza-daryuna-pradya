import * as THREE from 'three';
import { SEASON_NAMES, type SeasonId } from '../config/seasons';
import { onLanguageChange, t } from '../i18n/i18n';

const FONT_FAMILY = '"Plus Jakarta Sans Variable", "Plus Jakarta Sans", system-ui, sans-serif';

/**
 * The wall calendar in the farmhouse (v1.5): a red-topped village calendar showing the
 * season and its day, redrawn when the day or the language changes. Null where there is no
 * document (unit tests).
 */
export interface WallCalendar {
  texture: THREE.CanvasTexture;
  show(season: SeasonId, day: number, days: number): void;
}

export function wallCalendar(): WallCalendar | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 224;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  let state: { season: SeasonId; day: number; days: number } = { season: 'rainy', day: 1, days: 10 };

  const draw = (): void => {
    const { season, day, days } = state;
    ctx.fillStyle = '#fbf6ea';
    ctx.fillRect(0, 0, 192, 224);
    // The red band at the top with the season's name, as on calendars from the warung.
    ctx.fillStyle = '#c7442e';
    ctx.fillRect(0, 0, 192, 52);
    ctx.fillStyle = '#fff7e3';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = 26;
    const name = t(SEASON_NAMES[season]);
    do {
      ctx.font = `800 ${size}px ${FONT_FAMILY}`;
      size -= 1;
    } while (ctx.measureText(name).width > 176 && size > 12);
    ctx.fillText(name, 96, 27);
    // A drop of rain or a sun.
    ctx.save();
    ctx.translate(96, 88);
    if (season === 'rainy') {
      ctx.fillStyle = '#3f7fbf';
      ctx.beginPath();
      ctx.moveTo(0, -20);
      ctx.bezierCurveTo(14, -2, 14, 16, 0, 16);
      ctx.bezierCurveTo(-14, 16, -14, -2, 0, -20);
      ctx.fill();
    } else {
      ctx.fillStyle = '#e8a33a';
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e8a33a';
      ctx.lineWidth = 4;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 15, Math.sin(a) * 15);
        ctx.lineTo(Math.cos(a) * 21, Math.sin(a) * 21);
        ctx.stroke();
      }
    }
    ctx.restore();
    // The big day number and what it is out of.
    ctx.fillStyle = '#2b2118';
    ctx.font = `800 64px ${FONT_FAMILY}`;
    ctx.fillText(String(day), 96, 158);
    ctx.fillStyle = '#6b5a48';
    ctx.font = `600 18px ${FONT_FAMILY}`;
    ctx.fillText(t('day {day} of {days}', { day, days }), 96, 204);
    texture.needsUpdate = true;
  };

  draw();
  void document.fonts?.load(`800 48px ${FONT_FAMILY}`).then(draw, () => undefined);
  onLanguageChange(draw);
  return {
    texture,
    show(season, day, days) {
      if (season === state.season && day === state.day && days === state.days) return;
      state = { season, day, days };
      draw();
    },
  };
}
