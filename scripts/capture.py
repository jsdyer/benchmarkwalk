"""Freeze the entire BC MASCOT point layer as a new immutable browser edition."""
import argparse
from collections import Counter
from datetime import datetime, timezone
import hashlib
import json
import math
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
ENDPOINT = ('https://openmaps.gov.bc.ca/geo/pub/wfs?service=WFS&version=1.0.0&request=GetFeature'
            '&typeName=pub:WHSE_REFERENCE.MASCOT_GEODETIC_CONTROL&outputFormat=json&srsName=EPSG:4326')
QUERY = ENDPOINT + '&propertyName=GCM_NUMBER,TABLET_MARKING,MUNICIPALITY_NAME,GEOMETRY&sortBy=GCM_NUMBER'
LICENCE = 'https://pub.data.gov.bc.ca/license/OGL-vbc2.0.pdf'
NOTICE = 'Contains information licensed under the Open Government License – British Columbia.'


def decode(feature):
    props, geo = feature['properties'], feature['geometry']
    key = props['GCM_NUMBER']
    if type(key) is not int or key < 1 or feature['id'] != f'WHSE_REFERENCE.MASCOT_GEODETIC_CONTROL.{key}':
        raise ValueError('Missing or inconsistent GCM')
    marking = props['TABLET_MARKING'].strip()
    place = props['MUNICIPALITY_NAME'].strip()
    if not marking or not place or not (marking + place).isprintable():
        raise ValueError(f'Invalid marking or municipality for {key}')
    lng, lat = geo['coordinates']
    # Some published points extend beyond the BC boundary. Catch axis mistakes,
    # not nearby out-of-province records.
    if (geo['type'] != 'Point' or not math.isfinite(lat) or not math.isfinite(lng)
            or not (47 < lat < 62 and -141 < lng < -112)):
        raise ValueError(f'Check point or coordinate order for {key}')
    return [key, marking, place, lat, lng]


def capture(download, size):
    records, pages, total, day = [], [], None, None
    while total is None or len(records) < total:
        start = len(records)
        url = QUERY + f'&maxFeatures={size}&startIndex={start}'
        raw = download(url, start)
        doc = json.loads(raw)
        timestamp = datetime.fromisoformat(doc['timeStamp'].replace('Z', '+00:00'))
        if timestamp.utcoffset() != timezone.utc.utcoffset(None):
            raise ValueError('Unknown capture timezone')
        date = timestamp.date().isoformat()
        total = doc['numberMatched'] if total is None else total
        day = day or date
        features = doc['features']
        if (date != day or doc['type'] != 'FeatureCollection' or
                doc['crs']['properties']['name'] != 'urn:ogc:def:crs:EPSG::4326' or
                type(total) is not int or total <= 0 or total != doc['numberMatched'] or
                total != doc['totalFeatures'] or len(features) != doc['numberReturned'] or
                len(features) != min(size, total - start)):
            raise ValueError(f'Inconsistent or incomplete page at {start}')
        for feature in features:
            row = decode(feature)
            if records and row[0] <= records[-1][0]:
                raise ValueError(f'Duplicate or out-of-order GCM {row[0]}')
            records.append(row)
        pages.append(dict(url=url, retrieved=doc['timeStamp'], rows=len(features),
                          first=features[0]['properties']['GCM_NUMBER'], last=records[-1][0],
                          sha256=hashlib.sha256(raw).hexdigest()))
    frequencies = Counter(row[2] for row in records)
    places = sorted(frequencies)
    lookup = {name: index for index, name in enumerate(places)}
    for row in records:
        row[2] = lookup[row[2]]
    manifest = dict(date=day, count=total, places=places, totals=[frequencies[k] for k in places],
                    columns=['GCM_NUMBER', 'TABLET_MARKING', 'placeIndex', 'latitude', 'longitude'],
                    endpoint=ENDPOINT, source='Province of British Columbia, MASCOT Geodetic Control Monuments',
                    attribution=NOTICE, licence=LICENCE, pages=pages)
    return manifest, records


def pack(parent, manifest, records):
    destination = parent / manifest['date']
    parent.mkdir(exist_ok=True, parents=True)
    if destination.exists():
        raise FileExistsError(f'Preserving {destination}. Review the proposed edition separately.')
    with TemporaryDirectory(dir=parent) as staging:
        folder = Path(staging)
        with (folder / 'marks.json').open('w', encoding='utf-8') as stream:
            stream.write('[\n')
            stream.write(',\n'.join(json.dumps(row, separators=(',', ':')) for row in records))
            stream.write('\n]\n')
        manifest['dataSha256'] = hashlib.sha256((folder / 'marks.json').read_bytes()).hexdigest()
        (folder / 'manifest.json').write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
        folder.rename(destination)
    print(destination, len(records), 'distinct GCMs')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('raw', type=Path, help='New scratch directory, outside web/')
    parser.add_argument('--replay', action='store_true', help='Read saved WFS pages without using the network')
    parser.add_argument('--page-size', type=int, default=10000, choices=range(1, 10001), metavar='1…10000')
    parser.add_argument('--output', type=Path, default=ROOT / 'web/editions')
    args = parser.parse_args()
    if not args.replay:
        args.raw.mkdir(parents=True, exist_ok=False)

    def get(url, start):
        path = args.raw / f'page-{start}.json'
        if args.replay:
            return path.read_bytes()
        print('Fetching', start, flush=True)
        with urlopen(Request(url, headers={'User-Agent': 'Benchmark Walk (https://coolcode.ca/benchmarkwalk/)'}), timeout=90) as response:
            raw = response.read()
        path.write_bytes(raw)
        return raw

    pack(args.output, *capture(get, args.page_size))
