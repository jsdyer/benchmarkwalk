import {indexRows, lookup, point, nearby, position, links, pair, title, format, metres, csv, gpx} from './model.mjs';
import {draw, hit} from './scope.mjs';

const $ = id => document.getElementById(id);
const write = (id,value) => {$(id).textContent=value;};
const node = (tag,value,cls='') => {
  const n = document.createElement(tag);
  n.textContent=value;
  n.className=cls;
  return n;
};
function button(label, action) {
  const b=node('button',label);
  b.type='button';
  b.onclick=action;
  return b;
}
const saved = new Map();
const params = new URLSearchParams(location.search);
const tip = $('tip').textContent;
let config, edition, data, origin, selected, radius, list, nearest;
let page = 0, hover = null, points = [], geoRequest = 0;
const editionLink = id => '?gcm='+id+'&edition='+edition.date;
const feedback = value => write('feedback',value);
const message = value => write('message',value);

async function json(url) {
  const res=await fetch(url,{credentials:'omit'});
  if (!res.ok) throw Error('Missing data');
  return res.json();
}

function drawPlot() {
  if (list) points = draw($('scope'),list,selected,radius,page*config.pageSize,config.pageSize,hover);
}
const monitor = new ResizeObserver(drawPlot);
monitor.observe($('chart'));

function pick(event) {
  const rect=$('scope').getBoundingClientRect();
  return hit(points,event.clientX-rect.left,event.clientY-rect.top);
}
$('scope').onclick = e => {
  const i=pick(e);
  if (i!==null) select(i);
};
function preview(i) {
  if (i===hover) return;
  hover=i;
  $('scope').style.cursor=i===null?'default':'pointer';
  write('tip',i===null ? tip :
    list[i].row.mark+' · GCM '+list[i].row.id+' · '+position(list[i]));
  drawPlot();
}
$('scope').onpointermove = e => preview(pick(e));
$('scope').onpointerleave = () => preview(null);

function paginate(target,count,current,go) {
  const n=Math.ceil(count/config.pageSize);
  target.replaceChildren();
  target.hidden=n<2;
  if (n<2) return;
  const back=button('← Back',()=>go(current-1));
  const next=button('Next →',()=>go(current+1));
  back.disabled=current===0;
  next.disabled=current===n-1;
  target.append(back,node('span',format(current+1)+' / '+format(n)),next);
}

function rowButton(p, info, fn) {
  const b=button('',fn);
  const text=node('span',p.mark);
  text.append(node('small','GCM '+p.id+' · '+info));
  b.append(text);
  return b;
}

function renderList() {
  const cards=$('neighbours');
  cards.replaceChildren();
  const start=page*config.pageSize;
  list.slice(start,start+config.pageSize).forEach((p,i)=>{
    const index=start+i;
    const b=rowButton(p.row,position(p),()=>select(index));
    b.dataset.gcm=p.row.id;
    b.prepend(node('span',format(index+1),'num'));
    b.setAttribute('aria-current',String(p.row.id===selected?.id));
    b.onpointerenter=()=>preview(index);
    b.onpointerleave=()=>preview(null);
    cards.append(b);
  });
  paginate($('pages'),list.length,page,n=>{
    page=n;
    preview(null);
    renderList();
    drawPlot();
    cards.firstChild?.focus({preventScroll:true});
  });
  $('areaCsv').disabled=!list.length;
}

function updateSave() {
  if (!selected) return;
  const added=saved.has(selected.id);
  write('save',added?'− Remove from list':'+ Add to field list');
  $('save').setAttribute('aria-pressed',String(added));
}

function renderSaved() {
  write('savedCount','('+saved.size+')');
  write('fieldLink',saved.size ? 'Field list ('+saved.size+')' : 'Field list');
  $('empty').hidden=Boolean(saved.size);
  for (const name of ['print','csv','gpx']) $(name).disabled=!saved.size;
  const target=$('saved');
  target.replaceChildren();
  for (const p of saved.values()) {
    const li=node('li','');
    const b=rowButton(p,title(p.place),()=>openRecord(p,true));
    b.firstChild.append(node('small',pair(p).replace(',',', ')));
    const remove=button('×',()=>{
      saved.delete(p.id);
      renderSaved();
      feedback('Removed GCM '+p.id+' from the field list.');
    });
    remove.setAttribute('aria-label','Remove GCM '+p.id);
    li.append(b,remove);
    target.append(li);
  }
  updateSave();
}

