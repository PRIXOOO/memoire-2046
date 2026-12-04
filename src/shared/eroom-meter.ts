export interface EroomStats {
  totalBytes: number;
  decodedBytes: number;
  budgetBytes: number;
  ratio: number;
  level: 'ok' | 'warn' | 'over';
}

const DEFAULT_BUDGET = 16 * 1024;
const STEP_HREF = { hall: 'index.html', artefact: 'salle-artefact.html', p2p: 'transmission.html' } as const;
export type StepId = keyof typeof STEP_HREF;

export function measureEroom(budgetBytes = DEFAULT_BUDGET): EroomStats {
  let total = new TextEncoder().encode(document.documentElement.outerHTML).length;
  let decoded = total;

  if (typeof performance !== 'undefined' && performance.getEntriesByType) {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (nav && nav.transferSize > 0) total = nav.transferSize;
    if (nav && nav.decodedBodySize > 0) decoded = nav.decodedBodySize;

    for (const r of performance.getEntriesByType('resource') as PerformanceResourceTiming[]) {
      total += r.transferSize > 0 ? r.transferSize : r.encodedBodySize || 0;
      decoded += r.decodedBodySize || 0;
    }
  }

  const ratio = total / budgetBytes;
  const level = ratio > 1 ? 'over' : ratio > 0.85 ? 'warn' : 'ok';
  return { totalBytes: total, decodedBytes: decoded, budgetBytes, ratio, level };
}

function readSteps(): Set<string> {
  try { return new Set((localStorage.getItem('m2046') || '').split(',').filter(Boolean)); }
  catch { return new Set(); }
}

export function syncSteps(): void {
  const done = readSteps();
  document.querySelectorAll<HTMLAnchorElement>('.steps a').forEach(a => {
    const h = a.getAttribute('href') || '';
    for (const [k, f] of Object.entries(STEP_HREF)) {
      if (h.endsWith(f) && done.has(k)) a.dataset.done = '1';
    }
  });
}

export function markStep(step: StepId): void {
  const done = readSteps();
  if (!done.has(step)) {
    done.add(step);
    try { localStorage.setItem('m2046', [...done].join(',')); } catch { /* noop */ }
  }
  syncSteps();
}

export type ChoiceVal = 'ai' | 'sober';
export interface StoryState {
  c26?: ChoiceVal;
  c34?: ChoiceVal;
  c36?: ChoiceVal;
  profile: string;
  epilogue: string;
}

export function setCalm(calm: boolean): void {
  try { localStorage.setItem('m2046_calm', calm ? '1' : '0'); } catch { /* noop */ }
}

export function isCalm(): boolean {
  try { return localStorage.getItem('m2046_calm') === '1'; } catch { return false; }
}

export function saveStory(story: StoryState): void {
  try { localStorage.setItem('m2046_story', JSON.stringify(story)); } catch { /* noop */ }
}

export function readStory(): StoryState | null {
  try {
    const raw = localStorage.getItem('m2046_story');
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<StoryState>;
    if (typeof data?.profile !== 'string' || typeof data?.epilogue !== 'string') return null;
    return data as StoryState;
  } catch { return null; }
}

export function initEroomMeter(
  targetOrBudget?: HTMLElement | string | number,
  budgetBytes = DEFAULT_BUDGET,
): () => void {
  const budget = typeof targetOrBudget === 'number' ? targetOrBudget : budgetBytes;
  let el: HTMLElement | null =
    typeof targetOrBudget === 'string'
      ? document.querySelector<HTMLElement>(targetOrBudget)
      : targetOrBudget instanceof HTMLElement
        ? targetOrBudget
        : document.getElementById('eroom-meter');

  if (!el) {
    el = document.createElement('aside');
    el.id = 'eroom-meter';
    document.body.appendChild(el);
  }

  el.classList.add('eroom');
  el.setAttribute('role', 'status');
  el.setAttribute('aria-label', 'Poids EROOM de la page');

  const page = location.pathname.split('/').pop() || 'index.html';
  const render = () => {
    const { totalBytes, decodedBytes, level } = measureEroom(budget);
    el!.dataset.lvl = level;
    el!.innerHTML = `<i aria-hidden="true"></i><span>${(totalBytes / 1024).toFixed(2)} Ko</span>`;
    try {
      sessionStorage.setItem(`eroom:${page}`, JSON.stringify({ page, transferBytes: totalBytes, decodedBytes }));
    } catch { /* noop */ }
  };

  render();
  syncSteps();
  const timer = window.setInterval(render, 2000);
  window.addEventListener('load', render, { once: true });
  return () => window.clearInterval(timer);
}

export default initEroomMeter;
