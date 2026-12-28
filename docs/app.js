import {lookUp,coverUrl,recordUrl,plain} from "./lookup.js";

// Previews of pull requests, and local copies, use sample books and never touch a real library.
const PREVIEW=location.pathname.includes("/preview/")||["localhost","127.0.0.1"].includes(location.hostname);
const api=await import(PREVIEW?"./sample.js":"./backend.js");

const $=i=>document.getElementById(i),say=t=>$("msg").textContent=t;
function el(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
let shelves={},loaded=false,draft=null,n=0,work,box,drag,cuts=null,mode="lib",pics=false,room=null,kase=null,pick=null;
// The same list is in supabase/functions/read-spines/index.ts. Older books keep any other category they have.
const CATEGORIES=["Architecture","Art","Biography & memoir","Business","Children’s","Comics","Cooking","Crime & mystery","Design","Essays","Fantasy","Fiction","Film & music","Gardening & nature","Health","History","Language & reference","Magazine","Philosophy","Photography","Poetry & drama","Politics & society","Psychology","Religion","Science","Science fiction","Technology","Travel","Urban planning","Other"];
function categories(e,v){e.replaceChildren(...[...new Set(["",v,...CATEGORIES])].map(c=>{const o=el("option",c||"None");o.value=c;return o}));e.value=v}
const HUES=["#5b1a20","#1e4334","#1f2f4c","#7b4a22","#3b2417","#4a4a2a","#6d2f1a","#2f3f45"];
const hash=s=>{let h=7;for(const c of s||"")h=(h*31+c.charCodeAt(0))>>>0;return h};
const hue=b=>HUES[hash((b.title||"")+(b.author||""))%HUES.length];
const norm=s=>String(s||"").trim().toLowerCase(),num=(a,b)=>a-b,plural=(k,w)=>`${k} ${w}${k===1?"":"s"}`;
const where=s=>`${s.room}, bookshelf ${s.bookcase}, row ${s.shelf}`;
const key=s=>encodeURIComponent(s.room.toLowerCase()).replace(/[^a-z0-9]/g,"_")+`-${s.bookcase}-${s.shelf}`;
const all=()=>Object.entries(shelves).flatMap(([id,s])=>s.books.map((b,i)=>({...b,id,i,s,room:s.room})));
const inRoom=r=>Object.entries(shelves).filter(([,s])=>norm(s.room)===r).map(([id,s])=>({...s,id})).sort((a,b)=>a.bookcase-b.bookcase||a.shelf-b.shelf);
const roomKeys=()=>[...new Set(Object.values(shelves).map(s=>norm(s.room)))].sort();
const flat=b=>b.dir==="across"&&b.x1>b.x0&&b.y1>b.y0&&(b.x1-b.x0)*(b.ar||6)>(b.y1-b.y0)*1.3;
function view(id){for(const v of ["gate","home","lib","crop","review","done"])$(v).hidden=v!==id;scrollTo(0,0)}

/* Home: each library is a stone bay holding its real books */
function bay(rows){
 const P="M22 330V150C22 92 82 62 170 30C258 62 318 92 318 150V330Z",id="c"+Math.random().toString(36).slice(2);let g="";
 [118,186,254,322].forEach((y,r)=>{let x=36+(r?0:44);const end=r?304:262;
  for(const b of rows[r]?.books||[]){const h=hash(b.title),w=9+h%9,t=36+h%14;if(x+w>end)break;const c=hue(b);
   g+=`<rect x="${x}" y="${y-t}" width="${w}" height="${t}" fill="${c}"/><rect x="${x}" y="${y-t}" width="2" height="${t}" fill="#fff" opacity=".2"/><path d="M${x} ${y-t+6}h${w}M${x} ${y-7}h${w}" stroke="#d3ad5a"/>`;x+=w+1}
  g+=`<rect x="20" y="${y}" width="300" height="8" fill="#7a4e2c"/><rect x="20" y="${y+8}" width="300" height="7" fill="#000" opacity=".4"/>`});
 return `<svg viewBox="0 0 340 346" aria-hidden="true"><defs><clipPath id="${id}"><path d="${P}"/></clipPath><linearGradient id="${id}s" x2="1" y2="1"><stop stop-color="#efece4"/><stop offset="1" stop-color="#9c9588"/></linearGradient></defs><path d="M2 340V146C2 78 74 44 170 8C266 44 338 78 338 146V340Z" fill="url(#${id}s)" stroke="#6f685c"/><path d="M12 336V148C12 85 78 53 170 19C262 53 328 85 328 148V336" fill="none" stroke="#7d7568" stroke-width="3"/><g clip-path="url(#${id})"><rect width="340" height="346" fill="#2a190c"/>${g}<path d="${P}" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="16"/></g><rect x="0" y="330" width="340" height="16" fill="#bdb6a8" stroke="#6f685c"/></svg>`;
}
function render(){
 const books=all(),q=norm($("q").value),cat=mode==="cat"||!!q,rk=roomKeys();
 $("m-lib").setAttribute("aria-pressed",!cat);$("m-cat").setAttribute("aria-pressed",cat);
 $("bays").hidden=cat;$("cat").hidden=!cat;
 const k=$("sort").value,found=books.filter(b=>`${b.title} ${b.author} ${b.category}`.toLowerCase().includes(q));
 $("count").textContent=q?plural(found.length,"book")+" found":loaded?plural(books.length,"book")+" in "+(rk.length===1?"1 library":rk.length+" libraries"):"Your libraries";
 $("rooms").replaceChildren(...rk.map(r=>{const o=el("option");o.value=inRoom(r)[0].room;return o}));
 if(!cat){
  $("bays").replaceChildren(...rk.map(r=>{const rows=inRoom(r),b=el("button",null,"bay"),p=el("span",null,"plate");b.innerHTML=bay(rows);p.append(el("b",rows[0].room,"cas"),el("span",plural(new Set(rows.map(s=>s.bookcase)).size,"bookshelf").replace("shelfs","shelves")+", "+plural(rows.reduce((t,s)=>t+s.books.length,0),"book")));b.append(p);b.onclick=()=>open(r);return b}));
  if(!rk.length&&loaded){const d=el("div",null,"bay"),p=el("span",null,"plate");d.innerHTML=bay([]);p.append(el("b","Empty shelves","cas"),el("span","Photograph a row to fill them"));d.append(p);$("bays").append(d)}
  return}
 const label=b=>k==="year"?String(b.year||"Year unknown"):k==="title"?((b.title.replace(/^(the|an?)\s+/i,"")[0]||"#").toUpperCase()):(b[k]||(k==="author"?"Unknown author":"Uncategorized"));
 const g={};for(const b of found)(g[label(b)]??=[]).push(b);
 $("list").replaceChildren(...Object.keys(g).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).map(h=>{const d=el("div",null,"group");d.append(el("h3",h));
  g[h].sort((a,b)=>a.title.localeCompare(b.title)).forEach(b=>{const x=el("button",null,"hit"),i=el("i"),t=el("span");i.style.background=hue(b);t.append(el("b",b.title,"cas"),el("span",[b.author||"Unknown author",b.year].filter(Boolean).join(", ")),el("span",`${where(b.s)}, book ${b.i+1}`));x.append(i,t);x.onclick=()=>open(norm(b.room),b.s.bookcase,{id:b.id,i:b.i});d.append(x)});return d}));
 if(!found.length)$("list").append(el("p",books.length?"No book matches that search. Try part of the title or the author’s surname.":"The catalogue fills up as you save rows."));
}
$("m-lib").onclick=()=>{mode="lib";$("q").value="";render()};$("m-cat").onclick=()=>{mode="cat";render()};
$("q").oninput=$("sort").onchange=render;

