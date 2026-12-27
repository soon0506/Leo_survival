/**
 * 가벼운 하단 토스트 알림 유틸리티
 */

let layer = null;

function ensureLayer() {
  if (layer && layer.isConnected) return layer;
  layer = document.createElement('div');
  layer.className = 'toast-layer';
  layer.setAttribute('aria-live', 'polite');
  document.body.appendChild(layer);
  return layer;
}

export function showToast(message, tone = 'default', duration = 2600) {
  const host = ensureLayer();
  const el = document.createElement('div');
  el.className = `toast${tone !== 'default' ? ` toast-${tone}` : ''}`;
  el.textContent = message;
  host.appendChild(el);
  while (host.children.length > 2) {
    host.firstElementChild.remove();
  }
  window.setTimeout(() => {
    el.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    window.setTimeout(() => el.remove(), 220);
  }, duration);
}
