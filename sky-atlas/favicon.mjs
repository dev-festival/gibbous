import {lunarDiskPath} from './wordmark.mjs';

const disk = {cx: 32, cy: 32, rx: 21.5, ry: 21.5, insetX: 2.6, insetY: 2.6};

export function lunarFaviconSvg(lit, angle) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="6" fill="#f8f8f4"/><g fill="none" stroke="#8e9c89" stroke-width="1.4"><circle cx="32" cy="32" r="28"/><path d="M32 1v7m0 48v7M1 32h7m48 0h7"/></g><path fill="#20312d" fill-rule="evenodd" d="${lunarDiskPath(lit, angle, disk)}"/><circle cx="60" cy="32" r="2" fill="#20312d" stroke="#f8f8f4" stroke-width=".7"/></svg>`;
}

export function lunarFaviconUrl(lit, angle) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(lunarFaviconSvg(lit, angle))}`;
}

export function updateLunarFavicon(lit, angle) {
  const icon = document.getElementById('lunar-favicon');
  const url = lunarFaviconUrl(lit, angle);
  if (icon.href !== url) icon.href = url;
}