/* Library > bookshelf > row */
function open(r,c,p){room=r;kase=c??inRoom(r)[0].bookcase;pick=p||null;view("lib");drawLib(true);if(p)requestAnimationFrame(()=>{const b=document.querySelector("#rows .on");b?.scrollIntoView({block:"center",inline:"center"})})}
$("up").onclick=()=>{say("");room=null;view("home");render()};
function drawLib(enter){
 const rows=inRoom(room);if(!rows.length){room=null;view("home");render();return}
 const cs=[...new Set(rows.map(s=>s.bookcase))];if(!cs.includes(kase))kase=cs[0];
 $("lname").textContent=rows[0].room;$("lsum").textContent=plural(rows.reduce((t,s)=>t+s.books.length,0),"book");
 $("v-draw").setAttribute("aria-pressed",!pics);$("v-pic").setAttribute("aria-pressed",pics);
 $("tabs").replaceChildren(...cs.map(c=>{const b=el("button","Bookshelf "+c);b.setAttribute("aria-pressed",c===kase);b.onclick=()=>{kase=c;pick=null;drawLib(true)};return b}));
 $("rows").replaceChildren(...rows.filter(s=>s.bookcase===kase).map((s,ri)=>{
  const w=el("div"),sh=el("div",null,"shelf");w.dataset.id=s.id;
  const bind=(e,i)=>{e.setAttribute("aria-label",[s.books[i].title,s.books[i].author].filter(Boolean).join(", "));e.dataset.i=i;if(pick?.id===s.id&&pick.i===i)e.classList.add("on");e.onclick=()=>choose(s,i)};
  if(pics){
   if(!s.photo)sh.append(el("p","No photo was stored for this row.","none"));
   else{const p=el("div",null,"pic"),im=el("img");api.photoUrl(s.photo).then(u=>im.src=u,()=>say("Couldn’t load the photo. Check your connection."));im.alt="Photo of row "+s.shelf;p.append(im);
    s.books.forEach((b,i)=>{if(!(b.x1>b.x0))return;const m=el("button"),y0=b.y1>b.y0?b.y0:0,y1=b.y1>b.y0?b.y1:1;Object.assign(m.style,{left:b.x0*100+"%",width:(b.x1-b.x0)*100+"%",top:y0*100+"%",height:(y1-y0)*100+"%"});bind(m,i);p.append(m)});sh.append(p)}
  }else{
   const line=el("div",null,"books"+(enter?" enter":""));let st=null,last=null;
   s.books.forEach((b,i)=>{const e=el("button",null,"bk"),t=el("span"),h=hash(b.title);t.append(el("em",b.title));e.append(t);e.style.backgroundColor=hue(b);e.style.animationDelay=Math.min(1400,ri*120+i*35)+"ms";bind(e,i);
    if(flat(b)){if(!st||!last||b.x0>last.x1||b.x1<last.x0){st=el("div",null,"stack");line.append(st)}e.style.height=22+h%8+"px";st.append(e);last=b}
    else{st=null;const has=b.x1>b.x0;e.style.width=Math.round(has?Math.min(62,Math.max(25,(b.x1-b.x0)*1000)):27+h%18)+"px";e.style.height=Math.round(b.y1>b.y0?Math.min(158,Math.max(108,(b.y1-b.y0)*165)):118+h%38)+"px";line.append(e)}});
   sh.append(line)}
  const bd=el("div",null,"board"),rm=el("button","Remove row");bd.append(el("span",`Row ${s.shelf}, ${plural(s.books.length,"book")}`,"cas"),rm);
  let sure=false;rm.onclick=async()=>{if(!sure){sure=true;rm.textContent="Tap again to remove";setTimeout(()=>{sure=false;rm.textContent="Remove row"},4000);return}try{await api.removeShelf(s.id);if(s.photo)api.removePhoto(s.photo);delete shelves[s.id];pick=null;say(`Row ${s.shelf} removed.`);drawLib()}catch(e){say("Couldn’t remove the row ("+(e.message||e.code)+"). Try again.")}};
  w.append(sh,bd);if(pick?.id===s.id&&s.books[pick.i])w.append(card(s,pick.i));return w}));
}
function choose(s,i){
 const same=pick?.id===s.id&&pick.i===i;document.querySelectorAll("#rows .on").forEach(e=>e.classList.remove("on"));document.querySelector("#rows .card")?.remove();
 pick=same?null:{id:s.id,i};if(same)return;
 const w=[...$("rows").children].find(e=>e.dataset.id===s.id);w.querySelector(`[data-i="${i}"]`)?.classList.add("on");const c=card(s,i);w.append(c);c.scrollIntoView({block:"nearest"});
}
function card(s,i){
 const b=s.books[i],d=el("div",null,"card"),r=el("div",null,"row"),ed=el("button","Edit"),x=el("button","Close");
 if(b.cover)d.append(cover(b.cover));
 d.append(el("h3",b.title),el("p",[b.author||"Unknown author",b.year,b.category].filter(Boolean).join(", ")),el("p",`Bookshelf ${s.bookcase}, row ${s.shelf}, book ${i+1} from the left`));if(b.ol)d.append(record(b.ol));d.append(r);r.append(ed,x);x.onclick=()=>choose(s,i);
 ed.onclick=()=>{const f={},save=el("button","Save changes","go"),del=el("button","Remove book"),r2=el("div",null,"row");d.replaceChildren();
  for(const [k,p] of [["title","Title"],["author","Author"],["category","Category"]]){const l=el("label",p),t=el(k==="category"?"select":"input");t.id="e-"+k;if(k==="category")categories(t,b[k]||"");else t.value=b[k]||"";f[k]=t;l.append(t);d.append(l)}
  const put=async list=>{try{const next={...shelves[s.id],books:list};await api.saveShelf(s.id,next);shelves[s.id]=next;drawLib()}catch(e){say("Couldn’t save ("+(e.message||e.code)+"). Try again.")}};
  save.onclick=()=>{if(!f.title.value.trim()){f.title.focus();return}put(s.books.map((o,j)=>{if(j!==i)return o;const e={...o,title:f.title.value.trim(),author:f.author.value.trim(),category:f.category.value};if(asked(e)!==asked(o)){delete e.year;delete e.cover;delete e.ol}return e}))};
  del.onclick=()=>{pick=null;put(s.books.filter((_,j)=>j!==i))};r2.append(del,save);d.append(r2)};
 return d;
}
$("v-draw").onclick=()=>{pics=false;drawLib(true)};$("v-pic").onclick=()=>{pics=true;drawLib()};

