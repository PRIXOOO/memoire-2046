import type { EroomMeasure } from './types';

export function initEroomMeter(pageName: string): void {
  const meter = document.getElementById('eroom-meter');
  if (!meter) return;

  const measurePage = () => {
    const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    if (typeof navigation?.transferSize !== 'number') return;

    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const measure: EroomMeasure = { page: pageName, transferBytes: 0, decodedBytes: 0 };
    for (const entry of [navigation, ...resources]) {
      measure.transferBytes += entry.transferSize;
      measure.decodedBytes += entry.decodedBodySize;
    }

    try {
      sessionStorage.setItem('eroom:' + pageName, JSON.stringify(measure));
    } catch {
      // La mesure reste visible lorsque le stockage est indisponible.
    }

    const ko = (bytes: number) => (bytes / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
    meter.textContent = `EROOM · ${ko(measure.transferBytes)} Ko transférés · ${ko(measure.decodedBytes)} Ko décodés`;
  };

  if (document.readyState === 'complete') measurePage();
  else window.addEventListener('load', measurePage, { once: true });
}
