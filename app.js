import {coordinatesOf, fetchData, routeSourcesOf, validateGeoJSON, validateManifest} from './data.js';

const $ = id => document.getElementById(id);
const create = (tag, content, className) => {
  const element = document.createElement(tag);
  if (content != null) element.textContent = content;
  if (className) element.className = className;
  return element;
};

const styles = ['liberty', 'positron', 'dark'];
const timeoutMessage = 'The basemap timed out. Try another style or refresh.';
const styleUrl = name => `https://tiles.openfreemap.org/styles/${name}`;
const routeStyles = {
  calculated: null,
  schematic: [2.4, 1.4],
  ferry: [.25, 1.9],
  unverified: [2.7, 1.1, .4, 1.1]
};
const geometryLabels = {calculated: 'Calculated', schematic: 'Schematic', unverified: 'Unverified'};
const categoryDefaults = {
  mandatory: 'Mandatory destinations', optional: 'Optional destinations', border: 'Border crossings',
  ferry: 'Ferry terminals', scenic: 'Scenic highlights', waypoint: 'Waypoints'
};
const media = matchMedia('(max-width: 760px), (max-height: 520px) and (pointer: coarse)');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const units = [['distanceKm', 'Distance', 'km'], ['drivingHours', 'Estimated driving time', 'h'],
  ['drivingDays', 'Estimated driving days', 'days'], ['durationDays', 'Expedition duration', 'days']];
const number = new Intl.NumberFormat(undefined, {maximumFractionDigits: 2});
const signed = new Intl.NumberFormat(undefined, {maximumFractionDigits: 1, signDisplay: 'exceptZero'});
const format = (value, unit) => value == null ? 'Unavailable' : `${number.format(value)} ${unit}`;
const monthNumber = new Intl.NumberFormat(undefined, {minimumFractionDigits: 1, maximumFractionDigits: 1});
const formatExpeditionDuration = days => days == null ? 'Unavailable' : `${format(days, 'days')} (≈ ${monthNumber.format(days / (365.2425 / 12))} months)`;
const humanize = id => id.charAt(0).toUpperCase() + id.slice(1).replaceAll('-', ' ');
const collection = features => ({type: 'FeatureCollection', features});

let manifest;
let map;
let mapReady = false;
let mapSettled = false;
let dataReady = false;
let active;
let visible = new Set();
let loadGeneration = 0;
let popup;
let mapTimeout;
let basemapFailed = false;
const dataByScenario = new Map();
const pending = new Map();
const groupsOff = new Set();
const categoriesOff = new Set();
const layerIds = [];
const sourceIds = [];
const hitIds = [];

function setPanel(open) {
  $('sidebar').hidden = !open;
  $('panel-toggle').setAttribute('aria-expanded', String(open));
  $('panel-toggle').textContent = open ? 'Hide panel' : 'Show panel';
  map?.resize();
}

function updateLoading() {
  $('loading').textContent = !dataReady ? 'Loading scenarios…' : !mapSettled && !basemapFailed ? 'Loading basemap…' : '';
}

function useStyle(name) {
  if (!styles.includes(name) || !map) return;
  popup?.remove();
  mapReady = false;
  mapSettled = false;
  basemapFailed = false;
  $('map-error').textContent = '';
  updateLoading();
  clearTimeout(mapTimeout);
  mapTimeout = setTimeout(() => {
    basemapFailed = true;
    $('map-error').textContent = timeoutMessage;
    updateLoading();
  }, 18000);
  map.setStyle(styleUrl(name), {diff: false});
}

function initializeMap() {
  try {
    if (!window.maplibregl) throw new Error('MapLibre could not be loaded.');
    map = new maplibregl.Map({
      container: 'map', center: [64, 43], zoom: 2.2, maxPitch: 75,
      attributionControl: false
    });
    map.addControl(new maplibregl.NavigationControl({visualizePitch: true}), 'top-right');
    map.addControl(new maplibregl.ScaleControl({unit: 'metric'}), 'bottom-left');
    map.addControl(new maplibregl.AttributionControl({compact: true}), 'bottom-right');
    new ResizeObserver(() => map.resize()).observe($('map'));
    map.on('style.load', () => {
      map.setProjection({type: $('projection').value});
      mapReady = true;
      layerIds.length = sourceIds.length = hitIds.length = 0;
      paint();
      updateLoading();
    });
    map.on('idle', () => {
      if (!mapReady) return;
      clearTimeout(mapTimeout);
      mapSettled = true;
      if ($('map-error').textContent === timeoutMessage) {
        basemapFailed = false;
        $('map-error').textContent = '';
      }
      updateLoading();
    });
    map.on('error', event => {
      if (!mapReady) {
        basemapFailed = true;
        $('map-error').textContent = 'The basemap could not load. Try another style or refresh.';
        updateLoading();
      } else if (event.sourceId || event.tile) {
        basemapFailed = true;
        $('map-error').textContent = 'Some basemap resources could not load. Try another style or refresh.';
        updateLoading();
      }
    });
    map.on('webglcontextlost', () => {
      $('map-error').textContent = 'The map lost its graphics connection. Refresh to restore it.';
    });
    map.on('click', showFeature);
    map.on('mousemove', event => {
      map.getCanvas().style.cursor = queryFeatures(event.point).length ? 'pointer' : '';
    });
    useStyle($('basemap').value);
  } catch (error) {
    map = undefined;
    basemapFailed = true;
    $('map-error').textContent = `Map unavailable. ${error.message}`;
    updateLoading();
  }
}

