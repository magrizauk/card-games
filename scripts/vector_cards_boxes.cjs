// Measures the bounding box of every shape in an SVG sheet, in the sheet's own units.
// Used by split_vector_cards.py. Needs playwright-core (a dev dependency) and a Chromium.
const {chromium}=require('playwright-core');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage();
const svg=fs.readFileSync(process.argv[2],'utf8');
await p.setContent('<html><body style="margin:0">'+svg+'</body></html>');
const out=await p.evaluate(()=>{const s=document.querySelector('svg');const vb=s.viewBox.baseVal;
 s.setAttribute('width',vb.width);s.setAttribute('height',vb.height);s.style.display='block';
 const r0=s.getBoundingClientRect();
 const els=[...s.querySelectorAll('path,rect,circle,ellipse,polygon,polyline,line,text')];
 return {vb:[vb.x,vb.y,vb.width,vb.height],items:els.map(e=>{const r=e.getBoundingClientRect();return [e.tagName,r.x-r0.left+vb.x,r.y-r0.top+vb.y,r.width,r.height]})};});
fs.writeFileSync(process.argv[3],JSON.stringify(out));await b.close();})();
