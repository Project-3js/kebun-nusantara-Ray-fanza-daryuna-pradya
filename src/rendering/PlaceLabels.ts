import * as THREE from 'three';

/**
 * Names floating over the farm's places (v1.8), drawn as plain HTML over the canvas: crisp
 * text at any resolution and nothing added to the 3D scene. Positions are written straight
 * to each element's transform every frame; React is not involved.
 */

export interface LabelPlace {
  id: string;
  name: string;
  x: number;
  /** World height of the label's foot. */
  y: number;
  z: number;
  /** Shown greyed, with a note: a gate not yet open, a building not yet built. */
  muted: boolean;
}

export interface LabelShow {
  id: string;
  opacity: number;
  distance: number;
}

interface LabelEl {
  el: HTMLDivElement;
  arrow: HTMLSpanElement;
  arrowText: string;
  name: HTMLSpanElement;
  far: HTMLSpanElement;
  place: LabelPlace;
  shown: boolean;
  text: string;
  farText: string;
  cls: string;
  transform: string;
  opacity: string;
}

/** Roughly how wide a label is, for keeping two from sitting on each other (CSS pixels). */
export function labelWidth(text: string): number {
  return 22 + text.length * 7.4;
}
export const LABEL_HEIGHT = 26;

export type ScreenEdge = 'top' | 'bottom' | 'left' | 'right';
const ARROWS: Readonly<Record<ScreenEdge, string>> = { top: '↑', bottom: '↓', left: '←', right: '→' };
/** Room kept clear for the top bar and the toolbar (CSS pixels). */
const EDGE_MARGIN = { top: 74, bottom: 104, side: 10 } as const;

/**
 * Where a lit label goes when its place is off the screen (or behind the camera): on the edge
 * nearest to it, so it still shows the way. `x`, `y` are the projected foot of the label.
 */
export function clampToScreen(x: number, y: number, behind: boolean, w: number, width: number, height: number): { x: number; y: number; edge: ScreenEdge | null } {
  const minX = EDGE_MARGIN.side + w / 2;
  const maxX = width - EDGE_MARGIN.side - w / 2;
  const minY = EDGE_MARGIN.top + LABEL_HEIGHT;
  const maxY = height - EDGE_MARGIN.bottom;
  // Behind the camera the projection flips: mirrored, it points the way to turn; it goes to the bottom.
  const px = behind ? width - x : x;
  const py = behind ? Math.max(y, maxY + 1, height - y) : y;
  let edge: ScreenEdge | null = null;
  if (py < minY) edge = 'top';
  else if (py > maxY) edge = 'bottom';
  else if (px < minX) edge = 'left';
  else if (px > maxX) edge = 'right';
  return { x: Math.min(maxX, Math.max(minX, px)), y: Math.min(maxY, Math.max(minY, py)), edge };
}

/** A screen rectangle (CSS pixels, y down). */
export interface ScreenBox {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/**
 * Where each label goes on the screen, nearest first: a label that would cover a nearer one
 * moves up above it (twice at most), or stays hidden. `keepClear` (v1.9: the farmer) is never
 * covered: a label there moves up above it too. `covered` (v1.9: the cards and buttons over the
 * game) hides a label that would sit under one, so no name is ever cut in half; a `keep` label
 * (the one the Guide lights) steps below the card instead, once. Pure, for tests.
 */
export function layoutLabels(items: ReadonlyArray<{ id: string; x: number; y: number; w: number; keep?: boolean }>, keepClear: readonly ScreenBox[] = [], covered: readonly ScreenBox[] = []): Map<string, number> {
  const placed: ScreenBox[] = [...keepClear];
  const out = new Map<string, number>();
  const overlaps = (a: ScreenBox, b: ScreenBox): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  for (const it of items) {
    let y = it.y;
    let stepped = false;
    for (let tries = 0; tries < 3; tries++) {
      const box = { x0: it.x - it.w / 2, x1: it.x + it.w / 2, y0: y - LABEL_HEIGHT, y1: y };
      const under = stepped ? undefined : covered.find((c) => overlaps(box, c));
      if (under) {
        if (!it.keep) break;
        stepped = true;
        y = under.y1 + LABEL_HEIGHT + 3;
        tries--;
        continue;
      }
      const hit = placed.find((p) => overlaps(box, p));
      if (!hit) {
        placed.push(box);
        out.set(it.id, y);
        break;
      }
      y = hit.y0 - 3;
    }
  }
  return out;
}

export class PlaceLabels {
  readonly root: HTMLDivElement;
  private readonly labels = new Map<string, LabelEl>();
  private readonly v = new THREE.Vector3();
  private visible = true;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'place-labels';
    this.root.setAttribute('aria-hidden', 'true');
    parent.appendChild(this.root);
  }

