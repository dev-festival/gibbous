import {createTerrain, projectLatitude, unprojectLatitude} from './terrain-map.mjs';
import world from './world.svg?url';

const worldWidth = 360;
const worldHeight = 360;
const minZoom = 1;
const maxZoom = 32768;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function mapSurface(host, id) {
  const frame = document.createElement('div');
  frame.className = 'map-viewport';
  host.append(frame);
  frame.innerHTML = `<svg class="map-surface">
    <defs>
      <pattern id="${id}-grid" patternUnits="userSpaceOnUse">
        <path fill="none" stroke="#777" stroke-opacity=".42" vector-effect="non-scaling-stroke" stroke-width="1"/>
      </pattern>
    </defs>
    <image class="coastline-fallback" href="${world}" width="${worldWidth}" height="${worldHeight}"/>
    <rect width="${worldWidth}" height="${worldHeight}" fill="url(#${id}-grid)"/>
    <circle hidden fill="#151515" stroke="white" stroke-width="1.5" vector-effect="non-scaling-stroke"/>
  </svg>`;
  const svg = frame.querySelector('svg');
  const terrain = createTerrain(frame, svg);

  function render(x, y, width, height, units, pin) {
    terrain.render(x, y, width, height, units);
    svg.setAttribute('viewBox', [x, y, width, height].join(' '));
    const spacing = [.001, .002, .005, .01, .02, .05, .1, .2, .5, 1, 2, 5, 10, 20, 30, 60].find(step => step >= units * 36) ?? 60;
    const grid = svg.querySelector('pattern');
    grid.setAttribute('width', spacing);
    grid.setAttribute('height', spacing);
    grid.firstElementChild.setAttribute('d', `M0 ${spacing}V0H${spacing}`);
    const marker = svg.querySelector('circle');
    marker.toggleAttribute('hidden', !pin);
    if (pin) {
      marker.setAttribute('cx', pin.x);
      marker.setAttribute('cy', pin.y);
      marker.setAttribute('r', 4.5 * units);
    }
  }
  return {svg, render, features: terrain.features};
}

