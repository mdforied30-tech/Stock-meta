(()=>{
const $=id=>document.getElementById(id);
const TL=200,KL=50;
let items=[],cur=-1,dir='';
const enc=s=>new TextEncoder().encode(s);
const cat=(...a)=>{const n=a.reduce((s,x)=>s+x.length,0),o=new Uint8Array(n);let p=0;for(const x of a){o.set(x,p);p+=x.length}return o};
const u16=n=>new Uint8Array([(n>>8)&255,n&255]);
const u32=n=>new Uint8Array([(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255]);
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const T=(()=>{const t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc=d=>{let c=0xFFFFFFFF;for(let i=0;i<d.length;i++)c=T[(c^d[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0};
const parseKw=s=>{const seen=new Set(),o=[];s.split(/[,\n]+/).map(x=>x.replace(/^#/,'').trim()).filter(Boolean).forEach(k=>{const l=k.toLowerCase();if(!seen.has(l)){seen.add(l);o.push(k)}});return o};

function xmp(m){
 const li=m.kw.map(k=>`<rdf:li>${esc(k)}</rdf:li>`).join('');
 return `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:Rating="${m.rating}"><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${esc(m.title)}</rdf:li></rdf:Alt></dc:title><dc:description><rdf:Alt><rdf:li xml:lang="x-default">${esc(m.desc)}</rdf:li></rdf:Alt></dc:description><dc:subject><rdf:Bag>${li}</rdf:Bag></dc:subject></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
}
function iptc(m){
 const ds=(r,d,data)=>cat(new Uint8Array([0x1C,r,d]),u16(data.length),data);
 const p=[ds(1,90,new Uint8Array([0x1B,0x25,0x47])),ds(2,0,u16(4))];
 if(m.title)p.push(ds(2,5,enc(m.title)));
 m.kw.forEach(k=>p.push(ds(2,25,enc(k).slice(0,64))));
 if(m.desc)p.push(ds(2,120,enc(m.desc).slice(0,2000)));
 let d=cat(...p);const n=d.length;if(n%2)d=cat(d,new Uint8Array([0]));
 return cat(enc('Photoshop 3.0\0'),enc('8BIM'),u16(0x0404),new Uint8Array([0,0]),u32(n),d);
}
function jpegWrite(buf,m){
 const b=new Uint8Array(buf);
 if(b[0]!==0xFF||b[1]!==0xD8)throw new Error('JPEG ফাইল না');
 const app=(mk,d)=>cat(new Uint8Array([0xFF,mk]),u16(d.length+2),d);
 const nw=[app(0xE1,cat(enc('http://ns.adobe.com/xap/1.0/\0'),enc(xmp(m)))),app(0xED,iptc(m))];
 const out=[b.subarray(0,2)];let p=2,ins=false;
 while(p+4<=b.length&&b[p]===0xFF){
  const mk=b[p+1];if(mk===0xDA)break;
  const len=(b[p+2]<<8)|b[p+3],seg=b.subarray(p,p+2+len),isApp=mk>=0xE0&&mk<=0xEF;
  if(!isApp&&!ins){out.push(...nw);ins=true}
  const hd=String.fromCharCode(...seg.subarray(4,32));
  const old=(mk===0xE1&&hd.startsWith('http://ns.adobe.com/xap/1.0/'))||(mk===0xED&&hd.startsWith('Photoshop 3.0'));
  if(!old)out.push(seg);
  p+=2+len;
 }
 if(!ins)out.push(...nw);
 out.push(b.subarray(p));
 return cat(...out);
}
function pngWrite(buf,m){
 const b=new Uint8Array(buf);
 if(String.fromCharCode(...b.subarray(1,4))!=='PNG')throw new Error('PNG ফাইল না');
 const dv=new DataView(b.buffer,b.byteOffset,b.byteLength),key='XML:com.adobe.xmp';
 const chunk=(t,d)=>{const td=cat(enc(t),d);return cat(u32(d.length),td,u32(crc(td)))};
 const ni=chunk('iTXt',cat(enc(key),new Uint8Array(5),enc(xmp(m))));
 const out=[b.subarray(0,8)];let p=8,done=false;
 while(p<b.length){
  const len=dv.getUint32(p),t=String.fromCharCode(...b.subarray(p+4,p+8)),end=p+12+len;
  if(t==='iTXt'&&String.fromCharCode(...b.subarray(p+8,p+8+key.length))===key){p=end;continue}
  out.push(b.subarray(p,end));
  if(t==='IHDR'&&!done){out.push(ni);done=true}
  p=end;
 }
 return cat(...out);
}
function svgWrite(txt,m){
 const doc=new DOMParser().parseFromString(txt,'image/svg+xml');
 if(doc.querySelector('parsererror'))throw new Error('SVG পড়া যায়নি');
 [...doc.documentElement.children].filter(e=>['title','desc','metadata'].includes(e.localName)).forEach(e=>e.remove());
 const s=new XMLSerializer().serializeToString(doc);
 const li=m.kw.map(k=>`<rdf:li>${esc(k)}</rdf:li>`).join('');
 const md=`<title>${esc(m.title)}</title><desc>${esc(m.desc)}</desc><metadata><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:dc="http://purl.org/dc/elements/1.1/"><rdf:Description rdf:about=""><dc:title>${esc(m.title)}</dc:title><dc:description>${esc(m.desc)}</dc:description><dc:subject><rdf:Bag>${li}</rdf:Bag></dc:subject></rdf:Description></rdf:RDF></metadata>`;
 return s.replace(/<svg\b[^>]*>/,t=>t.endsWith('/>')?t:t+md);
}
const meta=it=>({title:it.title.trim(),desc:(it.desc.trim()+(it.tags.trim()?' '+it.tags.trim():'')).trim(),kw:parseKw(it.kw),rating:it.rating});
function buildBytes(it,old){
 const m=meta(it);
 if(it.kind==='svg')return enc(svgWrite(new TextDecoder().decode(old),m));
 if(it.kind==='jpg')return jpegWrite(old,m);
 if(it.kind==='png')return pngWrite(old,m);
 throw new Error('এই ফরম্যাটে সরাসরি লেখা যায় না, CSV ব্যবহার করুন');
}
function readMeta(u8,kind){
 const t=new TextDecoder('utf-8').decode(kind==='svg'?u8:u8.subarray(0,300000));
 const g=re=>{const m=t.match(re);return m?m[1]:''};
 const un=s=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
 const title=un(g(/<dc:title>(?:<rdf:Alt>\s*<rdf:li[^>]*>)?([^<]*)/));
 const desc=un(g(/<dc:description>(?:<rdf:Alt>\s*<rdf:li[^>]*>)?([^<]*)/));
 const sub=g(/<dc:subject>([\s\S]*?)<\/dc:subject>/);
 const kw=[...sub.matchAll(/<rdf:li[^>]*>([^<]*)<\/rdf:li>/g)].map(x=>un(x[1]));
 const rating=+g(/xmp:Rating="(\d)"/)||0;
 return{title,desc,kw,rating};
}

const P=(window.Capacitor&&window.Capacitor.Plugins)||{};
const FS=P.Filesystem,DIR='EXTERNAL_STORAGE';
const b64=u8=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(new Blob([u8]))});
async function readBytes(path){
 const r=await FS.readFile({path,directory:DIR});
 const bin=atob(r.data),u=new Uint8Array(bin.length);
 for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
 return u;
}
async function writeBytes(path,u8){
 await FS.writeFile({path,data:await b64(u8),directory:DIR,recursive:true});
}
const join=(d,n)=>d?d+'/'+n:n;
const msg=t=>$('msg').textContent=t;
const isImg=n=>/\.(jpe?g|png|svg|eps|ai)$/i.test(n);

function addItem(f,path){
 let i=items.findIndex(x=>x.path===path);
 if(i<0){
  const ext=(f.name.split('.').pop()||'').toLowerCase();
  const kind=['jpg','jpeg'].includes(ext)?'jpg':ext==='png'?'png':ext==='svg'?'svg':'other';
  items.push({path,name:f.name,ext,kind,url:f.uri?window.Capacitor.convertFileSrc(f.uri):'',title:'',desc:'',kw:'',tags:'',rating:0,done:false,loaded:false});
  i=items.length-1;
 }
 return i;
}
let gal=[],folder='',shown=60;
async function scan(p,depth,out){
 let r;try{r=await FS.readdir({path:p,directory:DIR})}catch(e){return}
 for(const f of r.files){
  if(f.name.startsWith('.'))continue;
  const path=join(p,f.name);
  if(f.type==='directory'){if(depth<4)await scan(path,depth+1,out)}
  else if(/\.(jpe?g|png|svg)$/i.test(f.name))out.push({name:f.name,path,uri:f.uri,mtime:f.mtime||0,folder:p});
 }
}
async function loadGallery(){
 if(!FS){$('gal').textContent='এটা APK অ্যাপে চালান।';return}
 $('gal').textContent='ছবি খোঁজা হচ্ছে...';
 const out=[];
 for(const r of ['DCIM','Pictures','Download'])await scan(r,0,out);
 if(!out.length){
  $('gal').textContent='কোনো ছবি পাওয়া যায়নি। Settings → Apps → Stock Meta → Permissions → Files and media → "Allow management of all files" চালু করে অ্যাপ আবার খুলুন।';
  return;
 }
 gal=out.sort((a,b)=>b.mtime-a.mtime);folder='';shown=60;
 drawChips();drawGal();
}
function drawChips(){
 const c={};gal.forEach(f=>c[f.folder]=(c[f.folder]||0)+1);
 $('chips').innerHTML='';
 const mk=(label,val)=>{
  const b=document.createElement('button');b.textContent=label;if(folder===val)b.className='on';
  b.onclick=()=>{folder=val;shown=60;drawChips();drawGal()};$('chips').appendChild(b);
 };
 mk('সব ('+gal.length+')','');
 Object.keys(c).sort().forEach(k=>mk(k.split('/').pop()+' ('+c[k]+')',k));
}
function drawGal(){
 const list=gal.filter(f=>!folder||f.folder===folder);
 $('gal').innerHTML='';
 list.slice(0,shown).forEach(f=>{
  const d=document.createElement('div');d.className='gt'+(items.some(x=>x.path===f.path)?' on':'');
  const im=document.createElement('img');im.loading='lazy';im.decoding='async';im.src=window.Capacitor.convertFileSrc(f.uri);d.appendChild(im);
  if(d.classList.contains('on')){const c=document.createElement('i');c.textContent='✓';d.appendChild(c)}
  d.onclick=async()=>{
   store();
   const i=items.findIndex(x=>x.path===f.path);
   if(i>=0){
    items.splice(i,1);cur=items.length?Math.min(cur,items.length-1):-1;
    if(cur>=0)await select(cur);else{load();render()}
   }else await select(addItem(f,f.path));
   drawGal();
  };
  $('gal').appendChild(d);
 });
 if(list.length>shown){
  const b=document.createElement('button');b.className='full';b.textContent='আরও দেখুন';
  b.onclick=()=>{shown+=60;drawGal()};$('gal').appendChild(b);
 }
}
$('refresh').onclick=loadGallery;

function render(){
 $('grid').innerHTML='';
 items.forEach((it,i)=>{
  const d=document.createElement('div');d.className='th'+(i===cur?' sel':'');
  if(it.url&&it.kind!=='other'){const im=document.createElement('img');im.src=it.url;d.appendChild(im)}else d.textContent=it.ext.toUpperCase();
  if(it.done){const c=document.createElement('i');c.textContent='✓';d.appendChild(c)}
  d.onclick=()=>{store();select(i)};
  $('grid').appendChild(d);
 });
 $('bar').hidden=!items.length;
}
function stars(){
 $('stars').innerHTML='';
 for(let i=1;i<=5;i++){
  const s=document.createElement('span');s.textContent='★';
  if(items[cur]&&i<=items[cur].rating)s.className='on';
  s.onclick=()=>{const it=items[cur];it.rating=it.rating===i?0:i;stars()};
  $('stars').appendChild(s);
 }
}
function counts(){
 const t=$('title').value.length,k=parseKw($('kw').value).length;
 $('tc').textContent=t+'/'+TL;$('tc').className=t>TL?'bad':'';
 $('kc').textContent=k+'/'+KL;$('kc').className=k>KL?'bad':'';
}
function store(){
 const it=items[cur];if(!it)return;
 it.title=$('title').value;it.desc=$('desc').value;it.kw=$('kw').value;it.tags=$('tags').value;
}
function load(){
 const it=items[cur];$('ed').hidden=!it;if(!it)return;
 $('fname').textContent=it.path;
 $('title').value=it.title;$('desc').value=it.desc;$('kw').value=it.kw;$('tags').value=it.tags;
 stars();counts();
}
async function select(i){
 cur=i;const it=items[i];
 if(!it.loaded&&it.kind!=='other'){
  it.loaded=true;
  try{
   const m=readMeta(await readBytes(it.path),it.kind);
   if(m.title||m.kw.length||m.desc){it.title=m.title;it.desc=m.desc;it.kw=m.kw.join(', ');it.rating=m.rating}
  }catch(e){}
 }
 load();render();
}
['title','kw'].forEach(id=>$(id).addEventListener('input',counts));

$('copy').onclick=()=>{
 store();const s=items[cur];
 items.forEach(it=>{it.kw=s.kw;it.tags=s.tags;it.rating=s.rating});
 msg('কিওয়ার্ড, হ্যাশট্যাগ ও রেটিং সব ছবিতে কপি হয়েছে');
};
async function saveItem(it){
 const old=await readBytes(it.path);
 if($('bak').checked)await writeBytes('StockMetaBackup/'+it.name,old);
 await writeBytes(it.path,buildBytes(it,old));
 const chk=readMeta(await readBytes(it.path),it.kind);
 it.done=true;it.loaded=true;
 return chk;
}
$('saveOne').onclick=async()=>{
 store();const it=items[cur];
 if(parseKw(it.kw).length>KL||it.title.length>TL)return msg('Title বা Keyword লিমিট ছাড়িয়েছে');
 try{
  const c=await saveItem(it);
  msg('✔ একই ফাইলে সেভ হয়েছে:\n'+it.path+'\nফাইলে পাওয়া Title: '+(c.title||'(নেই)')+'\nKeywords: '+c.kw.length+'টি, Rating: '+c.rating);
 }catch(e){msg(it.name+': '+(e.message||e))}
 render();
};
$('saveAll').onclick=async()=>{
 store();let ok=0,bad=[];
 for(const it of items){
  if(it.kind==='other'||!it.title.trim()){bad.push(it.name);continue}
  try{await saveItem(it);ok++}catch(e){bad.push(it.name)}
 }
 render();
 msg(ok+'টি ছবিতে সরাসরি সেভ হয়েছে'+(bad.length?'\nবাদ (Title নেই/সাপোর্ট নেই/এরর): '+bad.join(', '):''));
};
$('csv').onclick=async()=>{
 store();
 const q=s=>'"'+s.replace(/"/g,'""')+'"';
 const rows=['Filename,Title,Keywords,Category,Releases'];
 items.forEach(it=>{const m=meta(it);rows.push([q(it.name),q(m.title),q(m.kw.join(',')),'',''].join(','))});
 try{
  await writeBytes('Download/adobe_stock.csv',cat(new Uint8Array([0xEF,0xBB,0xBF]),enc(rows.join('\r\n'))));
  msg('CSV সেভ হয়েছে: Download/adobe_stock.csv');
 }catch(e){msg(e.message||e)}
};
loadGallery();
})();
