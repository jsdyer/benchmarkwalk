import json
import hashlib
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from capture import capture, pack
from build import editions


def feature(key):
    return dict(id='WHSE_REFERENCE.MASCOT_GEODETIC_CONTROL.' + str(key),
                properties=dict(GCM_NUMBER=key,TABLET_MARKING=' ABC  ',MUNICIPALITY_NAME=' CITY '),
                geometry=dict(type='Point',coordinates=[-123,49]))


def page(ids):
    return dict(type='FeatureCollection',numberReturned=len(ids),numberMatched=3,totalFeatures=3,
                timeStamp='2026-12-18T06:18:00Z',features=[feature(n) for n in ids],
                crs=dict(properties=dict(name='urn:ogc:def:crs:EPSG::4326')))


def run(first,second):
    return capture(lambda url,start: json.dumps([first,second][bool(start)]).encode(), 2)


class CaptureTests(unittest.TestCase):
    def test_capture_and_preserve(self):
        meta,rows=run(page([1,2]),page([3]))
        self.assertEqual(meta['places'],['CITY'])
        self.assertEqual(rows,[[i,'ABC',0,49,-123] for i in (1,2,3)])
        self.assertEqual(meta['totals'],[3])
        with tempfile.TemporaryDirectory() as d:
            parent=Path(d)
            pack(parent,meta,rows)
            with self.assertRaises(FileExistsError):
                pack(parent,meta,rows)
            self.assertEqual(json.loads((parent/meta['date']/'marks.json').read_bytes()),rows)

    def test_pagination_never_collapses_ids(self):
        for a,b in [([1,2],[2]),([1,2],[]),([1],[2,3]),([2,1],[3]),([1,2],[3,4])]:
            with self.assertRaises(ValueError):
                run(page(a),page(b))

    def test_inconsistent_numbers_date_order_axes(self):
        for key,value in [('numberMatched',2),('numberReturned',0),('totalFeatures',4),
                          ('timeStamp','2026-12-17T00:00:00Z')]:
            with self.assertRaises(ValueError):
                run(page([1,2]),dict(page([3]),**{key:value}))
        for point in [[49,-123],[0,0],[float('nan'),54]]:
            d=page([3])
            d['features'][0]['geometry']['coordinates']=point
            with self.assertRaises(ValueError):
                run(page([1,2]),d)

    def test_all_editions(self):
        web=ROOT/'web'
        self.assertEqual(editions(web)['@type'],'Dataset')
        for day in json.loads((web/'config.json').read_text())['editions']:
            folder=web/'editions'/day
            rows=json.loads((folder/'marks.json').read_bytes())
            meta=json.loads((folder/'manifest.json').read_bytes())
            counts=[0]*len(meta['places'])
            last=0
            for gcm,mark,idx,lat,lon in rows:
                self.assertTrue(gcm>last and mark and 47<lat<62 and -141<lon<-112)
                last=gcm
                counts[idx]+=1
            self.assertEqual(counts,meta['totals'])
            offset=0
            for p in meta['pages']:
                self.assertEqual(rows[offset][0],p['first'])
                offset+=p['rows']
                self.assertEqual(rows[offset-1][0],p['last'])

    def test_leaflet_distribution(self):
        vendor=ROOT/'web/vendor/leaflet'
        for name,entry in json.loads((vendor/'PROVENANCE.json').read_text())['files'].items():
            self.assertEqual(hashlib.sha256((vendor/name).read_bytes()).hexdigest(),entry['sha256'])
