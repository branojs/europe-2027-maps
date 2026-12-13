import {coordinatesOf, fetchData, validateGeoJSON} from './data.js';

const sourceId = 'scenic-places';
const layers = ['places-clusters', 'places-cluster-count', 'places-pins'];
const nearKm = 25;
const overviewPlaces = {
  geiranger: 'sc-110', reine: 'sc-116', senja: 'sc-120', torridon: 'sc-175',
  quiraing: 'sc-168', glencoe: 'sc-181', causeway: 'sc-188', connemara: 'sc-195',
  moher: 'sc-197', durmitor: 'sc-150', theth: 'sc-155', meteora: 'sc-163'
};
const accessLabels = {
  road: 'Roadside or drive', short: 'Short walk', walk: 'Walk or hike',
  transport: 'Local transport', unknown: 'Access unclear'
};
const byId = id => document.getElementById(id);

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(label, url) {
  const anchor = element('a', label);
  anchor.href = url;
  if (url.startsWith('https:')) {
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
  }
  return anchor;
}

function searchKey(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function closeToRoad([lon, lat], lines) {
  const xScale = 111.2 * Math.cos(lat * Math.PI / 180);
  const yScale = 111.2;
  const limit = nearKm ** 2;
  for (const line of lines) {
    for (let i = 1; i < line.length; i += 1) {
      const [ax, ay] = line[i - 1];
      const [bx, by] = line[i];
      if ((lon < Math.min(ax, bx) - nearKm / xScale) || (lon > Math.max(ax, bx) + nearKm / xScale) ||
          (lat < Math.min(ay, by) - nearKm / yScale) || (lat > Math.max(ay, by) + nearKm / yScale)) continue;
      const x = (ax - lon) * xScale;
      const y = (ay - lat) * yScale;
      const dx = (bx - ax) * xScale;
      const dy = (by - ay) * yScale;
      const length = dx ** 2 + dy ** 2;
      const projection = length ? Math.min(1, Math.max(0, -(x * dx + y * dy) / length)) : 0;
      if ((x + projection * dx) ** 2 + (y + projection * dy) ** 2 <= limit) return true;
    }
  }
  return false;
}

function navigation([lon, lat], label, verified, yandex = false) {
  const block = element('div', null, 'navigation-links');
  block.append(element('p', verified ? `Open in maps · ${label}` : 'View area · indicative pin', 'navigation-label'));
  const coordinates = [lat, lon].map(value => Number(value.toFixed(6))).join(',');
  const apple = new URL('https://maps.apple.com/');
  apple.searchParams.set('ll', coordinates);
  apple.searchParams.set('q', label);
  const google = new URL('https://www.google.com/maps/search/');
  google.searchParams.set('api', '1');
  google.searchParams.set('query', coordinates);
  block.append(link('Guru Maps', `guru://show?place=${coordinates},15`),
    link('Apple Maps', apple.href), link('Google Maps', google.href));
  if (yandex) {
    const yandexUrl = new URL(/iPhone|iPad|Android/i.test(navigator.userAgent)
      ? 'yandexmaps://maps.yandex.com/' : 'https://yandex.com/maps/');
    yandexUrl.searchParams.set('pt', `${lon},${lat}`);
    yandexUrl.searchParams.set('z', '15');
    block.append(link('Yandex Maps', yandexUrl.href));
  }
  const copy = element('button', 'Copy coordinates');
  copy.type = 'button';
  const showCoordinates = element('small', coordinates);
  showCoordinates.hidden = true;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(coordinates);
      copy.textContent = 'Copied';
    } catch {
      showCoordinates.hidden = false;
    }
  });
  block.append(copy, showCoordinates);
  return block;
}

