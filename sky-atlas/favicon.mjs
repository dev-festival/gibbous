import {lunarDiskPath} from './wordmark.mjs';

const disk = {cx: 32, cy: 32, rx: 27, ry: 27, insetX: 1.8, insetY: 1.8};

export function lunarFaviconSvg(lit, angle) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="6" fill="#f1ece2"/><circle cx="32" cy="32" r="27" fill="#d6b77e"/><path fill="#26363a" fill-rule="evenodd" d="${lunarDiskPath(lit, angle, disk)}"/></svg>`;
}

export function lunarFaviconUrl(lit, angle) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(lunarFaviconSvg(lit, angle))}`;
}

export function updateLunarFavicon(lit, angle) {
  const icon = document.getElementById('lunar-favicon');
  const url = lunarFaviconUrl(lit, angle);
  if (icon.href !== url) icon.href = url;
}