/* Crop */
function sel(){Object.assign($("sel").style,{left:box.l*100+"%",top:box.t*100+"%",width:(box.r-box.l)*100+"%",height:(box.b-box.t)*100+"%"})}
const spot=()=>({room:$("room").value.trim()||"Home",bookcase:Math.max(1,+$("case").value||1),shelf:Math.max(1,+$("shelf").value||1)});
function warnOver(){const o=shelves[key(spot())];$("over").textContent=o?`This row already holds ${plural(o.books.length,"book")}. Saving replaces them.`:""}
function nextRow(){const rows=inRoom(norm($("room").value)).filter(s=>s.bookcase===+$("case").value);$("shelf").value=rows.length?Math.max(...rows.map(s=>s.shelf))+1:1;warnOver()}
$("room").onchange=$("case").onchange=nextRow;$("shelf").oninput=warnOver;
$("file").onchange=async e=>{
 const f=e.target.files[0];e.target.value="";if(!f)return;
 try{work=await createImageBitmap(f)}catch(x){say("Couldn’t open that photo. Try another.");return}
 URL.revokeObjectURL($("src").src);$("src").src=URL.createObjectURL(f);box={l:.05,t:.35,r:.95,b:.65};sel();
 if(room){$("room").value=inRoom(room)[0].room;$("case").value=kase}else if(!$("room").value){$("room").value=Object.values(shelves)[0]?.room||"Living room";$("case").value=1}
 nextRow();say("");view("crop");
};
const at=(e,o)=>{const r=o.getBoundingClientRect(),c=v=>Math.min(1,Math.max(0,v));return{x:c((e.clientX-r.left)/r.width),y:c((e.clientY-r.top)/r.height)}};
const cb=$("cropbox");
cb.onpointerdown=e=>{drag={id:e.target.id,p:at(e,cb),box:{...box}};cb.setPointerCapture(e.pointerId)};
cb.onpointermove=e=>{if(!drag)return;const p=at(e,cb),o=drag.box;
 if(drag.id==="a"){box.l=Math.min(p.x,o.r-.05);box.t=Math.min(p.y,o.b-.05)}
 else if(drag.id==="b"){box.r=Math.max(p.x,o.l+.05);box.b=Math.max(p.y,o.t+.05)}
 else{const dx=Math.max(-o.l,Math.min(1-o.r,p.x-drag.p.x)),dy=Math.max(-o.t,Math.min(1-o.b,p.y-drag.p.y));box={l:o.l+dx,r:o.r+dx,t:o.t+dy,b:o.b+dy}}
 sel()};
