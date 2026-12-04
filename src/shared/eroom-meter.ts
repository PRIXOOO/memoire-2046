import { initNavKeys } from './nav-keys';

export interface EroomStats {
  totalBytes: number;
  decodedBytes: number;
  budgetBytes: number;
  ratio: number;
  level: 'ok' | 'warn' | 'over';
}

export type ChoiceVal = 'ai' | 'sober';
export interface StoryState {
  c26?: ChoiceVal;
  c34?: ChoiceVal;
  c36?: ChoiceVal;
  profile: string;
  epilogue: string;
}

const DEFAULT_BUDGET = 16 * 1024;
const STEP_HREF = { hall: 'index.html', artefact: 'salle-artefact.html', p2p: 'transmission.html' } as const;
const PREV_PAGE: Record<string, string> = { 'salle-artefact.html': 'index.html', 'transmission.html': 'salle-artefact.html' };
const LAZY_RE = /\/(main-[\w-]+|reef-[\w-]+|index\.mjs|uqr|src\/p2p\/|src\/artefact\/reef)/i;
export type StepId = keyof typeof STEP_HREF;

export function measureEroom(budgetBytes = DEFAULT_BUDGET): EroomStats {
  let total = new TextEncoder().encode(document.documentElement.outerHTML).length;
  let decoded = total;

  if (typeof performance !== 'undefined' && performance.getEntriesByType) {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const navSize = nav ? (nav.encodedBodySize || nav.transferSize) : 0;
    if (navSize > 0) total = navSize;
    if (nav && nav.decodedBodySize > 0) decoded = nav.decodedBodySize;

    const cutoff = nav && nav.loadEventEnd > 0 ? nav.loadEventEnd + 80 : Infinity;
    for (const r of performance.getEntriesByType('resource') as PerformanceResourceTiming[]) {
      if (r.startTime > cutoff || LAZY_RE.test(r.name)) continue;
      total += r.encodedBodySize || r.transferSize || 0;
      decoded += r.decodedBodySize || 0;
    }
  }

  const ratio = total / budgetBytes;
  const level = ratio > 1 ? 'over' : ratio > 0.9 ? 'warn' : 'ok';
  return { totalBytes: total, decodedBytes: decoded, budgetBytes, ratio, level };
}

const readSteps = () => {
  try { return new Set((localStorage.getItem('m2046') || '').split(',').filter(Boolean)); }
  catch { return new Set<string>(); }
};

export function syncSteps(): void {
  const done = readSteps();
  document.querySelectorAll<HTMLAnchorElement>('.steps a').forEach(a => {
    const h = a.getAttribute('href') || '';
    for (const [k, f] of Object.entries(STEP_HREF)) if (h.endsWith(f) && done.has(k)) a.dataset.done = '1';
  });
}

export function markStep(step: StepId): void {
  const done = readSteps();
  if (!done.has(step)) {
    done.add(step);
    try { localStorage.setItem('m2046', [...done].join(',')); } catch {}
  }
  syncSteps();
}

export function setCalm(calm: boolean): void {
  try { localStorage.setItem('m2046_calm', calm ? '1' : '0'); } catch {}
}

export function isCalm(): boolean {
  try { return localStorage.getItem('m2046_calm') === '1'; } catch { return false; }
}

export function saveStory(story: StoryState): void {
  try { localStorage.setItem('m2046_story', JSON.stringify(story)); } catch {}
}

export function readStory(): StoryState | null {
  try {
    const d = JSON.parse(localStorage.getItem('m2046_story') || 'null') as Partial<StoryState> | null;
    return typeof d?.profile === 'string' && typeof d?.epilogue === 'string' ? (d as StoryState) : null;
  } catch { return null; }
}

let meterEl: HTMLElement | null = null;
let frozenKo = '';

export function markLazyModule(tag = '+P2P'): void {
  if (!meterEl || !frozenKo) return;
  const sp = meterEl.querySelector('span');
  if (sp && !sp.textContent?.includes(tag)) sp.textContent = `${frozenKo} ${tag}`;
}

export function initEroomMeter(
  targetOrBudget?: HTMLElement | string | number,
  budgetBytes = DEFAULT_BUDGET,
): () => void {
  const budget = typeof targetOrBudget === 'number' ? targetOrBudget : budgetBytes;
  let el = typeof targetOrBudget === 'string'
    ? document.querySelector<HTMLElement>(targetOrBudget)
    : targetOrBudget instanceof HTMLElement
      ? targetOrBudget
      : document.getElementById('eroom-meter');

  if (!el) {
    el = document.createElement('aside');
    el.id = 'eroom-meter';
    document.body.appendChild(el);
  }
  meterEl = el;
  el.classList.add('eroom');
  el.setAttribute('role', 'status');
  el.setAttribute('aria-label', 'Poids EROOM de la page');

  const page = location.pathname.split('/').pop() || 'index.html';
  let frozen = false;
  const render = (freeze = false) => {
    if (frozen) return;
    const stats = measureEroom(budget);
    let lvl = stats.level;
    try {
      const prevKey = PREV_PAGE[page];
      if (prevKey) {
        const prev = JSON.parse(sessionStorage.getItem(`eroom:${prevKey}`) || 'null');
        if (prev?.transferBytes > 0) lvl = stats.totalBytes < prev.transferBytes ? 'ok' : 'over';
      }
      sessionStorage.setItem(`eroom:${page}`, JSON.stringify({ page, transferBytes: stats.totalBytes, decodedBytes: stats.decodedBytes }));
    } catch {}
    frozenKo = `${(stats.totalBytes / 1024).toFixed(2)} Ko`;
    el!.dataset.lvl = lvl;
    el!.innerHTML = `<i aria-hidden="true"></i><span>${frozenKo}</span>`;
    if (freeze) frozen = true;
  };

  render(false);
  syncSteps();
  initNavKeys();
  const snap = () => setTimeout(() => render(true), 60);
  if (document.readyState === 'complete') snap();
  else addEventListener('load', snap, { once: true });
  return () => { frozen = true; };
}

export default initEroomMeter;
