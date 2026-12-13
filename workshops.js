import {fetchData, validateGeoJSON} from './data.js';

const sourceId = 'repair-workshops';
const pinLayer = 'workshop-pins';
const kinds = {
  dmax: {label: 'D-Max / pickup', glyph: 'D', color: '#a84709'},
  independent: {label: 'Independent repair', glyph: 'I', color: '#916000'},
  truck: {label: 'Isuzu truck service', glyph: 'T', color: '#734523'}
};

function marker({glyph, color}) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 48;
  const ctx = canvas.getContext('2d');
  ctx.beginPath();
  ctx.roundRect(2, 2, 44, 44, 10);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#fff';
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(glyph, 24, 25);
  return ctx.getImageData(0, 0, 48, 48);
}

function addText(parent, tag, value, className) {
  const node = document.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  parent.append(node);
  return node;
}

function externalLink(parent, label, href) {
  const anchor = addText(parent, 'a', label);
  anchor.href = href;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
}

function popupBody(feature, navigation) {
  const {geometry, properties: shop} = feature;
  const article = document.createElement('article');
  article.className = 'workshop-popup';
  addText(article, 'h3', shop.name);
  addText(article, 'p', kinds[shop.category].label, 'status');
  addText(article, 'p', [shop.address, shop.area].filter(Boolean).join(' · '));
  if (shop.phone) {
    const call = addText(addText(article, 'p', ''), 'a', shop.phone);
    call.href = 'tel:' + shop.phone.replace(/[^+\d]/g, '');
  }
  addText(article, 'p', shop.description);
  addText(article, 'p', 'Confirm the service bay and that it can take Max.');
  if (shop.locationPrecision === 'premises') {
    article.append(navigation(geometry.coordinates, shop.name, true, shop.yandex));
  } else {
    const links = addText(article, 'div', '', 'navigation-links');
    addText(links, 'p', 'Approximate pin · search by name or address', 'navigation-label');
    const query = [shop.name, shop.address, shop.area].join(', ');
    externalLink(links, 'Apple Maps', 'https://maps.apple.com/?q=' + encodeURIComponent(query));
    externalLink(links, 'Google Maps', 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query));
    if (shop.yandex) externalLink(links, 'Yandex Maps', 'https://yandex.com/maps/?text=' + encodeURIComponent(query));
  }
  if (shop.website) externalLink(addText(article, 'p', '', 'workshop-source'), 'Workshop details', shop.website);
  return article;
}

export function setupWorkshops({getMap, navigation, onOpen}) {
  const toggle = document.getElementById('show-workshops');
  const button = document.getElementById('toggle-workshops');
  const key = document.getElementById('workshop-key');
  const status = document.getElementById('workshop-status');
  let data;
  let loading;
  let popup;

  for (const {label, glyph, color} of Object.values(kinds)) {
    const item = addText(key, 'li', '');
    const swatch = addText(item, 'span', glyph, 'workshop-swatch');
    swatch.setAttribute('aria-hidden', 'true');
    swatch.style.backgroundColor = color;
    item.append(label);
  }

  function paint() {
    const map = getMap();
    if (!map || !data) return;
    const visibility = toggle.checked ? 'visible' : 'none';
    if (map.getLayer(pinLayer)) {
      map.setLayoutProperty(pinLayer, 'visibility', visibility);
      return;
    }
    if (!toggle.checked) return;
    for (const [id, kind] of Object.entries(kinds)) {
      map.addImage('workshop-' + id, marker(kind), {pixelRatio: 2});
    }
    map.addSource(sourceId, {type: 'geojson', data,
      attribution: '<a href="https://www.openstreetmap.org/copyright">Workshop locations © OpenStreetMap contributors</a>'});
    map.addLayer({id: pinLayer, type: 'symbol', source: sourceId,
      layout: {
        visibility,
        'icon-image': ['concat', 'workshop-', ['get', 'category']],
        'icon-size': ['interpolate', ['linear'], ['zoom'], 3, .66, 7, .85, 10, 1],
        'icon-padding': 2,
        'icon-ignore-placement': true
      }
    });
  }

  function close() {
    popup?.remove();
    popup = undefined;
  }

  function hit(point) {
    const map = getMap();
    return toggle.checked && map?.getLayer(pinLayer)
      ? map.queryRenderedFeatures(point, {layers: [pinLayer]})[0] : undefined;
  }

  function handleClick(point) {
    const rendered = hit(point);
    if (!rendered) return false;
    const feature = data.features.find(item => item.properties.id === rendered.properties.id);
    if (!feature) return false;
    close();
    onOpen();
    popup = new maplibregl.Popup({maxWidth: '310px', closeOnClick: false})
      .setLngLat(feature.geometry.coordinates).setDOMContent(popupBody(feature, navigation)).addTo(getMap());
    return true;
  }

  function raisePins() {
    const map = getMap();
    if (map?.getLayer(pinLayer)) map.moveLayer(pinLayer);
  }

  button.addEventListener('click', () => toggle.click());
  toggle.addEventListener('change', async () => {
    button.setAttribute('aria-pressed', String(toggle.checked));
    key.hidden = !toggle.checked;
    if (!toggle.checked) {
      close();
      status.textContent = '';
      paint();
      return;
    }
    if (!data) {
      status.textContent = 'Loading workshops…';
      try {
        loading ??= fetchData(new URL('workshops.geojson', document.baseURI));
        const raw = await loading;
        const ids = new Set(validateGeoJSON(raw).filter(feature => feature.geometry.type === 'Point' &&
          Object.hasOwn(kinds, feature.properties.category)).map(feature => feature.properties.id));
        const features = raw.features.filter(feature => ids.has(feature.properties.id) &&
          typeof feature.properties.area === 'string' &&
          ['premises', 'approximate'].includes(feature.properties.locationPrecision) &&
          (!feature.properties.website || /^https:\/\//.test(feature.properties.website)));
        if (!features.length) throw new Error('No workshop locations');
        data = {type: 'FeatureCollection', features};
      } catch {
        if (toggle.checked) status.textContent = 'Workshops could not load. Toggle to retry.';
        return;
      } finally {
        loading = undefined;
      }
    }
    status.textContent = toggle.checked ? `${data.features.length} workshops` : '';
    paint();
  });

  return {paint, raisePins, close, hit, handleClick};
}