cb.onpointerup=cb.onpointercancel=()=>drag=null;

/* Reading */
const jpg=c=>new Promise(r=>c.toBlob(r,"image/jpeg",.9));
const txt=v=>typeof v==="string"?v.trim():"";
function clean(o,ar,W=1,H=1){const b={title:txt(o.title),author:txt(o.author),category:txt(o.category),unsure:!!o.unsure,dir:["down","up","across","over"].includes(o.dir)?o.dir:"down",ar};
 const v=[o.x0/W,o.y0/H,o.x1/W,o.y1/H].map(v=>Math.min(1,Math.max(0,v)));if(v.every(Number.isFinite)&&v[2]>v[0]&&v[3]>v[1])[b.x0,b.y0,b.x1,b.y1]=v;return b}
$("read").onclick=async()=>{
 const s=spot(),w=(box.r-box.l)*work.width,h=(box.b-box.t)*work.height,c=el("canvas");let k=Math.min(1,2400/Math.max(w,h));
 while(Math.ceil(w*k/28)*Math.ceil(h*k/28)>4700)k*=.97; // stay under Claude’s image limit, so its pixel positions match ours
 c.width=Math.round(w*k);c.height=Math.round(h*k);c.getContext("2d").drawImage(work,box.l*work.width,box.t*work.height,w,h,0,0,c.width,c.height);
 $("read").disabled=true;$("read").textContent="Reading the spines…";say("");
 try{
  const blob=await jpg(c);
  const out=await api.readRow(blob,c.width,c.height);
  if(!Array.isArray(out)||!out.length)say("No spines found. Adjust the frame and try again.");
  else{draft={s,blob,c,src:work,off:{x:box.l*work.width,y:box.t*work.height,w,h},books:out.map(o=>clean(o,w/h,c.width,c.height))};n=0;view("review");show();search()}
 }catch(e){say("Couldn’t read the photo ("+(e.message||e.code)+"). Try again.")}
 $("read").disabled=false;$("read").textContent="Read this row";
};