function detail(offset) {
  closeMap();
  selected=offset?.row || null;
  $('selection').hidden=!selected;
  $('mapToggle').disabled=!selected;
  write('streetTitle',selected ? 'Street map · GCM '+selected.id : 'Select a record for a street map');
  $('noSelection').hidden=Boolean(selected);
  feedback('');
  if (!selected) {
    write('nearest','Nearest in this edition is GCM '+nearest.row.id+', '+metres(nearest.distance)+' away. Try a wider radius or search another location.');
    return;
  }
  const p=selected;
  write('mark',p.mark);
  write('municipality',title(p.place));
  write('gcm','GCM '+p.id);
  write('stampId','GCM '+p.id);
  write('stampText',p.mark==='NO MARKING'?'—':p.mark);
  $('stampText').setAttribute('font-size',Math.min(14,114/p.mark.length));
  write('coords',pair(p).replace(',',', '));
  write('offset',position(offset)+(offset.distance?' from centre':''));
  $('centre').disabled=p.id===origin.id;
  $('share').href=editionLink(p.id);
  for (const [id,url] of Object.entries(links(p,edition.endpoint))) {
    $(id).href=url;
    $(id).target='_blank';
    $(id).rel='noopener noreferrer';
  }
  updateSave();
}

function select(i) {
  const active=document.activeElement;
  page=Math.floor(i/config.pageSize);
  preview(null);
  detail(list[i]);
  renderList();
  drawPlot();
  if (active?.dataset?.gcm) {
    $('detail').focus({preventScroll:true});
    $('detail').scrollIntoView({block:'nearest'});
  } else if (matchMedia('(max-width:730px)').matches && $('detail').getBoundingClientRect().top<0) {
    $('detail').scrollIntoView({block:'start'});
  }
}

function focusArea(from) {
  origin=from;
  page=0;
  hover=null;
  write('tip',tip);
  ({list,nearest}=nearby(data.records,origin,radius));
  const i = from.id ? list.findIndex(p=>p.row.id===from.id) : 0;
  detail(list[i]);
  write('area',format(list.length)+(list.length===1?' record':' records'));
  write('origin','Centred on '+(origin.id?'GCM '+origin.id+' · '+title(origin.place):'your point')+
    ' · '+edition.date+' UTC');
  $('scope').setAttribute('aria-label',format(list.length)+' records within '+metres(radius)+
    ' of '+(origin.id?'GCM '+origin.id:'your point')+'. Numbered points correspond to the list.');
  drawPlot();
  renderList();
}

let map, mapRequest=0;
function closeMap() {
  mapRequest++;
  map?.remove();
  map=null;
  $('streetView').hidden=true;
  $('mapToggle').disabled=false;
  $('mapToggle').setAttribute('aria-expanded','false');
  write('mapToggle','Load street map');
  write('streetError','');
}

