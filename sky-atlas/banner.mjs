import {calculate, eventKeys, local, lunar, phaseName, possibleInstants, zones} from './astronomy.mjs';
import {chartGeometry, num, phaseSymbol, txt, mono, center} from './geometry.mjs';
import {lunarWordmarkPath, wordmarkMarkup} from './wordmark.mjs';
import {updateLunarFavicon} from './favicon.mjs';

const phaseGlyphs = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous',
  'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
const radius = 10;
const dateOffsets = Array.from({length: radius * 2 + 1}, (_, index) => index - radius);
const daySpacing = 41;
const hourTop = 16;
const hourHeight = 116;
const hourBottom = hourTop + hourHeight;

export function startBanner() {
  const el = id => document.getElementById(id);
  const chart = el('chart-data');
  const wordmark = el('banner-heading').querySelector('.wordmark');
  wordmark.innerHTML = wordmarkMarkup(75, 135);
  const wordmarkPhase = wordmark.querySelector('.wordmark-phase');
  const message = el('banner-message');
  const monthly = new Map();
  let location;
  let renderedMinute, renderedZone;

  function zoneForDevice() {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return zones.includes(zone) ? zone : 'UTC';
  }

  function traces(dates, nowPhase, zone) {
    const needed = new Set(dates.map(date => date.format('YYYY-MM')));
    for (const month of monthly.keys()) if (!needed.has(month)) monthly.delete(month);
    const days = dates.map((date, index) => {
      const month = date.format('YYYY-MM');
      if (!monthly.has(month)) {
        monthly.set(month, calculate({...location, zone, date: month+'-15', time: '12:00', occurrence: 0}));
      }
      const day = index + 1;
      const source = monthly.get(month).days[date.date() - 1];
      const events = Object.fromEntries(eventKeys.map(key => [key,
        key.startsWith('moon') ? source.events[key].map(event => ({...event, day})) : []]));
      return {day, noon: source.noon, events};
    });
    const report = monthly.values().next().value;
    const birth = {...report.birth, ...nowPhase, day: radius + 1};
    const layer = chartGeometry({...report, days, birth, phases: []}).layers.traces;
    const dayScale = daySpacing * (days.length - 1) / 549;
    const hourScale = hourHeight / 275;
    return `<g class="atlas-traces" transform="matrix(0 ${hourScale} ${dayScale} 0 ${-414.5 * dayScale} ${hourTop - 62 * hourScale})">${layer}</g>`;
  }

  function refresh(force = false) {
    const time = Date.now();
    const minute = Math.floor(time / 60000);
    const zone = location?.zone ?? zoneForDevice();
    const renderKey = zone + ':' + minute;
    if (!force && renderedMinute === renderKey) return;
    if (zone !== renderedZone) monthly.clear();
    const today = local(minute * 60000, zone);
    const nowPhase = lunar(today.valueOf());
    wordmarkPhase.setAttribute('d', lunarWordmarkPath(nowPhase.lit, nowPhase.angle));
    updateLunarFavicon(nowPhase.lit, nowPhase.angle);
    const dates = dateOffsets.map(offset => today.clone().add(offset, 'day'));
    const markers = dates.map((date, index) => {
      const offset = dateOffsets[index];
      const x = daySpacing * offset;
      const noon = possibleInstants(date.format('YYYY-MM-DD'), '12:00', zone)[0];
      const phase = offset === 0 ? nowPhase : noon === undefined ? null : lunar(noon);
      return `<path class="atlas-day-rule" d="M${x} ${hourTop}V${hourBottom}" stroke="#aeb7bd" stroke-width=".8"/>` +
        (phase ? `<g class="banner-phase${offset === 0 ? ' is-current' : ''}">${phaseSymbol(x, 161, offset === 0 ? 9 : 6.8, phase.lit, phase.angle)}</g>` : '') +
        txt(x, 181, date.format('DD MMM').toUpperCase(), 11, `${mono} ${center} class="chart-date" fill="#485663"`);
    }).join('');
    const nowY = num(hourTop + (today.hour() * 60 + today.minute()) * hourHeight / 1440);
    let lines = '';
    if (location) {
      try { lines = traces(dates, nowPhase, zone); }
      catch {
        message.textContent = 'Rise and set times are unavailable for this location.';
      }
    }
    chart.innerHTML = markers + lines + `<g id="chart-now" fill="#45647a">
      <path class="atlas-day-rule" d="M0 ${hourTop}V${hourBottom}" stroke="#45647a" stroke-width="1.25"/>
      <circle cy="${nowY}" r="3.5" stroke="white" stroke-width="1"/>
    </g>` + txt(0, 145, 'NOW · '+today.format('HH:mm'), 10, `${mono} ${center} class="chart-now-label" font-weight="bold"`);
    chart.querySelectorAll('[data-trace]').forEach(trace => trace.setAttribute('vector-effect','non-scaling-stroke'));
    el('banner-legend').hidden = !lines;
    el('clock').dateTime = today.format();
    el('clock').textContent = 'NOW · ' + today.format('DD MMM YYYY · HH:mm z').toUpperCase();
    const phase = phaseName(nowPhase.angle);
    el('phase-symbol').textContent = String.fromCodePoint(0x1F311 + phaseGlyphs.indexOf(phase)) + '\uFE0E';
    el('phase').textContent = phase+' · '+nowPhase.lit.toFixed(1)+'% illuminated';
    renderedMinute = renderKey;
    renderedZone = zone;
  }

  function setLocation(next) {
    if (!next && !location) return;
    location = next;
    monthly.clear();
    el('banner-place').textContent = next?.place ?? 'Choose an event location';
    message.textContent = '';
    refresh(true);
  }

  function refreshOnMinute() {
    refresh();
    setTimeout(refreshOnMinute, 60000 - Date.now() % 60000);
  }
  refreshOnMinute();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
  return setLocation;
}