/* Review */
/* Open Library: look books up while they are being reviewed */
const asked=b=>plain(b.title)+"|"+plain(b.author);
function cover(id){const i=el("img",null,"cover");i.alt="";i.onerror=()=>i.remove();i.src=coverUrl(id);return i}
function record(key){const p=el("p"),a=el("a","Open Library record");a.href=recordUrl(key);a.target="_blank";a.rel="noopener";p.append(a);return p}
// b.look is { asked, wait | failed | kept | match, options, was }. A result counts only while the title and author are still the ones asked about.
function search(){
 const me=draft,due=me.books.filter(b=>b.title&&b.look?.asked!==asked(b));if(!due.length)return;
 const sent=new Map(due.map(b=>{b.look={asked:asked(b),wait:true};return[{title:b.title,author:b.author},b]}));
 lookUp([...sent.keys()],(q,r)=>{const b=sent.get(q);if(b.look?.asked===asked(q)&&b.look.wait){b.look={asked:asked(q),...r};if(r.match&&!b.unsure&&!b.ok)b.ok=b.auto=true;if(draft===me)looked()}},()=>draft===me);
 looked();
}
function looked(){if(!$("review").hidden&&!cuts){matches();mini()}if(!$("done").hidden)tally()}
function matches(){
 const b=draft.books[n],l=b?.look;let m=$("match");if(!m){m=el("div");m.id="match";m.setAttribute("aria-live","polite");$("yes").parentNode.after(m)}
 m.replaceChildren();if(!l)return;
 const line=(o,tag,cls)=>{const e=el(tag,null,cls),t=el("span");t.append(el("b",o.title,"cas"),el("span",[o.author||"Unknown author",o.year].filter(Boolean).join(", ")));if(o.cover)e.append(cover(o.cover));else e.append(el("i",null,"cover"));e.append(t);return e};
 const link=(text,act)=>{const e=el("button",text,"link");e.onclick=act;return e};
 if(l.wait)m.append(el("p","Looking this up in Open Library…"));
 else if(l.failed)m.append(el("p","Open Library couldn’t be reached."),link("Try again",()=>{b.look=null;search()}));
 else if(l.options?.length){
  m.append(el("p",b.ok&&b.auto?"Accepted for you: the title and author match Open Library.":l.match?"Found in Open Library":l.kept?"Keeping your title and author, without a cover or year.":"Is it one of these?"));
  const take=(o,text)=>{keep();if(o)l.was??={title:b.title,author:b.author};if(text)Object.assign(b,text);l.match=o;l.kept=!o;l.asked=asked(b);b.ok=b.auto=false;$("ft").value=b.title;$("fa").value=b.author;matches();mini()};
  for(const o of l.options){const e=line(o,"button","found");e.setAttribute("aria-pressed",l.match===o);e.onclick=()=>{if(l.match!==o)take(o,{title:o.title,author:o.author})};m.append(e)}
  const none=el("button","None of these","found neither");none.setAttribute("aria-pressed",!!l.kept);none.onclick=()=>{if(!l.kept)take(null,l.was)};m.append(none)}
 else m.append(el("p","Not in Open Library. Check the spelling, or keep it as it is."));
}
function tally(){
 const auto=draft.books.filter(b=>b.ok&&b.auto).length,wait=draft.books.filter(b=>b.look?.wait).length,open=draft.books.filter(b=>{const l=b.look;return l&&!l.match&&!l.kept&&l.options?.length}).length;
 let p=$("tally");if(!p){p=el("p");p.id="tally";$("sum").after(p)}
 p.textContent=[auto&&`${plural(auto,"book")} matched Open Library and ${auto===1?"was":"were"} accepted for you.`,wait&&`Still looking up ${plural(wait,"book")}. Saving now keeps them without a cover or year.`,open&&`${plural(open,"book")} ${open===1?"has":"have"} possible matches to choose from. Review again to see them.`].filter(Boolean).join(" ");
}

