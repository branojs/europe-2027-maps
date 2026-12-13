const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const statuses = ['working', 'candidate', 'selected', 'archived', 'test'];
const stats = ['distanceKm', 'drivingHours', 'drivingDays', 'durationDays', 'stressDays'];
const transports = ['road', 'ferry', 'other'];
const geometryStatuses = ['calculated', 'schematic', 'unverified'];
const sourceLicenses = new Map([
  ['schematic', 'CC-BY-4.0'],
  ['pipeworx-osrm', 'ODbL-1.0'],
  ['fossgis-osrm', 'ODbL-1.0']
]);
const palette = ['#1766af', '#b24629', '#6f3692', '#09755f', '#ad2a64', '#806000'];
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const isId = value => typeof value === 'string' && idPattern.test(value);

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function validateNumbers(object, fields, label) {
  for (const field of fields) {
    const value = object[field];
    requireValue(value == null || (Number.isFinite(value) && value >= 0),
      `${label}: ${field} must be a nonnegative number or null.`);
  }
}

function validateText(object, fields, label) {
  for (const field of fields) {
    requireValue(object[field] == null || typeof object[field] === 'string',
      `${label}: ${field} must be text or null.`);
  }
}

function validateDate(value, label) {
  if (value == null) return;
  const time = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(value) : NaN;
  requireValue(Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value,
    `${label} must be a valid YYYY-MM-DD date.`);
}

function validateLabels(labels, label) {
  if (labels === undefined) return {};
  requireValue(isObject(labels) && Object.entries(labels).every(([id, name]) => isId(id) && nonempty(name)),
    `${label} must map stable IDs to display names.`);
  return labels;
}

