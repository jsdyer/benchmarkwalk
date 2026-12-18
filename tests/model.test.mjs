import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {indexRows, lookup, point, nearby, relative, position, links, csv, gpx} from '../web/model.mjs';
import {hit} from '../web/scope.mjs';

const read=name=>JSON.parse(readFileSync(new URL('../web/editions/2026-12-18/'+name+'.json',import.meta.url)));
const meta=read('manifest');
const {records,ids}=indexRows(read('marks'),meta);
const example=ids.get(415133);

test('a province-wide snapshot keeps repeated markings and coincident points separate',()=>{
  assert.equal(records.length,63473);
  assert.equal(ids.size,meta.count);
  assert.equal(lookup(records,'no marking').filter(p=>p.mark==='NO MARKING').length,10375);
  assert.equal(lookup(records,'','LANGLEY TOWNSHIP').length,1364);
  assert.equal(lookup(records,'88h 4682')[0].id,415133);
  assert.equal(lookup(records,'GCM 26')[0].place,'DAWSON CREEK');
  assert.equal(lookup(records,'GCM 26','VICTORIA').length,0);
  assert.equal(lookup(records,'---').length,0);
  assert.equal(relative(ids.get(369140),ids.get(801027)).bearing,null);
  const box=records.filter(p=>p.lat>=49.11&&p.lat<=49.21&&p.lon>=-122.69&&p.lon<=-122.56);
  assert.equal(box.length,574);
  assert.equal(box.filter(p=>p.place==='LANGLEY TOWNSHIP').length,457);
});

test('user positions require decimal latitude then longitude',()=>{
  assert.equal(point('Vancouver'),null);
  for(const s of ['-122,49','51,Infinity','51,','1,2,3','-90.5,1','1,200','0,0x1']) assert.throws(()=>point(s));
  assert.deepEqual(point(' 49.1, -123.4 '),{lat:49.1,lon:-123.4});
});

test('true bearings and great circle offsets agree with cardinal directions',()=>{
  const zero={lat:0,lon:0};
  const east=relative(zero,{lat:0,lon:1});
  assert.ok(Math.abs(east.east-111195.08)<0.1);
  assert.equal(east.bearing,90);
  assert.equal(relative(zero,{lat:-1,lon:0}).bearing,180);
  assert.equal(relative(zero,{lat:1,lon:0}).bearing,0);
  assert.equal(relative(zero,{lat:0,lon:-1}).bearing,270);
  assert.equal(relative(zero,zero).bearing,null);
});

test('Langley includes centre, stable neighbours and nearest outside a short radius',()=>{
  assert.equal(nearby(records,example,1000).list.length,29);
  const {list}=nearby(records,example,500);
  assert.deepEqual(list.map(p=>p.row.id),[415133,41210,379230,872291]);
  assert.equal(position(list[1]),'147 m · 240° SW');
  assert.equal(position(list[0]),'At centre');
  assert.equal(nearby(records,example,146).list.length,1);
  const elsewhere=nearby(records,{lat:0,lon:0},500);
  assert.ok(!elsewhere.list.length && elsewhere.nearest.distance>500);
  assert.equal(links(example,meta.endpoint).names,'https://coolcode.ca/bcplacenames/#near=49.185609,-122.675335&km=10');
});

test('exports quote formulas, preserve coordinates and escape GPX content',()=>{
  const fake={...example,mark:'=<x>,"&'};
  assert.ok(csv([fake],meta).includes(`"'=<x>,""&"`));
  assert.ok(csv([fake],meta).includes('"-122.67533479"'));
  const xml=gpx([fake],meta);
  assert.ok(xml.includes('=&lt;x&gt;,"&amp;'));
  assert.ok(xml.includes('GCM_NUMBER=415133'));
  assert.ok(!xml.includes('<rte>'));
});

test('a new municipality and ID work without editing example lists',()=>{
  const data=indexRows([[9999999,'FIELD',0,49,-122]],{places:['TEST AREA'],count:1});
  assert.equal(lookup(data.records,'FIELD','TEST AREA')[0].id,9999999);
  assert.throws(()=>indexRows([],{count:2}));
  const r=[10,'a',0,49,-122];
  assert.throws(()=>indexRows([r,r],{count:2,places:['TEST']}));
});

test('pointer hit is bounded and chooses the closest plotted record',()=>{
  const p=[{x:20,y:30,i:3},{x:23,y:30,i:4}];
  assert.equal(hit(p,22,30),4);
  assert.equal(hit(p,40,30),null);
});