  /** The places to label, as they are now (names in the current language). */
  setPlaces(places: readonly LabelPlace[]): void {
    const keep = new Set(places.map((p) => p.id));
    for (const [id, l] of this.labels) {
      if (!keep.has(id)) {
        l.el.remove();
        this.labels.delete(id);
      }
    }
    for (const p of places) {
      let l = this.labels.get(p.id);
      if (!l) {
        const el = document.createElement('div');
        el.className = 'place-label';
        el.dataset.place = p.id;
        const arrow = document.createElement('span');
        arrow.className = 'place-label__arrow';
        const name = document.createElement('span');
        name.className = 'place-label__name';
        const far = document.createElement('span');
        far.className = 'place-label__far';
        el.append(arrow, name, far);
        el.style.display = 'none';
        this.root.appendChild(el);
        l = { el, arrow, arrowText: '', name, far, place: p, shown: false, text: '', farText: '', cls: '', transform: '', opacity: '' };
        this.labels.set(p.id, l);
      }
      l.place = p;
      if (l.text !== p.name) {
        l.text = p.name;
        l.name.textContent = p.name;
      }
    }
  }

  /** Places the labels that show (nearest first) and hides the rest; none covers `keepClear`. */
  update(camera: THREE.Camera, width: number, height: number, show: readonly LabelShow[], highlight: string | null, keepClear: readonly ScreenBox[] = [], covered: readonly ScreenBox[] = []): void {
    if (!this.visible) {
      this.visible = true;
      this.root.hidden = false;
    }
    const wanted: Array<{ id: string; x: number; y: number; w: number; s: LabelShow; edge: ScreenEdge | null; keep?: boolean }> = [];
    let lit: (typeof wanted)[number] | null = null;
    for (const s of show) {
      const l = this.labels.get(s.id);
      if (!l) continue;
      this.v.set(l.place.x, l.place.y, l.place.z).project(camera);
      const behind = this.v.z > 1;
      let x = ((this.v.x + 1) / 2) * width;
      let y = ((1 - this.v.y) / 2) * height;
      if (s.id === highlight) {
        // A lit label always shows: off the screen, on its edge, pointing the way.
        const w = labelWidth(`→ ${l.text} · ${Math.round(s.distance)} m`);
        const c = clampToScreen(x, y, behind, w, width, height);
        lit = { id: s.id, x: c.x, y: c.y, w, s, edge: c.edge, keep: true };
        continue;
      }
      if (behind || this.v.z < -1) continue;
      const w = labelWidth(l.text);
      // Whole labels only: not cut by the screen's sides, nor under the top bar or the toolbar.
      if (x < w / 2 + 4 || x > width - w / 2 - 4 || y < 58 + LABEL_HEIGHT / 2 || y > height - 60) continue;
      x = Math.round(x);
      y = Math.round(y);
      wanted.push({ id: s.id, x, y, w, s, edge: null });
    }
    // The lit label is placed first, so the others make room for it.
    if (lit) wanted.unshift(lit);
    const at = layoutLabels(wanted, keepClear, covered);
    const on = new Set<string>();
    for (const it of wanted) {
      const y = at.get(it.id);
      const l = this.labels.get(it.id)!;
      if (y === undefined) continue;
      on.add(it.id);
      const far = it.id === highlight ? ` · ${Math.round(it.s.distance)} m` : '';
      if (far !== l.farText) {
        l.farText = far;
        l.far.textContent = far;
      }
      const arrow = it.edge ? ARROWS[it.edge] : '';
      if (arrow !== l.arrowText) {
        l.arrowText = arrow;
        l.arrow.textContent = arrow;
      }
      const cls = `place-label${l.place.muted ? ' is-muted' : ''}${it.id === highlight ? ' is-highlight' : ''}`;
      if (cls !== l.cls) {
        l.cls = cls;
        l.el.className = cls;
      }
      const transform = `translate3d(${Math.round(it.x)}px, ${Math.round(y)}px, 0) translate(-50%, -100%)`;
      if (transform !== l.transform) {
        l.transform = transform;
        l.el.style.transform = transform;
      }
      const opacity = it.s.opacity.toFixed(2);
      if (opacity !== l.opacity) {
        l.opacity = opacity;
        l.el.style.opacity = opacity;
      }
      if (!l.shown) {
        l.shown = true;
        l.el.style.display = '';
      }
    }
    for (const [id, l] of this.labels) {
      if (l.shown && !on.has(id)) {
        l.shown = false;
        l.el.style.display = 'none';
      }
    }
  }

  hide(): void {
    if (!this.visible) return;
    this.visible = false;
    this.root.hidden = true;
  }

  /** Ids of the labels on screen now (diagnostics and tests). */
  shownIds(): string[] {
    if (!this.visible) return [];
    return [...this.labels.values()].filter((l) => l.shown).map((l) => l.place.id);
  }

  dispose(): void {
    this.root.remove();
    this.labels.clear();
  }
}