function activeScenarios() {
  return manifest.scenarios.filter(scenario => visible.has(scenario.id));
}

function groupLabel(id) {
  return Object.hasOwn(manifest.routeGroups, id) ? manifest.routeGroups[id] : humanize(id);
}

function categoryLabel(id) {
  if (Object.hasOwn(manifest.locationCategories, id)) return manifest.locationCategories[id];
  return Object.hasOwn(categoryDefaults, id) ? categoryDefaults[id] : humanize(id);
}

function renderScenarios() {
  const normal = $('scenario-list');
  const archived = $('archive-list');
  normal.replaceChildren();
  archived.replaceChildren();
  for (const scenario of manifest.scenarios) {
    const selected = scenario.id === active;
    const row = create('div', null, `scenario-row${selected ? ' active' : ''}`);
    const checkbox = create('input');
    checkbox.type = 'checkbox';
    checkbox.id = `visible-${scenario.id}`;
    checkbox.checked = visible.has(scenario.id);
    checkbox.setAttribute('aria-label', `Show ${scenario.name} on map`);
    const toggle = create('label', null, 'visibility');
    toggle.append(checkbox);
    const button = create('button', null, 'scenario-name');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(selected));
    const swatch = create('span', null, 'swatch');
    swatch.style.setProperty('--scenario-color', scenario.color);
    button.append(swatch, create('span', scenario.name), create('span', scenario.status, 'status'));
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) {
        visible.add(scenario.id);
      } else {
        visible.delete(scenario.id);
        if (selected && visible.size) active = activeScenarios()[0].id;
      }
      refreshSelection();
      $(checkbox.id)?.focus();
    });
    button.addEventListener('click', () => {
      active = scenario.id;
      visible.add(active);
      refreshSelection();
      document.querySelector('.scenario-row.active button')?.focus();
    });
    row.append(toggle, button);
    (scenario.status === 'archived' ? archived : normal).append(row);
  }
  $('archive').hidden = !archived.childElementCount;
  if (activeScenarios().some(scenario => scenario.status === 'archived')) $('archive').open = true;
}

function formatDelta(value, reference, unit) {
  if (value == null || reference == null) return 'Unavailable';
  const delta = value - reference;
  const relative = reference === 0 ? 'relative unavailable' : `${signed.format(delta * 100 / reference)}%`;
  return `${signed.format(delta)} ${unit} (${relative})`;
}

function renderStats() {
  const selected = manifest.scenarios.find(s => s.id === active);
  const panel = $('statistics');
  const heading = create('h2', selected.name);
  heading.id = 'stats-heading';
  const headingRow = create('div', null, 'section-heading');
  headingRow.append(heading);
  panel.replaceChildren(headingRow);
  if (selected.description) panel.append(create('p', selected.description, 'intro'));
  const list = create('dl', null, 'stats-grid');
  for (const [field, label, unit] of units) {
    const item = create('div');
    const value = selected.statistics[field];
    item.append(create('dt', label), create('dd', field === 'durationDays' ? formatExpeditionDuration(value) : format(value, unit)));
    list.append(item);
  }
  panel.append(list);
  if (selected.notes) panel.append(create('p', selected.notes, 'notes'));
  const revision = `Revision ${selected.revision} · Updated ${selected.updatedAt ?? 'unavailable'}`;
  panel.append(create('p', `${revision} · Calculated ${selected.calculatedAt ?? 'unavailable'}`, 'revision'));

  const download = create('a', 'Download GeoJSON', 'route-download');
  download.href = scenarioDataUrl(selected).href;
  download.download = '';
  panel.append(download);

  const compared = activeScenarios();
  if (compared.length < 2) return;
  const reference = manifest.scenarios.find(s => s.id === manifest.referenceScenarioId);
  const comparison = create('div', null, 'comparison');
  comparison.append(create('h3', 'Comparison'), create('p', `Reference · ${reference.name}`, 'comparison-reference'));
  const table = create('table');
  const head = table.createTHead().insertRow();
  for (const label of ['Scenario', 'Distance Δ', 'Driving time Δ']) {
    const th = create('th', label);
    th.scope = 'col';
    head.append(th);
  }
  const body = table.createTBody();
  for (const scenario of compared) {
    const row = body.insertRow();
    const name = create('th', scenario.name);
    name.scope = 'row';
    row.append(name);
    for (const [field, , unit] of units.slice(0, 2)) {
      row.insertCell().textContent = formatDelta(scenario.statistics[field], reference.statistics[field], unit);
    }
  }
  comparison.append(table);
  panel.append(comparison);
}