const TURN={across:0,up:1,over:2,down:3};
function region(b,pad,cv){
 const o=draft.off,has=b.x1>b.x0;let x=0,y=0,w=o.w,h=o.h;if(has){x=b.x0*o.w;y=b.y0*o.h;w=(b.x1-b.x0)*o.w;h=(b.y1-b.y0)*o.h}
 const p=has&&pad?Math.min(w,h)*.3:0,L=Math.max(0,x-p),T=Math.max(0,y-p),R=Math.min(o.w,x+w+p),B=Math.min(o.h,y+h+p),W=R-L,H=B-T,k=Math.min(1,1800/Math.max(W,H)),t=has?TURN[b.dir]:0;
 cv.width=Math.max(1,(t%2?H:W)*k);cv.height=Math.max(1,(t%2?W:H)*k);const g=cv.getContext("2d");
 g.translate(cv.width/2,cv.height/2);g.rotate(t*Math.PI/2);g.scale(k,k);g.translate(-W/2,-H/2);
 g.drawImage(draft.src,o.x+L,o.y+T,W,H,0,0,W,H);
 if(p){g.fillStyle="#000a";g.beginPath();g.rect(0,0,W,H);g.rect(x-L,y-T,w,h);g.fill("evenodd");g.strokeStyle="#ffd45e";g.lineWidth=Math.max(2,cv.width/320)/k;g.strokeRect(x-L,y-T,w,h)}
}
function mini(){
 const m=$("mini"),c=draft.c;if(c.parentNode!==m)m.replaceChildren(c);m.querySelectorAll("i").forEach(i=>i.remove());
 draft.books.forEach((b,i)=>{if(!(b.x1>b.x0))return;const t=el("i",null,(b.ok?"ok":"")+(i===n?" now":""));t.title=b.title;Object.assign(t.style,{left:b.x0*100+"%",top:b.y0*100+"%",width:(b.x1-b.x0)*100+"%",height:(b.y1-b.y0)*100+"%"});t.onclick=()=>{if(cuts)return;keep();n=i;show()};m.append(t)});
}
function show(){
 if(n>=draft.books.length){const left=draft.books.findIndex(b=>!b.ok);if(left>=0)n=left;else{$("sum").textContent=`${plural(draft.books.length,"book")} ready for ${where(draft.s)}`;$("save").disabled=!draft.books.length;draft.all=false;view("done");tally();return}}
 const b=draft.books[n];$("review").classList.toggle("cut",!!cuts);$("normal").hidden=!!cuts;$("splitter").hidden=!cuts;$("cuts").replaceChildren();
 region(b,!cuts,$("cv"));mini();$("turn").disabled=!(b.x1>b.x0);
 $("step").textContent=cuts?`Split into ${cuts.length+1}`:`Book ${n+1} of ${draft.books.length}`;
 if(cuts){drawCuts();return}
 $("ft").value=b.title||"";$("fa").value=b.author||"";categories($("fc"),b.category||"");matches();
 $("fields").className=b.unsure?"unsure":"";$("warn").hidden=!b.unsure;$("back").disabled=!n;$("split").disabled=!(b.x1>b.x0);
}
const keep=()=>Object.assign(draft.books[n],{title:$("ft").value.trim(),author:$("fa").value.trim(),category:$("fc").value});
$("ft").onchange=$("fa").onchange=()=>{if(draft&&!cuts){const b=draft.books[n],was=asked(b);keep();if(asked(b)!==was)b.ok=b.auto=false;search();matches();mini()}};
// Goes to the next book still to be accepted, or simply the next one after "Review again".
function next(){const i=draft.all?n+1:draft.books.findIndex((b,j)=>j>n&&!b.ok);n=i<0?draft.books.length:i;show()}
$("yes").onclick=()=>{keep();const b=draft.books[n];if(!b.title){$("ft").focus();return}b.unsure=b.auto=false;b.ok=true;next()};
$("no").onclick=()=>{draft.books.splice(n--,1);next()};
$("back").onclick=()=>{keep();n--;show()};
$("miss").onclick=()=>{keep();draft.books.splice(n,0,{title:"",dir:"across"});show();$("ft").focus()};
$("turn").onclick=()=>{if(!cuts)keep();const b=draft.books[n];b.dir=["across","up","over","down"][(TURN[b.dir]+1)%4];show()};
$("again").onclick=()=>{n=0;draft.all=true;view("review");show()};

