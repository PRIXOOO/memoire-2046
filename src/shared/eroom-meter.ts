export interface EroomStats {
  totalBytes: number;
  budgetBytes: number;
  ratio: number;
  level: 'ok' | 'warn' | 'over';
}

const DEFAULT_BUDGET = 15 * 1024;

export function measureEroom(budgetBytes = DEFAULT_BUDGET): EroomStats {
  let total = new TextEncoder().encode(document.documentElement.outerHTML).length;

  if (typeof performance !== 'undefined' && performance.getEntriesByType) {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (nav && nav.transferSize > 0) total = nav.transferSize;

    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    for (const r of resources) {
      total += r.transferSize > 0 ? r.transferSize : r.encodedBodySize || 0;
    }
  }

  const ratio = total / budgetBytes;
  const level = ratio > 1 ? 'over' : ratio > 0.8 ? 'warn' : 'ok';
  return { totalBytes: total, budgetBytes, ratio, level };
}

function fmtKo(bytes: number): string {
  return `${(bytes / 1024).toFixed(2)} Ko`;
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
    el.setAttribute('aria-label', 'Jauge de poids EROOM');
    document.body.appendChild(el);
  }

  el.classList.add('eroom');
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');

  const render = () => {
    const { totalBytes, budgetBytes: b, level } = measureEroom(budget);
    el!.dataset.lvl = level;
    el!.innerHTML = `<i aria-hidden="true"></i><span>EROOM ${fmtKo(totalBytes)} / ${(b / 1024).toFixed(0)} Ko</span>`;
  };

  render();
  const timer = window.setInterval(render, 1500);
  window.addEventListener('load', render, { once: true });

  return () => window.clearInterval(timer);
}

export default initEroomMeter;