export function cityMap(eventHost, backgroundHost, onChoose, onMove) {
  let zoom = 1024, centerX = 180, centerY = 180, pin, mapRevision=0;
  const eventPortal = portal(eventHost);
  const background = mapSurface(backgroundHost, backgroundHost.id);

  function draw() {
    const eventRect = eventPortal.svg.getBoundingClientRect();
    const backdropRect = background.svg.getBoundingClientRect();
    const {width, height} = eventRect;
    const units = worldWidth / zoom / width;
    if (width && height) {
      eventPortal.render(centerX - width * units / 2, centerY - height * units / 2,
        width * units, height * units, units, pin);
      eventPortal.out.disabled = zoom === minZoom;
      eventPortal.into.disabled = zoom === maxZoom;
    }
    if (eventRect.width && backdropRect.width && backdropRect.height) {
      // Keep the backdrop centered on the location finder's geographic view.
      background.render(centerX - backdropRect.width * units / 2,
        centerY - backdropRect.height * units / 2,
        backdropRect.width * units, backdropRect.height * units, units, pin);
    }
  }

  function pan(dx, dy, units) {
    centerX = clamp(centerX + dx * units, 0, worldWidth);
    centerY = clamp(centerY + dy * units, 0, worldHeight);
    mapRevision++;
    draw();
    onMove(centerCoordinates());
    eventHost.dispatchEvent(new Event('mapframechange'));
  }

  function centerCoordinates(){
    return {lat:unprojectLatitude(centerY),lng:centerX-180};
  }

  function zoomTo(value, svg, anchor) {
    const next = clamp(value, minZoom, maxZoom);
    if (next === zoom) return;
    if (anchor) pan(anchor.x - svg.clientWidth / 2, anchor.y - svg.clientHeight / 2,
      worldWidth / svg.clientWidth * (1 / zoom - 1 / next));
    zoom = next;
    mapRevision++;
    draw();
    eventHost.dispatchEvent(new Event('mapframechange'));
  }

  function selectPoint(point) {
    if (point.x < 0 || point.x > worldWidth || point.y < 0 || point.y > worldHeight) return;
    onChoose(unprojectLatitude(point.y), point.x - 180);
  }

  function portal(host) {
    host.classList.add('city-map');
    const surface = mapSurface(host, host.id);
    const {svg} = surface;
    svg.setAttribute('tabindex', '0');
    svg.setAttribute('aria-label', 'Location map. Use arrow keys to pan, plus or minus to zoom, or Enter to drop a pin at the center.');
    host.insertAdjacentHTML('beforeend', `<div class="map-tools"><span>Drag to pan · Tap to drop a pin</span>
      <button type="button" aria-label="Zoom out">−</button>
      <button type="button" aria-label="Zoom in">+</button></div>`);
    const [out, into] = host.querySelectorAll('button');
    out.onclick = () => zoomTo(zoom / 2, svg);
    into.onclick = () => zoomTo(zoom * 2, svg);

    let drag;
    svg.onpointerdown = event => {
      if (event.button !== 0 || drag) return;
      svg.setPointerCapture(event.pointerId);
      drag = {id: event.pointerId, x: event.clientX, y: event.clientY, moved: false};
    };
    svg.onpointermove = event => {
      if (drag?.id !== event.pointerId) return;
      const dx = drag.x - event.clientX, dy = drag.y - event.clientY;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      drag = {id: event.pointerId, x: event.clientX, y: event.clientY, moved: true};
      svg.classList.add('dragging');
      pan(dx, dy, worldWidth / zoom / svg.clientWidth);
    };
    svg.onpointerup = event => {
      if (drag?.id !== event.pointerId) return;
      const moved = drag.moved;
      drag = undefined;
      svg.classList.remove('dragging');
      if (!moved) selectPoint(new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse()));
    };
    svg.onlostpointercapture = () => {
      drag = undefined;
      svg.classList.remove('dragging');
    };
    svg.addEventListener('wheel', event => {
      if (event.ctrlKey) return;
      event.preventDefault();
      const rect = svg.getBoundingClientRect();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1);
      zoomTo(zoom * Math.exp(-delta / 400), svg, {x: event.clientX - rect.left, y: event.clientY - rect.top});
    }, {passive: false});
    svg.onkeydown = event => {
      const offsets = {ArrowLeft: [-36, 0], ArrowRight: [36, 0], ArrowUp: [0, -36], ArrowDown: [0, 36]};
      if (Object.hasOwn(offsets, event.key)) pan(...offsets[event.key], worldWidth / zoom / svg.clientWidth);
      else if (event.key === '+' || event.key === '=') zoomTo(zoom * 2, svg);
      else if (event.key === '-') zoomTo(zoom / 2, svg);
      else if (event.key === 'Enter') selectPoint({x: centerX, y: centerY});
      else return;
      event.preventDefault();
    };
    return {...surface, out, into};
  }

  const observer = new ResizeObserver(draw);
  for (const view of [eventPortal, background]) observer.observe(view.svg);
  function markEvent(lat, lon, recenter = true) {
    if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      const x = 180 + lon, y = projectLatitude(lat);
      if (recenter && (centerX!==x || centerY!==y)) {
        centerX = x;
        centerY = y;
        mapRevision++;
      }
      if(pin?.x!==x || pin?.y!==y)mapRevision++;
      pin = {x, y};
    } else {
      if(pin)mapRevision++;
      pin = undefined;
    }
    draw();
  }
  function recenterPin(){
    if(!pin)return;
    if(centerX!==pin.x || centerY!==pin.y){
      centerX=pin.x;centerY=pin.y;
      mapRevision++;
      draw();
      eventHost.dispatchEvent(new Event('mapframechange'));
    }
    onMove(centerCoordinates());
  }
  async function printView(input) {
    if (!pin || pin.x !== 180 + input.lon || pin.y !== projectLatitude(input.lat))
      throw Error('Generate the report for the selected location first.');
    const {x,y,width,height} = eventPortal.svg.viewBox.baseVal;
    if (!width || !height || pin.x < x || pin.y < y || pin.x > x+width || pin.y > y+height)
      throw Error('Pan the Event Location map to include the pin before downloading.');
    const selectedPin=pin, selectedRevision=mapRevision;
    const spacing=Number(eventPortal.svg.querySelector('pattern').getAttribute('width'));
    const features=await eventPortal.features();
    // Keep the generated frame if the live map moves before its tiles finish.
    // Coastline artwork remains available for that original frame.
    const unchanged=mapRevision===selectedRevision;
    return {x,y,width,height,pin:{...selectedPin},spacing,
      features:unchanged?features:null,lat:input.lat,lon:input.lon};
  }
  return {markEvent, printView, recenterPin};
}
