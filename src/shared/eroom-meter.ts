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
const STEPS = ['index.html', 'salle-artefact.html', 'transmission.html', 'essentiel.html'] as const;
const LAZY_RE = /\/(main-[\w-]+|reef-[\w-]+|qr-[\w-]+|index\.mjs|uqr|src\/p2p\/|src\/artefact\/reef|gifs\/)/i;
const SESSION_KEY = 'es';
const STEP_KEY = 'ei';
export type StepId = keyof typeof STEP_HREF;

const fmtKo = (b: number) => `${(b / 1024).toFixed(1)} Ko`;
const pageName = () => {
  const raw = location.pathname.split('/').pop() || 'index.html';
  return raw.endsWith('.html') ? raw : `${raw}.html`;
};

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
let pageBytes = 0;
let sessionBytes = 0;

function storedSessionBytes(): number {
  try { return Math.max(0, Number(sessionStorage.getItem(SESSION_KEY)) || 0); }
  catch { return 0; }
}

function paintMeter(lvl?: 'ok' | 'warn' | 'over'): void {
  if (!meterEl || !pageBytes) return;
  if (lvl) meterEl.dataset.lvl = lvl;
  const sp = meterEl.querySelector('span') || meterEl.appendChild(document.createElement('span'));
  sp.textContent = `${fmtKo(pageBytes)} · ${fmtKo(sessionBytes)} session`;
}

export function markLazyModule(_tag = '+P2P'): void {
  paintMeter();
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
  el.setAttribute('aria-label', 'Poids EROOM de la page et cumul de session');
  if (!el.querySelector('i')) {
    const dot = document.createElement('i');
    dot.setAttribute('aria-hidden', 'true');
    el.replaceChildren(dot, document.createElement('span'));
  }

  const page = pageName();
  const stepIdx = STEPS.indexOf(page as (typeof STEPS)[number]);
  const seen = new Set<string>();
  let obs: PerformanceObserver | null = null;
  let frozen = false;

  sessionBytes = storedSessionBytes();
  const restoreSession = (event: PageTransitionEvent) => {
    if (!event.persisted) return;
    sessionBytes = Math.max(sessionBytes, storedSessionBytes());
    paintMeter();
  };
  addEventListener('pageshow', restoreSession);

  const trackNet = (entry: PerformanceNavigationTiming | PerformanceResourceTiming | undefined) => {
    if (!entry || entry.responseEnd <= 0) return;
    const key = `${entry.entryType}|${entry.name}|${entry.startTime.toFixed(1)}`;
    if (seen.has(key)) return;
    seen.add(key);
    const net = entry.transferSize || 0;
    if (net > 0) {
      sessionBytes = Math.max(sessionBytes, storedSessionBytes()) + net;
      try { sessionStorage.setItem(SESSION_KEY, String(sessionBytes)); } catch {}
      paintMeter();
    }
  };

  const navEntry = () => performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined;

  if (typeof PerformanceObserver !== 'undefined') {
    try {
      obs = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) trackNet(entry as PerformanceResourceTiming);
      });
      obs.observe({ type: 'resource', buffered: true });
    } catch {}
  }

  const render = (freeze = false) => {
    if (frozen) return;
    const nav = navEntry();
    trackNet(nav);
    if (!obs && performance.getEntriesByType) {
      for (const r of performance.getEntriesByType('resource') as PerformanceResourceTiming[]) trackNet(r);
    }

    const stats = measureEroom(budget);
    pageBytes = stats.totalBytes;
    const cachedNav = !!nav && nav.transferSize === 0;
    let lvl: 'ok' | 'warn' | 'over' = stats.level;

    try {
      const prevStep = Number(sessionStorage.getItem(STEP_KEY) ?? '-1');
      if (stepIdx === 0) {
        // Retour sur index.html (« Recommencer le voyage ») : réinitialise la référence de parcours, conserve le cumul de session
        for (let i = 1; i < STEPS.length; i++) sessionStorage.removeItem(`e${i}`);
      } else if (stepIdx > 0) {
        const prevRef = Number(sessionStorage.getItem(`e${stepIdx - 1}`) || '0') || 0;
        if (prevRef > 0) {
          if (stats.totalBytes <= prevRef * (2 / 3)) lvl = 'ok';
          else if (stepIdx <= prevStep || cachedNav) lvl = 'ok';
          else lvl = stats.totalBytes < prevRef ? 'warn' : 'over';
        } else if (cachedNav) {
          lvl = 'ok';
        }
      }

      if (freeze && stepIdx >= 0) {
        sessionStorage.setItem(STEP_KEY, String(stepIdx));
        sessionStorage.setItem(`e${stepIdx}`, String(stats.totalBytes));
      }
    } catch {}

    paintMeter(lvl);
    if (freeze) frozen = true;
  };

  render(false);
  syncSteps();
  initNavKeys();
  const snap = () => setTimeout(() => render(true), 60);
  if (document.readyState === 'complete') snap();
  else addEventListener('load', snap, { once: true });

  return () => {
    frozen = true;
    obs?.disconnect();
    removeEventListener('pageshow', restoreSession);
  };
}

export default initEroomMeter;
