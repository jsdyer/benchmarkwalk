import {metres} from './model.mjs';

// The whole circular search area is visible. Bearings are true, clockwise.
export function draw(canvas, list, selected, radius, first, size, hover) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return [];
  const scale = Math.min(3, devicePixelRatio || 1);
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const ox = w / 2, oy = h / 2;
  const r = Math.min(ox, oy) - 23;
  const mint = '#99f1dc', gold = '#ffcd84', white = '#f6fbec', ink = '#082f35';
  function line(x1,y1,x2,y2,colour,width=1) {
    ctx.strokeStyle=colour;
    ctx.lineWidth=width;
    ctx.beginPath();
    ctx.moveTo(x1,y1);
    ctx.lineTo(x2,y2);
    ctx.stroke();
  }
  function circle(x,y,radius,fill,stroke,width=1) {
    ctx.beginPath();
    ctx.arc(x,y,radius,0,Math.PI*2);
    if (fill) {ctx.fillStyle=fill;ctx.fill();}
    if (stroke) {ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
  }
  function text(s,x,y,colour,px,align='center') {
    ctx.fillStyle=colour;
    ctx.font='bold '+px+'px monospace';
    ctx.textAlign=align;
    ctx.fillText(s,x,y);
  }
  for (let i=1; i<=4; i++) circle(ox,oy,r*i/4,null,i===4?'#95cac1':'#639d9666');
  for (let i=0; i<120; i++) {
    const a=i*Math.PI/60, c=Math.cos(a), s=Math.sin(a);
    const tick=i%5?2:6;
    line(ox+r*c, oy+r*s, ox+(r+tick)*c, oy+(r+tick)*s, '#96c1b3');
    if (i%15===0) {
      ctx.setLineDash([3,5]);
      line(ox,oy,ox+r*c,oy+r*s,'#98c9b37d');
      ctx.setLineDash([]);
    }
  }
  text('N',ox,oy-r-13,gold,14);
  text('S',ox,oy+r+14,white,12);
  text('E',ox+r+14,oy,white,12);
  text('W',ox-r-14,oy,white,12);
  // A quarter of the map radius is one ring interval.
  text('1 RING',2,oy+r-14,'#c5e4de',10,'left');
  text(metres(radius/4),2,oy+r+1,white,12,'left');
  line(2,oy+r+14,2+r/4,oy+r+14,white,2);
  for (let x of [2,2+r/4]) line(x,oy+r+10,x,oy+r+18,white,2);
  // Crosshair stays fixed at the chosen marker or the visitor's point.
  line(ox-9,oy,ox+9,oy,white,2);
  line(ox,oy-9,ox,oy+9,white,2);
  const pts = list.map(({row, east, north}, i) => ({
    x:ox+east*r/radius, y:oy-north*r/radius, i, row,
    numbered:i>=first && i<first+size, selected:row.id===selected?.id, over:i===hover
  }));
  const dots = pts.filter(p => !p.selected && !p.numbered && !p.over);
  const radiusPx = dots.length > 500 ? 2 : dots.length > 100 ? 3 : 4.1;
  for (const p of dots) circle(p.x,p.y,radiusPx,mint,ink,1);
  const highlights=pts.filter(p=>p.selected||p.numbered||p.over)
    .sort((a,b)=>Number(a.selected)-Number(b.selected)||Number(a.over)-Number(b.over)||b.i-a.i);
  for (const p of highlights) {
    const colour = p.selected ? gold : p.over ? white : mint;
    const large = p.selected || p.over;
    const px = p.i<99 ? 10 : p.i<999 ? 13 : 15;
    const rr = large ? px+1 : px;
    if (large) circle(p.x,p.y,rr+3,ink,colour,1.5);
    circle(p.x,p.y,rr,colour,ink,1.5);
    text(p.i+1,p.x,p.y+.4,ink,p.i<999?11:10);
  }
  // Label the active point and use the side margins for nearby markings.
  const labels=[];
  for (const p of [...highlights].reverse()) {
    if (p.selected && hover!==null && !p.over) continue;
    if (!p.selected && !p.over && (w<470 || labels.length>=5 || p.row.mark==='NO MARKING')) continue;
    const s = p.selected || p.over ? 'GCM '+p.row.id : p.row.mark;
    const width = s.length*7.3+16, height=23;
    const dirs = p.x>=ox ? [1,-1] : [-1,1];
    let ok=false;
    for (const side of dirs) {
      if (ok) break;
      for (const dy of [-15,14,-46,51,-80,84]) {
        const x=(p.x+side*(Math.max(32,w*.065)+width/2)), y=p.y+dy;
        if (x-width/2<2||x+width/2>w-2||y<17||y>h-18) continue;
        if (x-width/2<64 && y>oy+r-32) continue;
        if (labels.some(l=>Math.abs(x-l.x)<(width+l.width)/2+5 && Math.abs(y-l.y)<height+6)) continue;
        if (!p.over && pts.some(q=>Math.abs(x-q.x)<width/2+10&&Math.abs(y-q.y)<height/2+10)) continue;
        const c = p.selected ? gold : '#c3edde';
        line(p.x+side*13,p.y,x-side*width/2,y,c);
        ctx.fillStyle='#062c31';
        ctx.fillRect(x-width/2,y-height/2,width,height);
        text(s,x,y+.2,c,12);
        labels.push({x,y,width});
        ok=true;
        break;
      }
    }
  }
  if (!pts.length) text('No points in range',ox,oy-30,white,13);
  return pts;
}

export function hit(points,x,y) {
  let chosen=null, closest=16;
  for (const p of points) {
    const d=Math.hypot(p.x-x,p.y-y);
    if (d<closest) {chosen=p.i;closest=d;}
  }
  return chosen;
}