export function validateManifest(data) {
  requireValue(isObject(data) && data.schemaVersion === 1, 'Expected scenario manifest schemaVersion 1.');
  requireValue(Array.isArray(data.scenarios) && data.scenarios.length, 'Add at least one scenario to scenarios.json.');
  const ids = new Set();
  const scenarios = data.scenarios.map((scenario, index) => {
    const label = `Scenario ${index + 1}`;
    requireValue(isObject(scenario) && isId(scenario.id) && !ids.has(scenario.id),
      `${label} needs a unique lowercase hyphenated ID.`);
    ids.add(scenario.id);
    requireValue(nonempty(scenario.name), `${scenario.id}: provide a name.`);
    requireValue(statuses.includes(scenario.status), `${scenario.id}: invalid status.`);
    requireValue(Number.isSafeInteger(scenario.revision) && scenario.revision > 0,
      `${scenario.id}: revision must be a positive integer.`);
    requireValue(typeof scenario.geojson === 'string' &&
      /^routes\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.geojson$/.test(scenario.geojson),
      `${scenario.id}: use a relative .geojson path under routes/.`);
    requireValue(scenario.color === undefined || (typeof scenario.color === 'string' && /^#[0-9a-f]{6}$/i.test(scenario.color)),
      `${scenario.id}: color must use #RRGGBB.`);
    validateText(scenario, ['description', 'notes'], scenario.id);
    validateDate(scenario.updatedAt, `${scenario.id}: updatedAt`);
    validateDate(scenario.calculatedAt, `${scenario.id}: calculatedAt`);
    const statistics = scenario.statistics === undefined ? {} : scenario.statistics;
    requireValue(isObject(statistics), `${scenario.id}: statistics must be an object.`);
    validateNumbers(statistics, stats, scenario.id);
    return {...scenario, statistics, color: scenario.color ?? palette[index % palette.length]};
  });
  requireValue(scenarios.some(scenario => scenario.id === data.defaultScenarioId && scenario.status !== 'archived'),
    'defaultScenarioId must identify a non-archived scenario.');
  const referenceScenarioId = data.referenceScenarioId ?? data.defaultScenarioId;
  requireValue(ids.has(referenceScenarioId), 'referenceScenarioId must identify an existing scenario.');
  return {...data, scenarios, referenceScenarioId,
    routeGroups: validateLabels(data.routeGroups, 'routeGroups'),
    locationCategories: validateLabels(data.locationCategories, 'locationCategories')};
}

function validPosition(position) {
  return Array.isArray(position) && [2, 3].includes(position.length) &&
    position.every(Number.isFinite) && Math.abs(position[0]) <= 180 && Math.abs(position[1]) <= 90;
}

const validLine = line => Array.isArray(line) && line.length >= 2 && line.every(validPosition);

export function routeSourcesOf(data) {
  if (data.routeData === undefined) return [];
  const {sources, attribution, licenses} = data.routeData ?? {};
  requireValue(Array.isArray(sources) && sources.length > 0 && sources.every(source => sourceLicenses.has(source)),
    'routeData.sources must list recognized route data sources.');
  requireValue(nonempty(attribution), 'routeData.attribution must include the source credit.');
  for (const id of new Set(sources.map(source => sourceLicenses.get(source)))) {
    requireValue(Array.isArray(licenses) && licenses.some(license => license?.id === id && nonempty(license.url)),
      `routeData.licenses must include a URL for ${id}.`);
  }
  return sources;
}

export function validateGeoJSON(data) {
  requireValue(isObject(data) && data.type === 'FeatureCollection' && Array.isArray(data.features),
    'Expected a GeoJSON FeatureCollection.');
  requireValue(data.features.length > 0, 'The FeatureCollection has no features.');
  const sources = routeSourcesOf(data);
  const ids = new Set();
  return data.features.map((feature, index) => {
    const label = `Feature ${index + 1}`;
    const p = feature?.properties;
    const g = feature?.geometry;
    requireValue(feature?.type === 'Feature' && isObject(p) && isObject(g),
      `${label} needs properties and a geometry.`);
    requireValue(isId(p.id) && !ids.has(p.id), `${label} needs a unique properties.id.`);
    ids.add(p.id);
    requireValue(nonempty(p.name), `${label} (${p.id}) needs a name.`);
    if (p.kind === 'location') {
      requireValue(g.type === 'Point' && validPosition(g.coordinates), `${p.id}: invalid Point coordinates.`);
      requireValue(p.category === undefined || isId(p.category), `${p.id}: invalid location category.`);
      validateText(p, ['description'], p.id);
      return {type: 'Feature', geometry: g,
        properties: {id: p.id, name: p.name, kind: p.kind, category: p.category ?? 'waypoint', description: p.description ?? ''}};
    }
    requireValue(p.kind === 'route', `${p.id}: kind must be route or location.`);
    requireValue((g.type === 'LineString' && validLine(g.coordinates)) ||
      (g.type === 'MultiLineString' && Array.isArray(g.coordinates) && g.coordinates.length > 0 && g.coordinates.every(validLine)),
    `${p.id}: invalid LineString or MultiLineString coordinates.`);
    requireValue(p.group === undefined || isId(p.group), `${p.id}: invalid route group.`);
    requireValue(p.transport === undefined || transports.includes(p.transport), `${p.id}: invalid transport.`);
    requireValue(p.geometryStatus === undefined || geometryStatuses.includes(p.geometryStatus), `${p.id}: invalid geometryStatus.`);
    requireValue(p.geometryStatus !== 'calculated' || sources.some(source => source !== 'schematic'),
      `${p.id}: calculated routes require OSRM provenance in routeData.sources.`);
    validateNumbers(p, ['distanceKm', 'drivingHours'], p.id);
    return {type: 'Feature', geometry: g,
      properties: {id: p.id, name: p.name, kind: p.kind, group: p.group ?? 'route',
        transport: p.transport ?? 'road', geometryStatus: p.geometryStatus ?? 'unverified',
        distanceKm: p.distanceKm ?? null, drivingHours: p.drivingHours ?? null}};
  });
}

export function coordinatesOf(geometry) {
  if (geometry.type === 'Point') return [geometry.coordinates];
  if (geometry.type === 'LineString') return geometry.coordinates;
  return geometry.coordinates.flat();
}

export async function fetchData(url) {
  const response = await fetch(url, {cache: 'no-store'});
  requireValue(response.ok, `HTTP ${response.status} while fetching ${url.pathname}.`);
  try {
    return await response.json();
  } catch {
    throw new Error(`Invalid JSON in ${url.pathname}.`);
  }
}
