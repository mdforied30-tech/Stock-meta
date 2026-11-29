(()=>{
const $=id=>document.getElementById(id);
const TL=200,KL=50;
let items=[],cur=-1,shareMode=false,pending=[];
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
async function build(it){
 const m=meta(it);
 if(it.kind==='svg')return enc(svgWrite(await it.file.text(),m));
 const buf=await it.file.arrayBuffer();
 if(it.kind==='jpg')return jpegWrite(buf,m);
 if(it.kind==='png')return pngWrite(buf,m);
 throw new Error('এই ফরম্যাটে সরাসরি লেখা যায় না, CSV ব্যবহার করুন');
}

const P=(window.Capacitor&&window.Capacitor.Plugins)||{};
const b64=u8=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(new Blob([u8]))});
async function out(name,u8){
 if(P.Filesystem&&!shareMode){
  try{await P.Filesystem.writeFile({path:'StockMeta/'+name,data:await b64(u8),directory:'DOCUMENTS',recursive:true});return}catch(e){shareMode=true}
 }
 if(P.Filesystem&&P.Share){
  const r=await P.Filesystem.writeFile({path:'StockMeta/'+name,data:await b64(u8),directory:'CACHE',recursive:true});
  pending.push(r.uri);return;
 }
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([u8]));a.download=name;a.click();
}
async function flush(){
 if(pending.length){const f=pending;pending=[];await P.Share.share({title:'Stock Meta',files:f})}
}
const msg=t=>$('msg').textContent=t;

function render(){
 $('grid').innerHTML='';
 items.forEach((it,i)=>{
  const d=document.createElement('div');d.className='th'+(i===cur?' sel':'');
  if(it.kind!=='other'){const im=document.createElement('img');im.src=it.url;d.appendChild(im)}else d.textContent=it.ext.toUpperCase();
  if(it.done){const c=document.createElement('i');c.textContent='✓';d.appendChild(c)}
  d.onclick=()=>{store();cur=i;load();render()};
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
 $('fname').textContent=it.file.name;
 $('title').value=it.title;$('desc').value=it.desc;$('kw').value=it.kw;$('tags').value=it.tags;
 stars();counts();
}
['title','kw'].forEach(id=>$(id).addEventListener('input',counts));

$('add').onclick=()=>$('pick').click();
$('pick').onchange=e=>{
 for(const f of e.target.files){
  const ext=(f.name.split('.').pop()||'').toLowerCase();
  const kind=['jpg','jpeg'].includes(ext)?'jpg':ext==='png'?'png':ext==='svg'?'svg':'other';
  items.push({file:f,ext,kind,url:kind==='other'?'':URL.createObjectURL(f),title:'',desc:'',kw:'',tags:'',rating:0,done:false});
 }
 e.target.value='';
 if(cur<0&&items.length)cur=0;
 load();render();
};
$('copy').onclick=()=>{
 store();const s=items[cur];
 items.forEach(it=>{it.kw=s.kw;it.tags=s.tags;it.rating=s.rating});
 msg('কিওয়ার্ড, হ্যাশট্যাগ ও রেটিং সব ছবিতে কপি হয়েছে');
};
async function saveItem(it){
 try{await out(it.file.name,await build(it));it.done=true;return true}
 catch(e){msg(it.file.name+': '+e.message);return false}
}
$('saveOne').onclick=async()=>{
 store();const it=items[cur];
 if(parseKw(it.kw).length>KL||it.title.length>TL)return msg('Title বা Keyword লিমিট ছাড়িয়েছে');
 if(await saveItem(it)){await flush();msg('সেভ হয়েছে: '+it.file.name+(shareMode?'':'\nফোল্ডার: Documents/StockMeta'))}
 render();
};
$('saveAll').onclick=async()=>{
 store();let ok=0,skip=[];
 for(const it of items){
  if(it.kind==='other'||!it.title.trim()){skip.push(it.file.name);continue}
  if(await saveItem(it))ok++;
 }
 await flush();render();
 msg(ok+'টি সেভ হয়েছে'+(skip.length?'\nবাদ (Title নেই বা ফরম্যাট সাপোর্ট নেই): '+skip.join(', '):''));
};
$('csv').onclick=async()=>{
 store();
 const q=s=>'"'+s.replace(/"/g,'""')+'"';
 const rows=['Filename,Title,Keywords,Category,Releases'];
 items.forEach(it=>{const m=meta(it);rows.push([q(it.file.name),q(m.title),q(m.kw.join(',')),'',''].join(','))});
 await out('adobe_stock.csv',cat(new Uint8Array([0xEF,0xBB,0xBF]),enc(rows.join('\r\n'))));
 await flush();msg('CSV তৈরি হয়েছে');
};
})();