export function setupPlaces({getMap, getRoute, openPanel, onOpen}) {
  const panel = byId('place-card');
  const search = byId('place-search');
  const access = byId('access-filter');
  const inView = byId('places-in-view');
  const near = byId('near-route');
  const hasPhoto = byId('has-photo');
  const pinToggle = byId('show-places');
  const results = byId('place-results');
  const count = byId('places-count');
  const closeButton = byId('close-place');
  const places = new Map();
  let filtered = [];
  let active = null;
  let showAll = false;

  function renderList() {
    if (!places.size) return;
    const map = getMap();
    const bounds = inView.checked && !search.value.trim() ? map?.getBounds() : undefined;
    const listed = bounds ? filtered.filter(place => bounds.contains(place.geometry.coordinates)) : filtered;
    count.textContent = `${listed.length} ${listed.length === 1 ? 'place' : 'places'}${bounds ? ' in view' : ''}` +
      (near.checked && !near.disabled ? ' · within ~25 km of route by straight line' : '');
    const limit = showAll ? listed.length : 20;
    const fragment = document.createDocumentFragment();
    for (const {geometry, properties} of listed.slice(0, limit)) {
      const item = element('li');
      const button = element('button', properties.name);
      button.type = 'button';
      button.append(element('small', accessLabels[properties.accessType] ?? accessLabels.unknown));
      button.addEventListener('click', () => {
        open(properties.id);
        map?.easeTo({center: geometry.coordinates, zoom: Math.max(map.getZoom(), 10), duration: 0,
          offset: [0, matchMedia('(max-width: 760px)').matches ? -95 : 0]});
      });
      item.append(button);
      fragment.append(item);
    }
    if (listed.length > limit) {
      const item = element('li');
      const more = element('button', `Show all ${listed.length}`);
      more.type = 'button';
      more.addEventListener('click', () => {
        showAll = true;
        renderList();
        results.children[limit]?.querySelector('button')?.focus();
      });
      item.append(more);
      fragment.append(item);
    }
    results.replaceChildren(fragment);
  }

  function pinData() {
    return {type: 'FeatureCollection', features: pinToggle.checked
      ? filtered.map(({geometry, properties}) => ({type: 'Feature', geometry, properties: {id: properties.id}})) : []};
  }

  function paint() {
    const map = getMap();
    if (!map) return;
    const source = map.getSource(sourceId);
    if (source) {
      source.setData(pinData());
      return;
    }
    map.addSource(sourceId, {type: 'geojson', data: pinData(), cluster: true, clusterRadius: 35, clusterMaxZoom: 8});
    map.addLayer({id: layers[0], type: 'circle', source: sourceId,
      filter: ['has', 'point_count'],
      paint: {'circle-color': '#274f3e', 'circle-radius': 14, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5}});
    map.addLayer({id: layers[1], type: 'symbol', source: sourceId,
      filter: ['has', 'point_count'],
      layout: {'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Regular'], 'text-size': 12},
      paint: {'text-color': '#fff'}});
    map.addLayer({id: layers[2], type: 'circle', source: sourceId,
      filter: ['!', ['has', 'point_count']],
      paint: {'circle-color': '#287654', 'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 3, 9, 6],
        'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5}});
  }

  function raisePins() {
    const map = getMap();
    for (const id of layers) if (map?.getLayer(id)) map.moveLayer(id);
  }

  function refresh() {
    const route = getRoute();
    near.disabled = route.length === 0;
    const constrain = near.checked && !near.disabled;
    const lines = constrain ? route.flatMap(feature => feature.geometry.type === 'MultiLineString'
      ? feature.geometry.coordinates : [coordinatesOf(feature.geometry)]) : [];
    const query = searchKey(search.value.trim());
    filtered = [...places.values()].filter(({geometry, properties: p}) =>
      (!query || p.search.includes(query)) && (!access.value || p.accessType === access.value) &&
      (!hasPhoto.checked || Boolean(p.photo)) &&
      (!constrain || closeToRoad(geometry.coordinates, lines)));
    showAll = false;
    renderList();
    paint();
  }

  function open(id) {
    const {geometry, properties: p} = places.get(id);
    active = id;
    const body = byId('place-details');
    const title = element('h2', p.name);
    title.id = 'place-title';
    body.replaceChildren(title, element('p', p.view, 'place-view'));
    if (p.photo) {
      const figure = element('figure');
      const img = element('img');
      img.referrerPolicy = 'no-referrer';
      img.alt = p.photo.alt;
      const caption = element('figcaption');
      const credit = p.photo.credit ? `Photo · ${p.photo.credit}` : 'Photo source';
      caption.append(link(credit, p.photo.source), ' · ', link(p.photo.license, p.photo.licenseUrl), ' · resized');
      figure.append(img, caption);
      img.addEventListener('error', () => {
        img.hidden = true;
        caption.prepend('Image could not load. ');
      });
      img.src = p.photo.url;
      body.append(figure);
    }
    const facts = element('dl', null, 'place-facts');
    for (const [key, value] of [
      ['Getting there', p.approach ?? p.accessNote ?? 'Access details still to check.'],
      ['Once parked', p.walk], ['Whisky', p.dog], ['Season and restrictions', p.conditions],
      ['Access checked', p.checked]
    ]) {
      if (value) facts.append(element('dt', key), element('dd', value));
    }
    body.append(facts);
    if (p.sources?.length) {
      const sources = element('p', null, 'place-sources');
      for (const source of p.sources) sources.append(link(source.label, source.url));
      body.append(sources);
    }
    body.append(navigation(p.target?.coordinates ?? geometry.coordinates, p.target?.name ?? p.name, Boolean(p.target)));
    panel.hidden = false;
    onOpen();
    closeButton.focus({preventScroll: true});
  }

  function openOverview(id) {
    const placeId = overviewPlaces[id];
    if (!places.has(placeId)) return false;
    open(placeId);
    return true;
  }

  function close() {
    if (!active) return;
    panel.hidden = true;
    active = null;
  }

  function hits(point) {
    const map = getMap();
    const available = layers.filter(id => map?.getLayer(id));
    return available.length ? map.queryRenderedFeatures(point, {layers: available}) : [];
  }

  function handleClick(point) {
    const [feature] = hits(point);
    if (!feature) return false;
    const map = getMap();
    if (feature.properties.cluster) {
      map.getSource(sourceId).getClusterExpansionZoom(feature.properties.cluster_id)
        .then(zoom => map.easeTo({center: feature.geometry.coordinates, zoom})).catch(() => {});
    } else {
      open(feature.properties.id);
    }
    return true;
  }

  byId('open-places').addEventListener('click', () => {
    close();
    openPanel();
    byId('places-heading').scrollIntoView({block: 'start'});
    byId('places-heading').focus({preventScroll: true});
  });
  const dismiss = () => {
    close();
    byId('open-places').focus({preventScroll: true});
  };
  closeButton.addEventListener('click', dismiss);
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') dismiss();
  });
  search.addEventListener('input', refresh);
  for (const input of [access, near, hasPhoto]) input.addEventListener('change', refresh);
  inView.addEventListener('change', renderList);
  pinToggle.addEventListener('change', paint);
  count.textContent = 'Loading places…';
  fetchData(new URL('places.geojson', document.baseURI)).then(data => {
    const normalized = validateGeoJSON(data);
    for (const [index, feature] of normalized.entries()) {
      const p = {...data.features[index].properties, ...feature.properties};
      p.search = searchKey([p.id, p.name, p.view, p.accessNote].filter(Boolean).join(' '));
      places.set(p.id, {...feature, properties: p});
    }
    refresh();
  }).catch(() => { count.textContent = 'Places could not load. Refresh to retry.'; });

  return {paint, refresh, raisePins, renderList, close, hits, handleClick, navigation, openOverview};
}
