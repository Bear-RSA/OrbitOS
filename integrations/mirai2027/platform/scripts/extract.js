const JSZip=require(process.argv[2]+'/node_modules/jszip'),fs=require('fs');
const un=s=>s.replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'");
async function sheet(f,n,hdrRow){const z=await JSZip.loadAsync(fs.readFileSync(f));
 const ssx=z.file('xl/sharedStrings.xml');const ss=ssx?(await ssx.async('string')).match(/<si>[\s\S]*?<\/si>/g).map(s=>un((s.match(/<t[^>]*>([\s\S]*?)<\/t>/g)||[]).map(t=>t.replace(/<[^>]+>/g,'')).join(''))):[];
 const x=await z.file(`xl/worksheets/sheet${n}.xml`).async('string');const rows={};
 for(const r of x.match(/<row [\s\S]*?<\/row>/g)||[]){const rn=+r.match(/r="(\d+)"/)[1];const c={};
  for(const m of r.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){const t=(m[2].match(/t="(\w+)"/)||[])[1];const b=m[3]||'';let v;
   if(t==='s')v=ss[+b.replace(/<[^>]+>/g,'')];else if(t==='inlineStr')v=un((b.match(/<t[^>]*>([\s\S]*?)<\/t>/)||[,''])[1]);else{const vv=(b.match(/<v>([^<]*)<\/v>/)||[])[1];v=vv===undefined?'':+vv;}c[m[1]]=v;}
  rows[rn]=c;}
 const h=rows[hdrRow];const out=[];for(const rn of Object.keys(rows).map(Number).sort((a,b)=>a-b)){if(rn<=hdrRow)continue;const o={};for(const [col,name] of Object.entries(h))if(rows[rn][col]!==undefined&&rows[rn][col]!=='')o[name]=rows[rn][col];if(Object.keys(o).length>2)out.push(o);}return out;}
(async()=>{const L='leads/MiraiStack/';const r={
 pipeline:await sheet(L+'MiraiStack-Revamp-Pipeline-2026-12-13.xlsx',1,4),
 down:await sheet(L+'MiraiStack-Revamp-Pipeline-2026-12-13.xlsx',4,4),
 open:await sheet(L+'MiraiStack-Open-Leads-2026-12-08.xlsx',1,4),
 opp:await sheet(L+'MiraiStack-2027-Opportunities.xlsx',1,4)};
 for(const k in r)console.log(k,r[k].length,Object.keys(r[k][0]).join(' | '));
 fs.writeFileSync(process.argv[3],JSON.stringify(r));})();