function updateLink() {
  const url = new URL(location.href);
  url.searchParams.delete('scenario');
  url.searchParams.delete('selected');
  if (!(visible.size === 1 && visible.has(manifest.defaultScenarioId) && active === manifest.defaultScenarioId)) {
    if (visible.size) {
      for (const id of visible) url.searchParams.append('scenario', id);
    } else {
      url.searchParams.set('scenario', '');
    }
    url.searchParams.set('selected', active);
  }
  history.replaceState(null, '', url);
}

function scenarioDataUrl(scenario) {
  const url = new URL(scenario.geojson, document.baseURI);
  url.searchParams.set('revision', scenario.revision);
  return url;
}

function getScenarioData(scenario) {
  if (!pending.has(scenario.id)) {
    pending.set(scenario.id, fetchData(scenarioDataUrl(scenario)).then(data => {
      dataByScenario.set(scenario.id, {features: validateGeoJSON(data), sources: routeSourcesOf(data)});
    }).catch(error => {
      pending.delete(scenario.id);
      throw error;
    }));
  }
  return pending.get(scenario.id);
}

async function refreshSelection({fit = false, writeLink = true, message = ''} = {}) {
  const generation = ++loadGeneration;
  if (writeLink) updateLink();
  renderScenarios();
  renderStats();
  renderRouteCredits();
  paint();
  renderLayers();
  updateFitButtons();
  const scenarios = activeScenarios();
  const loading = scenarios.some(scenario => !dataByScenario.has(scenario.id));
  const requested = scenarios.map(async scenario => {
    try {
      await getScenarioData(scenario);
      return '';
    } catch (error) {
      return `${scenario.name} (${scenario.geojson}): ${error.message}`;
    }
  });
  if (loading) {
    dataReady = false;
    updateLoading();
  }
  const errors = (await Promise.all(requested)).filter(Boolean);
  if (generation !== loadGeneration) return;
  $('data-error').textContent = [message, ...errors].filter(Boolean).join(' ');
  dataReady = true;
  updateLoading();
  renderRouteCredits();
  renderLayers();
  paint();
  updateFitButtons();
  if (fit && map) fitMap(false, false);
}

function renderRouteCredits() {
  const sources = new Set(activeScenarios().flatMap(scenario => dataByScenario.get(scenario.id)?.sources ?? []));
  const pipeworx = sources.has('pipeworx-osrm');
  const fossgis = sources.has('fossgis-osrm');
  const routed = pipeworx || fossgis;
  const credits = $('route-credits');
  credits.replaceChildren();
  $('osrm-credits').hidden = routed;

  const link = (label, href) => {
    const anchor = create('a', label);
    anchor.href = href;
    credits.append(anchor);
  };
  if (routed) {
    credits.append('Route data © ');
    link('OpenStreetMap contributors', 'https://www.openstreetmap.org/copyright');
    credits.append(' (');
    link('ODbL 1.0', 'https://opendatacommons.org/licenses/odbl/1-0/');
    credits.append(') · ');
    link('OSRM', 'https://project-osrm.org/');
    if (pipeworx) {
      credits.append(' · ');
      link('Pipeworx', 'https://pipeworx.io/packs/osrm/');
    }
    if (fossgis) {
      credits.append(' · ');
      link('FOSSGIS', 'https://routing.openstreetmap.de/about.html');
    }
  }
  if (sources.has('schematic')) {
    if (routed) credits.append(' · ');
    credits.append('Schematic data © Europe 2027 contributors (');
    link('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/');
    credits.append(')');
  }
}

function allFeatures(scenario) {
  return dataByScenario.get(scenario.id)?.features ?? [];
}

function visibleFeatures(scenario) {
  return allFeatures(scenario).filter(({properties: p}) => p.kind === 'route'
    ? !groupsOff.has(p.group) : !categoriesOff.has(p.category));
}

