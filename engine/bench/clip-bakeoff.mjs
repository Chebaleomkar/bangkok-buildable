// Bake-off: same workload through polygon-clipping, polyclip-ts, clipper2-ts and clipper2-js.
// Run: node bench/clip-bakeoff.mjs   (needs the three dev-only candidates installed)
import pc from 'polygon-clipping';
import * as pts from 'polyclip-ts';
import * as c2 from 'clipper2-ts';
import * as c2js from 'clipper2-js';

const plot = [[0,0],[40,0],[40,10],[55,12],[58,40],[45,62],[30,60],[28,45],[15,44],[12,62],[-3,58],[-5,20]];
const n = plot.length;
const ARC = 8;
function stadium(a, b, d) {
  const ang = Math.atan2(b[1]-a[1], b[0]-a[0]);
  const r = d / Math.cos(Math.PI / (2*ARC));
  const out = [];
  for (let i = 0; i <= ARC; i++) { const t = ang - Math.PI/2 + (i*Math.PI)/ARC; out.push([b[0]+r*Math.cos(t), b[1]+r*Math.sin(t)]); }
  for (let i = 0; i <= ARC; i++) { const t = ang + Math.PI/2 + (i*Math.PI)/ARC; out.push([a[0]+r*Math.cos(t), a[1]+r*Math.sin(t)]); }
  return out;
}
function halfPlane(a, b, t) { // rectangle covering inward distance < t of line ab (plot is CCW, inward = left)
  const L = Math.hypot(b[0]-a[0], b[1]-a[1]); const ux=(b[0]-a[0])/L, uy=(b[1]-a[1])/L; const nx=-uy, ny=ux; const B=500;
  return [[a[0]-ux*B-nx*B, a[1]-uy*B-ny*B],[b[0]+ux*B-nx*B, b[1]+uy*B-ny*B],[b[0]+ux*B+nx*t, b[1]+uy*B+ny*t],[a[0]-ux*B+nx*t, a[1]-uy*B+ny*t]];
}
function storeyShapes(k) {
  const z = 4.5 + 3.2*(k-1); const d = z <= 9 ? 2 : z < 23 ? 3 : 6;
  const shapes = [];
  for (let i = 0; i < n; i++) shapes.push(stadium(plot[i], plot[(i+1)%n], d));
  for (const [i, W] of [[0, 12], [1, 8]]) { const t = z/2 - W; if (t > 0) shapes.push(halfPlane(plot[i], plot[(i+1)%n], t)); }
  return shapes;
}
const ringArea = r => { let s=0; for (let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length]; s+=a[0]*b[1]-b[0]*a[1];} return s/2; };
const mpArea = mp => mp.reduce((s,poly)=>s+poly.reduce((t,ring,i)=>t+(i===0?1:-1)*Math.abs(ringArea(ring[ring.length-1][0]===ring[0][0]&&ring[ring.length-1][1]===ring[0][1]?ring.slice(0,-1):ring)),0),0);

const SCALE = 1e4;
const toP64 = r => r.map(([x,y]) => ({x: Math.round(x*SCALE), y: Math.round(y*SCALE)}));
const impls = {
  'polygon-clipping': shapes => mpArea(pc.difference([plot], ...shapes.map(s => [s]))),
  'polyclip-ts': shapes => mpArea(pts.difference([plot], ...shapes.map(s => [s]))),
  'clipper2-ts': shapes => {
    const sol = c2.difference([toP64(plot)], shapes.map(toP64), c2.FillRule.NonZero);
    return sol.reduce((s,p)=>s+c2.area(p),0)/SCALE/SCALE;
  },
  'clipper2-js': shapes => {
    const mk = r => r.map(([x,y]) => new c2js.Point64(Math.round(x*SCALE), Math.round(y*SCALE)));
    const sol = c2js.Clipper.Difference([mk(plot)], shapes.map(mk), c2js.FillRule.NonZero);
    return sol.reduce((s,p)=>s+c2js.Clipper.area(p),0)/SCALE/SCALE;
  },
};
const all = []; for (let k=1;k<=60;k++) all.push(storeyShapes(k));
const results = {};
for (const [name, f] of Object.entries(impls)) {
  try {
    for (let w=0;w<3;w++) all.forEach(f);
    const times = []; let areas;
    for (let r=0;r<9;r++){ const t0=performance.now(); areas = all.map(f); times.push(performance.now()-t0); }
    times.sort((a,b)=>a-b);
    results[name] = areas;
    console.log(name.padEnd(18), 'median ms/60 storeys', times[4].toFixed(2), ' sumArea', areas.reduce((a,b)=>a+b,0).toFixed(4));
  } catch (e) { console.log(name.padEnd(18), 'THREW', String(e).slice(0,120)); }
}
const names = Object.keys(results);
for (const nm of names.slice(1)) { let m=0; results[nm].forEach((a,i)=>{m=Math.max(m,Math.abs(a-results[names[0]][i]));}); console.log('max |area diff| vs', names[0], nm, m.toExponential(2)); }

// Degenerate: 40x60 rectangle minus rectangles that share whole edges with it and with each other (collinear, coincident).
const rect = [[0,0],[40,0],[40,60],[0,60]];
const strips = [[[0,0],[40,0],[40,6],[0,6]], [[0,0],[6,0],[6,60],[0,60]], [[34,0],[40,0],[40,60],[34,60]], [[0,54],[40,54],[40,60],[0,60]], [[0,6],[40,6],[40,6.25],[0,6.25]]];
for (const [name, f] of Object.entries({
  'polygon-clipping': () => mpArea(pc.difference([rect], ...strips.map(s=>[s]))),
  'polyclip-ts': () => mpArea(pts.difference([rect], ...strips.map(s=>[s]))),
  'clipper2-ts': () => c2.difference([toP64(rect)], strips.map(toP64), c2.FillRule.NonZero).reduce((s,p)=>s+c2.area(p),0)/SCALE/SCALE,
})) { try { console.log('degenerate', name.padEnd(18), f().toFixed(6), '(exact 28*47.75 = 1337)'); } catch (e) { console.log('degenerate', name, 'THREW', String(e).slice(0,160)); } }