/* Split: in the turned picture books lie flat, so every cut is a level line */
function drawCuts(){$("cuts").replaceChildren(...cuts.map((v,i)=>{const u=el("u");u.style.top=v*100+"%";u.tabIndex=0;u.setAttribute("role","slider");u.setAttribute("aria-label","Dividing line "+(i+1));u.setAttribute("aria-valuenow",Math.round(v*100));u.onkeydown=e=>{const d={ArrowUp:-.01,ArrowDown:.01}[e.key];if(d){e.preventDefault();cuts[i]=Math.min(.97,Math.max(.03,cuts[i]+d));u.style.top=cuts[i]*100+"%"}};return u}));$("step").textContent=`Split into ${cuts.length+1}`;$("less").disabled=cuts.length<2;$("more").disabled=cuts.length>6}
const even=k=>Array.from({length:k},(_,i)=>(i+1)/(k+1));
$("split").onclick=()=>{keep();cuts=[.5];show()};$("unsplit").onclick=()=>{cuts=null;show()};
$("more").onclick=()=>{cuts=even(cuts.length+1);drawCuts()};$("less").onclick=()=>{cuts=even(cuts.length-1);drawCuts()};
const hold=$("hold");let ci=-1;
hold.onpointerdown=e=>{if(!cuts)return;const y=at(e,hold).y;ci=cuts.reduce((m,v,i)=>Math.abs(v-y)<Math.abs(cuts[m]-y)?i:m,0);hold.setPointerCapture(e.pointerId)};
hold.onpointermove=e=>{if(ci<0||!cuts)return;cuts[ci]=Math.min(.97,Math.max(.03,at(e,hold).y));$("cuts").children[ci].style.top=cuts[ci]*100+"%"};
hold.onpointerup=hold.onpointercancel=()=>ci=-1;
$("dosplit").onclick=async()=>{
 const me=draft,b=me.books[n],e=[0,...cuts.slice().sort(num),1],t=TURN[b.dir];let parts=[];
 for(let i=0;i<e.length-1;i++){let [p,q]=[e[i],e[i+1]];if(t>1)[p,q]=[1-q,1-p];const c={title:"",author:"",category:"",unsure:true,dir:b.dir,ar:b.ar,x0:b.x0,x1:b.x1,y0:b.y0,y1:b.y1};
  if(t%2){c.x0=b.x0+(b.x1-b.x0)*p;c.x1=b.x0+(b.x1-b.x0)*q}else{c.y0=b.y0+(b.y1-b.y0)*p;c.y1=b.y0+(b.y1-b.y0)*q}parts.push(c)}
 parts.sort((a,c)=>t%2?a.x0-c.x0:a.y0-c.y0);
 $("dosplit").disabled=true;$("dosplit").textContent="Reading each book…";say("");
 try{const imgs=[];for(const p of parts){const c=el("canvas");region({...p,dir:"across"},false,c);imgs.push(await jpg(c))}
  const out=await api.readSpines(imgs);
  if(Array.isArray(out)&&out.length===parts.length)parts=parts.map((p,i)=>{const r=clean(out[i],p.ar);return{...p,title:r.title,author:r.author,category:r.category,unsure:r.unsure,dir:r.dir}});else say("Split done, but the titles couldn’t be read. Type them in below.")
 }catch(x){say("Split done, but the titles couldn’t be read. Type them in below.")}
 $("dosplit").disabled=false;$("dosplit").textContent="Split here";if(draft!==me)return;
 cuts=null;me.books.splice(n,1,...parts);show();search();
};
for(const b of document.querySelectorAll(".cancel"))b.onclick=()=>{draft=null;cuts=null;say("");if(room){view("lib");drawLib()}else{view("home");render()}};
$("save").onclick=async()=>{
 if(!loaded){say("Your library hasn’t loaded, so nothing can be saved yet.");return}
 const s=draft.s,list=draft.books.filter(b=>b.title).map(({unsure,ok,ar,look,...b})=>{const m=look?.asked===asked(b)&&look.match;if(ar)b.ar=+ar.toFixed(2);if(m){b.ol=m.ol;if(m.year)b.year=m.year;if(m.cover)b.cover=m.cover}return b});
 $("save").disabled=true;say("Saving…");let photo="",note="";
 try{photo=await api.savePhoto(draft.blob)}catch(e){note=" The photo couldn’t be stored."}
 try{const doc={...s,photo:photo||shelves[key(s)]?.photo||"",books:list};const old=shelves[key(s)]?.photo;await api.saveShelf(key(s),doc);if(old&&photo)api.removePhoto(old);shelves[key(s)]=doc;draft=null;say(`Row ${s.shelf} saved.`+note);open(norm(s.room),s.bookcase)}
 catch(e){say("Couldn’t save ("+(e.message||e.code)+"). Try again.")}
 $("save").disabled=false;
};
/* Sign-in, then the library */
function gate(title,text,button,act){$("g-title").textContent=title;$("g-text").textContent=text;$("g-go").hidden=!button;$("g-go").textContent=button||"";$("g-go").onclick=act;say("");view("gate")}
const leave=async()=>{await api.signOut();location.reload()};
$("out").onclick=leave;
async function start(){
 if(PREVIEW){document.title="Shelves preview";document.querySelector("header").after(el("p","Preview with sample books. Photos aren’t really read, and nothing here touches your library.","band preview"))}
 if(!api.configured){gate("Almost ready","Add your Supabase address and publishable key to config.js.");return}
 const failed=new URLSearchParams(location.search).get("error_description");
 try{
  const user=await api.currentUser();
  if(!user){gate("Find any book you own",failed?"Sign-in didn’t finish. Try again.":"Sign in to open your library.","Sign in with Google",()=>api.signIn().catch(e=>say("Couldn’t start sign-in ("+e.message+").")));return}
  if(!await api.isApproved()){gate("Not on the list yet",`${user.email} hasn’t been approved. Ask the owner to add it, or use another account.`,"Use another account",leave);return}
  shelves=await api.loadShelves();loaded=true;$("add").hidden=$("foot").hidden=false;$("who").textContent="Signed in as "+user.email;say("");view("home");render();
 }catch(e){gate("Couldn’t open your library","Check your connection and try again.","Try again",()=>location.reload())}
}
start();
if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});
