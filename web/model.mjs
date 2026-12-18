const radians = Math.PI / 180, earth = 6371008.8;
export const format = n => n.toLocaleString('en-CA');
export const title = s => s.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());
export const metres = n => n < 1000 ? Math.round(n) + ' m' : +(n / 1000).toFixed(2) + ' km';
export const pair = p => p.lat.toFixed(6) + ',' + p.lon.toFixed(6);
const normal = s => s.toUpperCase().replace(/[\s.-]+/g, '');

export function indexRows(rows, manifest) {
  if (!Array.isArray(rows) || !rows.length || manifest.count !== rows.length) throw Error('Incomplete edition');
  const records = [], ids = new Map();
  for (const [id, mark, place, lat, lon] of rows) {
    if (ids.has(id) || !Number.isSafeInteger(id) || id < 1 || !manifest.places[place] || !mark ||
        !Number.isFinite(lat) || !Number.isFinite(lon) || lat < 47 || lat > 62 || lon < -141 || lon > -112)
      throw Error('Invalid point in edition');
    const placeName = manifest.places[place];
    const row = {id, mark, place:placeName, lat, lon, tablet:normal(mark), placeKey:normal(placeName)};
    records.push(row);
    ids.set(id, row);
  }
  return {records, ids};
}

export function lookup(records, query, place='') {
  const q = normal(query);
  if (query.trim() && !q) return [];
  const idOnly = /^GCM\d+$/.test(q);
  const code = idOnly ? q.slice(3) : q;
  const exactID = [], exactName = [], partial = [];
  for (const p of records) {
    if (place && p.place !== place) continue;
    if (String(p.id) === code) exactID.push(p);
    else if (idOnly) continue;
    else if (p.tablet === q || p.placeKey === q) exactName.push(p);
    else if (p.tablet.includes(q) || String(p.id).includes(q) || p.placeKey.includes(q)) partial.push(p);
  }
  return [...exactID, ...exactName, ...partial];
}

export function point(query) {
  if (!query.includes(',')) return null;
  const parts = query.trim().split(/\s*,\s*/);
  if (parts.length !== 2 || !parts.every(v => /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(v)))
    throw Error('Use latitude, longitude in decimal degrees, such as 49.1856, -122.6753.');
  const [lat, lon] = parts.map(Number);
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180)
    throw Error('Check the coordinate order. Latitude comes first, with negative longitude for BC.');
  return {lat, lon};
}

// Great-circle separation and initial true bearing, measured clockwise from north.
export function relative(from, to) {
  const a = from.lat * radians, b = to.lat * radians;
  const y = b - a, x = (to.lon - from.lon) * radians;
  const h = Math.sin(y/2)**2 + Math.cos(a) * Math.cos(b) * Math.sin(x/2)**2;
  const distance = 2 * earth * Math.asin(Math.sqrt(Math.min(1,h)));
  const azimuth = Math.atan2(Math.sin(x)*Math.cos(b), Math.cos(a)*Math.sin(b)-Math.sin(a)*Math.cos(b)*Math.cos(x));
  return {distance, bearing:distance ? (azimuth/radians+360)%360 : null,
    east:distance*Math.sin(azimuth), north:distance*Math.cos(azimuth)};
}

export function nearby(records, origin, radius) {
  const list = [];
  let nearest = null;
  for (const row of records) {
    const offset = relative(origin, row);
    if (!nearest || nearest.distance > offset.distance) nearest = {row, ...offset};
    if (offset.distance <= radius) list.push({row, ...offset});
  }
  list.sort((a,b) => a.distance - b.distance || a.row.id - b.row.id);
  return {list, nearest};
}

export function position(p) {
  if (p.bearing === null) return 'At centre';
  const compass = ['N','NE','E','SE','S','SW','W','NW'][Math.round(p.bearing/45)%8];
  return metres(p.distance) + ' · ' + (Math.round(p.bearing)%360) + '° ' + compass;
}

export function links(p, source) {
  return {
    record: source + '&CQL_FILTER=GCM_NUMBER=' + p.id,
    names: 'https://coolcode.ca/bcplacenames/#near=' + pair(p) + '&km=10',
    osm: 'https://www.openstreetmap.org/?mlat=' + p.lat + '&mlon=' + p.lon +
      '#map=18/' + p.lat + '/' + p.lon
  };
}

function quote(v) {
  let s = String(v);
  if (typeof v === 'string' && /^[\s=+@-]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"','""') + '"';
}

export function csv(rows, edition) {
  const data = [['GCM_NUMBER','TABLET_MARKING','MUNICIPALITY_NAME','latitude','longitude',
                 'capture_date_utc','source_record','attribution','licence']];
  for (const p of rows) data.push([p.id,p.mark,p.place,p.lat,p.lon,edition.date,
    links(p,edition.endpoint).record,edition.attribution,edition.licence]);
  return data.map(line => line.map(quote).join(',')).join('\r\n')+'\r\n';
}

const xml = v => String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function gpx(rows, edition) {
  return ['<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Benchmark Walk" xmlns="http://www.topografix.com/GPX/1/1">',
    '<metadata><name>BC MASCOT points · '+xml(edition.date)+'</name><desc>'+xml(edition.attribution)+
      ' Approximate points. Access and condition unknown.</desc><link href="'+edition.licence+'"/></metadata>',
    ...rows.map(p => '<wpt lat="'+p.lat+'" lon="'+p.lon+'"><name>GCM '+p.id+'</name><desc>'+
      xml(p.mark+' · '+p.place)+'</desc><link href="'+xml(links(p,edition.endpoint).record)+'"/></wpt>'),
    '</gpx>'].join('\n');
}