function renderLayers() {
  const sections = new Set();
  const locations = new Set();
  for (const scenario of activeScenarios()) {
    for (const {properties: p} of allFeatures(scenario)) {
      if (p.kind === 'route') sections.add(p.group);
      else locations.add(p.category);
    }
  }
  for (const [id, keys, off, display] of [
    ['route-layers', sections, groupsOff, groupLabel], ['point-layers', locations, categoriesOff, categoryLabel]
  ]) {
    const parent = $(id);
    parent.replaceChildren();
    for (const key of keys) {
      const label = create('label');
      const input = create('input');
      input.type = 'checkbox';
      input.checked = !off.has(key);
      input.addEventListener('change', () => {
        if (input.checked) off.delete(key);
        else off.add(key);
        paint();
        updateFitButtons();
      });
      label.append(input, document.createTextNode(display(key)));
      parent.append(label);
    }
    if (!keys.size) parent.append(create('p', 'No layers for visible scenarios.', 'hint'));
  }
}

function routePattern(properties) {
  return properties.transport === 'ferry' ? 'ferry' : properties.geometryStatus;
}

function addLayer(layer, interactive = false) {
  map.addLayer(layer);
  layerIds.push(layer.id);
  if (interactive) hitIds.push(layer.id);
}

function paint() {
  if (!mapReady || !manifest) return;
  popup?.remove();
  for (const id of layerIds) map.removeLayer(id);
  for (const id of sourceIds) map.removeSource(id);
  layerIds.length = sourceIds.length = hitIds.length = 0;

  const loaded = activeScenarios().filter(scenario => dataByScenario.has(scenario.id));
  const routes = [];
  const points = [];
  const dark = $('basemap').value === 'dark';
  for (const [index, scenario] of loaded.entries()) {
    const source = `expedition-${scenario.id}`;
    const features = visibleFeatures(scenario).map(feature => ({...feature, properties: {
      ...feature.properties, scenario: scenario.id, pattern: routePattern(feature.properties)
    }}));
    map.addSource(source, {type: 'geojson', data: collection(features)});
    sourceIds.push(source);
    const width = Math.max(3, 4 + Math.min(6, (loaded.length - 1 - index) * 3));
    const widthByZoom = ['interpolate', ['linear'], ['zoom'], 2, width * .72, 5, width];
    const linePaint = {'line-width': widthByZoom, 'line-color': scenario.color};
    for (const [pattern, dash] of Object.entries(routeStyles)) {
      routes.push({
        id: `${source}-${pattern}`, source, type: 'line',
        filter: ['==', ['get', 'pattern'], pattern],
        layout: {'line-cap': 'round', 'line-join': 'round'},
        paint: dash ? {...linePaint, 'line-dasharray': dash} : linePaint
      });
    }
    addLayer({
      id: `${source}-route-hit`, source, type: 'line', filter: ['==', ['get', 'kind'], 'route'],
      paint: {'line-width': 15, 'line-opacity': 0}
    }, true);
    points.push({source, scenario});
  }
  for (const layer of routes) addLayer(layer);
  for (const {source, scenario} of points) {
    addLayer({
      id: `${source}-points`, source, type: 'circle',
      filter: ['==', ['get', 'kind'], 'location'],
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 2.5, 6, 5, 10, 6],
        'circle-color': scenario.color, 'circle-stroke-width': 1.6,
        'circle-stroke-color': dark ? '#131718' : '#ffffff'
      }
    }, true);
    addLayer({
      id: `${source}-labels`, source, type: 'symbol', minzoom: 4,
      filter: ['==', ['get', 'kind'], 'location'],
      layout: {
        'text-field': ['case', ['any', ['>=', ['zoom'], 6], ['==', ['get', 'category'], 'mandatory']],
          ['get', 'name'], ''],
        'text-font': ['Noto Sans Regular'],
        'text-size': 12, 'text-offset': [0, 0.72], 'text-anchor': 'top',
        'text-padding': 5, 'text-max-width': 10
      },
      paint: {
        'text-color': dark ? '#f1f6f1' : '#24362f',
        'text-halo-color': dark ? '#161b1c' : '#ffffff', 'text-halo-width': 1.4
      }
    }, true);
  }
}

function queryFeatures(point) {
  if (!hitIds.length || !mapReady) return [];
  return map.queryRenderedFeatures(point).filter(feature => hitIds.includes(feature.layer.id));
}

