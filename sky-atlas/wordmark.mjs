// The dimensions are the Gibbous Sans Regular lowercase o in font units.
export const lunarLetterViewBox = '0 0 560 540';
const wordmarkDisk = {cx: 280, cy: 270, rx: 233, ry: 270, insetX: 43, insetY: 57};

// The open counter is the illuminated part of the inner disk. The outer
// rim stays fixed and the terminator follows the same geometry at any scale.
export function lunarDiskPath(lit, angle, {cx, cy, rx, ry, insetX, insetY}) {
  const outerTop = cy - ry, outerBottom = cy + ry;
  const disk = `M ${cx} ${outerTop} A ${rx} ${ry} 0 0 1 ${cx} ${outerBottom} A ${rx} ${ry} 0 0 1 ${cx} ${outerTop} Z`;
  const fraction = Math.max(0, Math.min(100, lit)) / 100;
  if (fraction === 0) return disk;
  const innerX = rx - insetX, innerY = ry - insetY;
  const top = cy - innerY, bottom = cy + innerY;
  const waxing = angle < 180;
  const terminator = (waxing ? 1 : -1) * (1 - 2 * fraction);
  const width = Number((Math.abs(terminator) * innerX).toFixed(5));
  const limb = `M ${cx} ${top} A ${innerX} ${innerY} 0 0 ${waxing ? 1 : 0} ${cx} ${bottom}`;
  const returnArc = width === 0
    ? `L ${cx} ${top}`
    : `A ${width} ${innerY} 0 0 ${terminator < 0 ? 1 : 0} ${cx} ${top}`;
  return `${disk} ${limb} ${returnArc} Z`;
}

export function lunarWordmarkPath(lit, angle) {
  return lunarDiskPath(lit, angle, wordmarkDisk);
}

export const wordmarkPhases = [
  {name: 'New moon', angle: 0},
  {name: 'Waxing crescent', angle: 45},
  {name: 'First quarter', angle: 90},
  {name: 'Waxing gibbous', angle: 135},
  {name: 'Full moon', angle: 180},
  {name: 'Waning gibbous', angle: 225},
  {name: 'Last quarter', angle: 270},
  {name: 'Waning crescent', angle: 315},
].map(({name, angle}) => ({name, angle, lit: 50 * (1 - Math.cos(angle * Math.PI / 180))}));

export function wordmarkMarkup(lit, angle) {
  return `Gibb<span class="wordmark-o-text">o</span><svg class="wordmark-o" aria-hidden="true" viewBox="${lunarLetterViewBox}" focusable="false"><ellipse class="wordmark-illumination" cx="280" cy="270" rx="233" ry="270"/><path class="wordmark-phase" fill="currentColor" fill-rule="evenodd" d="${lunarWordmarkPath(lit, angle)}"/></svg>us`;
}
