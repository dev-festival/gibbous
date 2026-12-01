const normalize = value => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
const countries = new Intl.DisplayNames(['en'], {type: 'region'});
const files = new Map();

function loadFile(name) {
  if (!files.has(name)) {
    files.set(name, fetch(import.meta.env.BASE_URL + 'cities/' + name)
      .then(response => {
        if (!response.ok) throw Error('City directory unavailable');
        return name.endsWith('.json') ? response.json() : response.text();
      }).catch(error => { files.delete(name); throw error; }));
  }
  return files.get(name);
}

export const placeName = city => city.label ?? [city.city, city.province, city.country].filter(Boolean).join(', ');

export async function searchMapTiler(query, signal) {
  const key = import.meta.env.VITE_MAPTILER_KEY;
  if (!key || query.length < 3) return [];
  const params = new URLSearchParams({key, limit: '8'});
  const url = 'https://api.maptiler.com/geocoding/' + encodeURIComponent(query) + '.json?' + params;
  try {
    const response = await fetch(url, {signal: AbortSignal.any([signal, AbortSignal.timeout(4500)])});
    if (!response.ok) return [];
    const {features} = await response.json();
    return features.flatMap(feature => {
      const [lng, lat] = feature.center ?? [];
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || !feature.text) return [];
      return [{city: feature.text, label: feature.place_name, kind: feature.place_type?.[0], lat, lng}];
    });
  } catch {
    return [];
  }
}

export function mergeSearchResults(local, remote) {
  const results = [...local];
  for (const place of remote) {
    const duplicate = results.some(other => placeName(other) === placeName(place)) ||
      (['municipality', 'locality', 'place'].includes(place.kind) &&
        local.some(other => normalize(other.city) === normalize(place.city) &&
          Math.hypot(other.lat - place.lat, other.lng - place.lng) < .08));
    if (!duplicate) results.push(place);
  }
  return results.slice(0, 16);
}

export function createCitySearch(catalog, zones) {
  const supported = new Set(zones);
  const buckets = new Map();
  async function readBucket(key) {
    const [text, metadata] = await Promise.all([loadFile(key + '.tsv'), loadFile('regions.json')]);
    return text.split('\n').map(line => {
      const [city, ascii, lat, lng, region, zone, pop] = line.split('\t');
      const [iso2, state, province] = metadata.regions[region];
      return {city, city_ascii: ascii, lat: +lat, lng: +lng, iso2, state, province, pop: +pop,
        country: iso2 === 'US' ? 'USA' : countries.of(iso2), timezone: metadata.zones[zone]};
    }).filter(city => supported.has(city.timezone));
  }
  return async function findCities(query) {
    const parts = normalize(query).split(',').map(part => part.trim()).filter(Boolean);
    if (!parts.length) return [];
    const name = parts.shift();
    const key = /^[a-z]/.test(name) ? name[0] : 'other';
    if (!buckets.has(key)) buckets.set(key, readBucket(key).catch(error => { buckets.delete(key); throw error; }));
    let extra = [];
    try { extra = await buckets.get(key); } catch { /* The original catalog works without extra files. */ }
    const hits = [];
    for (const city of [...catalog, ...extra]) {
      const names = [normalize(city.city), normalize(city.city_ascii || '')];
      if (!names.some(value => value && (value.startsWith(name) || name.startsWith(value + ' ')))) continue;
      const regions = [city.province, city.state, city.country, city.iso2].filter(Boolean).map(normalize);
      if (city.iso2 === 'US') regions.push('usa', 'united states');
      if (!parts.every(part => regions.includes(part))) continue;
      const qualified = names.some(value => value && name.startsWith(value + ' ') &&
        regions.includes(name.slice(value.length + 1)));
      if (qualified || names.some(value => value.startsWith(name))) {
        hits.push({city, exact: qualified || names.includes(name)});
      }
    }
    hits.sort((a,b) => Number(b.exact)-Number(a.exact) || (b.city.pop || 0)-(a.city.pop || 0));
    const results = [];
    for (const {city} of hits) {
      if (results.some(other => normalize(other.city) === normalize(city.city) &&
        Math.abs(other.lat-city.lat)<0.15 && Math.abs(other.lng-city.lng)<0.15)) continue;
      results.push(city);
      if (results.length === 12) break;
    }
    return results;
  };
}