function showFeature(event) {
  const matches = queryFeatures(event.point);
  popup?.remove();
  if (!matches.length) return;
  const markers = matches.filter(feature => feature.properties.kind === 'location');
  const features = markers.length ? markers : matches;
  const seen = new Set();
  const content = create('div');
  for (const {properties: p} of features) {
    const id = `${p.scenario}/${p.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const article = create('article');
    const scenario = manifest.scenarios.find(s => s.id === p.scenario);
    article.append(create('h3', p.name), create('p', scenario.name, 'status'));
    if (p.kind === 'location') {
      article.append(create('p', categoryLabel(p.category)));
      if (p.description) article.append(create('p', p.description));
    } else {
      article.append(create('p', `${groupLabel(p.group)} · ${geometryLabels[p.geometryStatus]} · ${humanize(p.transport)}`),
        create('p', `Distance · ${format(p.distanceKm, 'km')}`),
        create('p', `Estimated driving time · ${format(p.drivingHours, 'h')}`));
    }
    content.append(article);
  }
  popup = new maplibregl.Popup({maxWidth: '260px', closeOnClick: false})
    .setLngLat(event.lngLat).setDOMContent(content).addTo(map);
}

function fittingPoints(onlySelected) {
  return activeScenarios().filter(scenario => !onlySelected || scenario.id === active)
    .flatMap(visibleFeatures).flatMap(feature => coordinatesOf(feature.geometry));
}

function updateFitButtons() {
  const scenarios = activeScenarios();
  $('fit-selected').disabled = !map || !scenarios.some(scenario => scenario.id === active && visibleFeatures(scenario).length);
  $('fit-all').disabled = !map || !scenarios.some(scenario => visibleFeatures(scenario).length);
}

function fitMap(onlySelected, userInitiated = true) {
  if (!map) return;
  const points = fittingPoints(onlySelected);
  if (!points.length) return;
  if (media.matches && userInitiated) setPanel(false);
  const bounds = new maplibregl.LngLatBounds();
  for (const [lng, lat] of points) bounds.extend([lng, Math.max(-85, Math.min(85, lat))]);
  const padding = Math.min(64, Math.max(12, Math.floor(Math.min(map.getCanvas().clientWidth, map.getCanvas().clientHeight) / 6)));
  const fitPadding = media.matches
    ? {top: padding, bottom: padding, left: padding, right: Math.max(padding, 66)}
    : padding;
  map.fitBounds(bounds, {padding: fitPadding, maxZoom: 11, pitch: 0, bearing: 0,
    duration: userInitiated && !reduceMotion.matches ? 800 : 0});
}

function setSelectionFromUrl() {
  const url = new URL(location.href);
  const scenarioIds = new Set(manifest.scenarios.map(s => s.id));
  const requested = url.searchParams.getAll('scenario').flatMap(value => value.split(','));
  const empty = requested.length === 1 && requested[0] === '';
  visible = new Set(requested.filter(id => scenarioIds.has(id)));
  if (!visible.size && !empty) visible.add(manifest.defaultScenarioId);
  const requestedActive = url.searchParams.get('selected');
  active = scenarioIds.has(requestedActive) && (empty || visible.has(requestedActive))
    ? requestedActive : visible.values().next().value ?? manifest.defaultScenarioId;
  return requested.some(id => id && !scenarioIds.has(id)) ? 'A scenario in this link is no longer available.' : '';
}

async function start() {
  setPanel(!media.matches);
  media.addEventListener('change', event => setPanel(!event.matches));
  $('panel-toggle').addEventListener('click', () => setPanel($('sidebar').hidden));
  $('basemap').addEventListener('change', event => useStyle(event.target.value));
  $('projection').addEventListener('change', event => {
    if (mapReady) map.setProjection({type: event.target.value});
  });
  $('fit-selected').addEventListener('click', () => fitMap(true));
  $('fit-all').addEventListener('click', () => fitMap(false));
  initializeMap();
  try {
    const url = new URL('scenarios.json', document.baseURI);
    manifest = validateManifest(await fetchData(url));
    const message = setSelectionFromUrl();
    $('reset').disabled = false;
    $('reset').addEventListener('click', () => {
      visible = new Set([manifest.defaultScenarioId]);
      active = manifest.defaultScenarioId;
      groupsOff.clear();
      categoriesOff.clear();
      $('archive').open = false;
      refreshSelection({fit: true});
    });
    window.addEventListener('popstate', () => refreshSelection({fit: true, writeLink: false, message: setSelectionFromUrl()}));
    await refreshSelection({fit: true, writeLink: false, message});
  } catch (error) {
    dataReady = true;
    updateLoading();
    $('data-error').textContent = `Scenario data unavailable. ${error.message}`;
  }
}

start();