$('mapToggle').onclick=async()=>{
  if (map) return closeMap();
  const version=++mapRequest;
  $('mapToggle').disabled=true;
  write('mapToggle','Loading…');
  try {
    // A separate view anchored to a public record. Never send the visitor's point.
    await import('./vendor/leaflet/leaflet.js');
    if (version!==mapRequest) return;
    const L=window.L;
    const centre=[selected.lat,selected.lon];
    const area=nearby(data.records,selected,radius).list;
    $('streetView').hidden=false;
    write('streetNote',format(area.length)+' records within '+metres(radius)+' of GCM '+selected.id+
      '. Select a point to inspect it. The plotted area stays fixed as you pan.');
    map=L.map('map',{preferCanvas:true,scrollWheelZoom:false});
    const ring=L.circle(centre,{radius,weight:2,color:'#00675e',fill:false,interactive:false});
    map.fitBounds(L.latLng(centre).toBounds(radius * 2),{padding:[12,12],maxZoom:18});
    const loading='Loading street tiles…';
    write('streetError',loading);
    L.tileLayer(config.tiles,{
      maxZoom:19,updateWhenIdle:true,keepBuffer:0,
      attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).on('load',()=>{
      if (mapRequest===version && $('streetError').textContent===loading) write('streetError','');
    }).on('tileerror',()=>{
      if (mapRequest===version) write('streetError','Some streets could not load. You can still use the BC points or the distance plot.');
    }).addTo(map);
    ring.addTo(map);
    for (const {row} of area.reverse()) {
      const current=row.id===selected.id;
      const dot=L.circleMarker([row.lat,row.lon],{
        radius:current?9:5,fillOpacity:1,weight:current?3:1.3,color:current?'#663110':'white',
        fillColor:current?'#ffbe45':'#056761'
      });
      dot.bindPopup(()=>{
        const card=node('div','');
        card.append(node('strong',row.mark),node('p','GCM '+row.id+' · '+title(row.place)),
          button('Show record',()=>openRecord(row,true)));
        return card;
      }).addTo(map);
    }
    $('mapToggle').setAttribute('aria-expanded','true');
    write('mapToggle','Close street map');
    $('mapToggle').disabled=false;
  } catch {
    closeMap();
    $('streetView').hidden=false;
    write('streetNote','');
    write('streetError','Street map unavailable. Use the selected record’s OpenStreetMap link.');
  }
};

function cancelLocate() {
  geoRequest++;
  $('locate').disabled=false;
}

function openRecord(p,scroll=false) {
  cancelLocate();
  message('');
  $('matches').hidden=true;
  $('query').value='';
  $('place').value='';
  focusArea(p);
  if (scroll) {
    $('detail').focus({preventScroll:true});
    $('detail').scrollIntoView({block:'nearest'});
  }
}

function searchResults(rows,n) {
  $('matches').hidden=false;
  write('matchCount',format(rows.length)+' matches · select one to centre the plot');
  $('results').replaceChildren(...rows.slice(n*config.pageSize,(n+1)*config.pageSize)
    .map(p=>rowButton(p,title(p.place),()=>openRecord(p,true))));
  paginate($('resultPages'),rows.length,n,i=>{
    searchResults(rows,i);
    $('results').firstChild.focus({preventScroll:true});
  });
}

function search() {
  cancelLocate();
  message('');
  $('matches').hidden=true;
  const value=$('query').value.trim(), place=$('place').value;
  if (!value&&!place) return message('Enter a tablet marking, GCM, place or coordinate pair. You can also select a municipality.');
  try {
    const centre=point(value);
    if (centre) {
      $('place').value='';
      focusArea(centre);
      return;
    }
  } catch(e) {
    message(e.message);
    return;
  }
  const rows=lookup(data.records,value,place);
  if (!rows.length) return message('No matching record. Check the marking or municipality filter. The previous plot is still shown.');
  if (rows.length===1) {
    openRecord(rows[0]);
    return;
  }
  searchResults(rows,0);
}
$('search').onsubmit=e=>{e.preventDefault();search();};
$('place').onchange=()=>{
  if ($('place').value || $('query').value.trim()) search();
  else {$('matches').hidden=true;message('');}
};
$('query').oninput=()=>{cancelLocate();$('matches').hidden=true;message('');};
$('dismiss').onclick=()=>{$('matches').hidden=true;$('query').focus();};
$('centre').onclick=()=>openRecord(selected);
$('jump').onclick=()=>openRecord(nearest.row);
$('radius').onchange=()=>{
  radius=Number($('radius').value);
  const keep=selected;
  focusArea(origin);
  const i=list.findIndex(p=>p.row.id===keep?.id);
  if (i>0) select(i);
};
$('locate').onclick=()=>{
  const token=++geoRequest;
  if (!navigator.geolocation) return message('Location is unavailable. Enter latitude and longitude in the search box.');
  $('locate').disabled=true;
  message('Waiting for a location. Your position stays in this tab.');
  navigator.geolocation.getCurrentPosition(({coords})=>{
    if (token!==geoRequest) return;
    openRecord({lat:coords.latitude,lon:coords.longitude});
    message('Centred on the position reported by your device. Estimated accuracy ±'+metres(coords.accuracy)+'.');
  },()=>{
    if (token!==geoRequest) return;
    cancelLocate();
    message('No location received. You can still enter coordinates such as 49.1856, -122.6753.');
  },{timeout:12000,maximumAge:0});
};
$('save').onclick=()=>{
  const added=saved.has(selected.id);
  if (added) saved.delete(selected.id);
  else saved.set(selected.id,selected);
  renderSaved();
  feedback((added?'Removed. ':'Added. ')+saved.size+' in this tab. Export before closing or changing edition.');
};
async function copy(text,description) {
  const previous=selected;
  try {
    await navigator.clipboard.writeText(text);
    if (previous===selected) feedback(description+' copied.');
  } catch {
    if (previous===selected) feedback('Copy manually — '+text);
  }
}
$('copy').onclick=()=>copy(pair(selected).replace(',',', '),'Coordinates');
$('share').onclick=e=>{
  if (e.metaKey||e.ctrlKey||e.shiftKey||e.altKey) return;
  e.preventDefault();
  copy($('share').href,'Marker link');
};
function download(content,name,type) {
  const url=URL.createObjectURL(new Blob([content],{type}));
  const link=document.createElement('a');
  link.href=url;
  link.download='benchmark-walk-'+edition.date+'-'+name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
$('csv').onclick=()=>download(csv([...saved.values()],edition),'list.csv','text/csv;charset=utf-8');
$('gpx').onclick=()=>download(gpx([...saved.values()],edition),'list.gpx','application/gpx+xml');
$('areaCsv').onclick=()=>download(csv(list.map(p=>p.row),edition),'area.csv','text/csv;charset=utf-8');
$('print').onclick=()=>window.print();
$('edition').onchange=()=>{
  if (saved.size&&!confirm('Changing editions clears the field list. Continue?')) {
    $('edition').value=edition.date;
    return;
  }
  const q=new URLSearchParams({edition:$('edition').value});
  if (selected) q.set('gcm',selected.id);
  location.search=q;
};

async function start() {
  config=await json('./config.json');
  const requested=params.get('edition')||config.editions[0];
  if (!config.editions.includes(requested)) {
    $('load').replaceChildren('That edition is unavailable. ');
    const a=node('a','Open the current edition');
    a.href='./';
    $('load').append(a);
    return;
  }
  const prefix='./editions/'+requested+'/';
  const [info,rows]=await Promise.all([json(prefix+'manifest.json'),json(prefix+'marks.json')]);
  if (info.date!==requested) throw Error('Different edition');
  edition=info;
  data=indexRows(rows,edition);
  write('total',format(data.records.length)+' records');
  for (const id of config.editions) $('edition').add(new Option(id,id));
  $('edition').value=requested;
  $('edition').disabled=config.editions.length===1;
  $('manifest').href=prefix+'manifest.json';
  write('manifest','WFS pages and counts');
  $('place').add(new Option('All municipalities',''));
  edition.places.forEach((place,i)=>$('place').add(new Option(title(place)+' ('+format(edition.totals[i])+')',place)));
  for (const size of config.radii) $('radius').add(new Option(metres(size),size));
  radius=config.defaultRadius;
  $('radius').value=radius;
  const examples=config.examples.filter(x=>data.ids.has(x.gcm));
  for (const example of examples) {
    $('choices').append(button(example.label,()=>openRecord(data.ids.get(example.gcm))));
  }
  $('load').hidden=true;
  $('work').hidden=false;
  renderSaved();
  const target=data.ids.get(Number(params.get('gcm')));
  openRecord(target || data.ids.get(examples[0]?.gcm) || data.records[0]);
  if (params.has('gcm')&&!target) message('That GCM was not found in this edition. Showing an example instead.');
}
start().catch(()=>{
  $('load').hidden=false;
  $('work').hidden=true;
  write('load','The directory could not be loaded. Reload this page or use the GeoNetBC lookup below.');
});
