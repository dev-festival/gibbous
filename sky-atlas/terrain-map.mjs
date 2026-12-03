import {Map as VectorMap, setWorkerUrl} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerURL from './node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

setWorkerUrl(workerURL);

const key = import.meta.env.VITE_MAPTILER_KEY;
const origin = 'https://api.maptiler.com';
const styleURL = origin + '/maps/outdoor-v4/style.json';
let styleRequest;

export const projectLatitude = lat => {
  const radians = Math.max(-85.05112878, Math.min(85.05112878, lat)) * Math.PI / 180;
  return 180 - Math.asinh(Math.tan(radians)) * 180 / Math.PI;
};
export const unprojectLatitude = y => Math.atan(Math.sinh((180 - y) * Math.PI / 180)) * 180 / Math.PI;

function authenticate(url) {
  if (!url.startsWith(origin + '/')) return url;
  const request = new URL(url);
  request.searchParams.set('key', key);
  return request.href;
}

async function atlasStyle() {
  const response = await fetch(authenticate(styleURL));
  if (!response.ok) throw new Error('MapTiler style unavailable');
  const style = await response.json();
  style.layers = style.layers.filter(layer => !/poi|street_furniture|ski|hiking|cycling|_3d/i.test(layer['source-layer'] ?? ''));
  for (const layer of style.layers) {
    if (layer.type === 'background') layer.paint = {...layer.paint, 'background-color': '#f5f2eb'};
    if (layer.type === 'line' && layer['source-layer'] === 'contour') {
      layer.paint = {...layer.paint, 'line-color': '#726b5e', 'line-opacity': /index/i.test(layer.id) ? .52 : .35};
    }
  }
  if (style.sources.maptiler_planet_v4) {
    const labelIndex = style.layers.findIndex(layer => layer.type === 'symbol');
    const borders = [false, true].map(local => ({
      id: local ? 'gibbous-local-boundaries' : 'gibbous-regional-boundaries',
      type: 'line', source: 'maptiler_planet_v4', 'source-layer': 'sub_border',
      minzoom: local ? 8 : 6,
      filter: ['all', [local ? '==' : '<', ['get', 'admin_level'], 60], ['!=', ['get', 'maritime'], true]],
      paint: {'line-color': '#43403a', 'line-width': local ? 1 : 1.4,
        'line-opacity': local ? .65 : .82, 'line-dasharray': [3, 2]}
    }));
    style.layers.splice(labelIndex < 0 ? style.layers.length : labelIndex, 0, ...borders);
  }
  return style;
}

export function createTerrain(frame, svg) {
  if (!key) return {render() {}, features: () => null};
  const container = document.createElement('div');
  container.className = 'terrain-map';
  container.inert = true;
  svg.before(container);
  let map, camera, size, failed=false;
  function position() {
    if (!map || !camera) return;
    const nextSize = container.clientWidth + 'x' + container.clientHeight;
    if (size !== nextSize) {
      size = nextSize;
      map.resize();
    }
    map.jumpTo({center: camera.center, zoom: camera.zoom});
  }
  (styleRequest ??= atlasStyle()).then(style => {
    map = new VectorMap({
      container, style, interactive: false, attributionControl: false,
      minZoom: -2, maxZoom: 20, renderWorldCopies: false, trackResize: false,
      transformRequest: url => ({url: authenticate(url)})
    });
    position();
    map.once('load', () => {
      frame.classList.add('terrain-ready');
      document.getElementById('map-credits').hidden = false;
    });
  }).catch(() => { failed=true; container.remove(); });

  function render(x, y, width, height, units) {
    camera = {
      center: [x + width / 2 - 180, unprojectLatitude(y + height / 2)],
      zoom: Math.log2(360 / (512 * units))
    };
    position();
  }
  async function features() {
    const deadline=performance.now()+20000;
    while (!failed && !(frame.classList.contains('terrain-ready') && map.areTilesLoaded())) {
      if(performance.now()>deadline) throw Error('Map tiles are still loading. Try again when the portal is ready.');
      await new Promise(resolve=>setTimeout(resolve,120));
    }
    if(failed) return null;
    const layers = map.getStyle().layers.filter(layer =>
      ['fill','line'].includes(layer.type) &&
      /water|river|road|transport|boundary|border|contour/i.test(layer['source-layer'] ?? '') &&
      !/tunnel|railway|ferry|path|track|minor|casing|outline/i.test(layer.id));
    return map.queryRenderedFeatures({layers: layers.map(layer=>layer.id)})
      .map(feature=>({geometry:feature.geometry, source:feature.sourceLayer, kind:feature.properties.class}));
  }
  return {render, features};
}
