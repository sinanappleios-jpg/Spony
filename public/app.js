{
const PACKS=[ /* full price is 1 dinar a coin; iqd is what is paid */
 {coins:2000,iqd:2000,img:1},{coins:5000,iqd:4750,img:4},{coins:10000,iqd:9200,img:2},
 {coins:25000,iqd:22500,img:5},{coins:50000,iqd:43000,img:3},{coins:100000,iqd:80000,img:6}];
const off=p=>Math.round((1-p.iqd/p.coins)*100);
const WAYS=[
 {id:"fib",name:"FIB",mark:"FIB",bg:"#0b7d74",ink:"#fff",tel:"0771 154 1414",how:"لە ئەپی FIB پارەکە بۆ ئەم ژمارەیە بنێرە، پاشان بگەڕێوە ئێرە."},
 {id:"qi",name:"کی کارد (Super Qi)",mark:"Qi",bg:"#ffd21f",ink:"#1a1405",tel:"0771 154 1414",how:"لە ئەپی Super Qi پارەکە بۆ ئەم ژمارەیە بنێرە، پاشان بگەڕێوە ئێرە."},
 {id:"asia",name:"ئاسیا پەی",mark:"Asia",bg:"#fff",ink:"#c8102e",tel:"0775 152 2225",how:"لە ئەپی ئاسیا پەی پارەکە بۆ ئەم ژمارەیە بنێرە، پاشان بگەڕێوە ئێرە."}];
const $=i=>document.getElementById(i),fmt=n=>Number(n).toLocaleString("en-US");
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const digits=s=>String(s).replace(/[٠-٩]/g,c=>c.charCodeAt(0)-1632).replace(/[۰-۹]/g,c=>c.charCodeAt(0)-1776).replace(/\D/g,"");
let pack=2,way=0,shown="",cards=[],order=null;
const keep={get(){try{return JSON.parse(localStorage.getItem("onyx-order"))}catch{return null}},set(v){try{v?localStorage.setItem("onyx-order",JSON.stringify(v)):localStorage.removeItem("onyx-order")}catch{}}};

const piles=PACKS.map(p=>{const m=el("img","pile off");m.src=`pile${p.img}.webp`;m.alt="";$("piles").append(m);return m});
PACKS.forEach((p,i)=>{const b=el("button");b.type="button";b.setAttribute("role","radio");
  const m=el("img"),t=el("b","num",fmt(p.coins)),s=el("span");m.src=`small${p.img}.webp`;m.alt="";s.append(el("bdi","num",fmt(p.iqd))," دینار");b.append(m,t,s);
  if(off(p)){const c=el("i","num",`-${off(p)}%`);c.setAttribute("aria-label",`${off(p)}% داشکاندن`);b.append(c)}
  b.onclick=()=>pick(i);b.onkeydown=e=>{const d={ArrowLeft:1,ArrowDown:1,ArrowRight:-1,ArrowUp:-1}[e.key];if(d){e.preventDefault();pick((i+d+PACKS.length)%PACKS.length);cards[pack].focus()}};
  cards.push(b);$("packs").append(b)});
WAYS.forEach((w,i)=>{const l=el("label"),r=el("input"),m=el("em",0,w.mark);r.type="radio";r.name="way";r.id="way-"+w.id;m.dir="ltr";m.style.background=w.bg;m.style.color=w.ink;
  r.onchange=()=>{way=i;draw()};l.append(r,m,el("strong",0,w.name),el("u"));$("ways").append(l)});
function pick(i){pack=i;draw()}
function draw(){
  const p=PACKS[pack],w=WAYS[way];
  cards.forEach((b,i)=>{b.setAttribute("aria-checked",i===pack);b.tabIndex=i===pack?0:-1});
  piles.forEach((m,i)=>m.classList.toggle("off",i!==pack));
  $("sum").textContent=fmt(p.coins);$("was").hidden=$("cut").hidden=!off(p);$("was").textContent=fmt(p.coins);$("now").textContent=fmt(p.iqd)+" دینار";$("cut").textContent=off(p)+"% داشکاندن";$("iqd").textContent=fmt(p.iqd);$("tel").textContent=w.tel;$("how").textContent=w.how;
  $("way-"+w.id).checked=true;
}
const slots=[...document.querySelectorAll(".slots span")];
function digitsIn(){
  const v=$("pid").value=digits($("pid").value).slice(0,5);
  slots.forEach((h,i)=>{h.classList.toggle("next",i===v.length);if(v[i]===shown[i])return;h.textContent="";if(v[i]!=null)h.append(el("b",0,v[i]))});
  shown=v;$("card").classList.toggle("full",v.length===5);$("tip").hidden=v.length>0;if(v.length===5)$("e1").hidden=true;
}
$("pid").oninput=()=>{digitsIn();whose()};
/* Whose number it is, so that nobody pays for a wrong one. */
let asked="",found=null;
async function whose(){const v=$("pid").value;if(v===asked)return;asked=v;found=null;$("who").textContent="";$("e1").hidden=true;$("step").hidden=true;if(v.length<5)return;
  try{const p=await call("player/"+v);if(asked!==v)return;found=true;$("who").textContent=p.name||"یاریزان";$("step").hidden=false}
  catch(x){if(asked!==v)return;found=x.why==="none"?false:null;asked="";$("e1").textContent=found===false?NOID:"پەیوەندی نەکرا. ئینتەرنێتەکەت سەیر بکە و دووبارە ژمارەکە بنووسە.";$("e1").hidden=false}}
const FIVE="هەر ٥ ژمارەکەی ئایدییەکەت بنووسە.",NOID="ئەم ئایدییە نەدۆزرایەوە. یارییەکە بکەرەوە کاتێک ئینتەرنێتت هەیە، پاشان ژمارەکە لە بەشی «هەژمار» سەیر بکەرەوە.";
const phone=()=>{let d=digits($("from").value);if(d.startsWith("00964"))d="0"+d.slice(5);else if(d.startsWith("964"))d="0"+d.slice(3);return d};
$("from").oninput=()=>{if(/^07\d{9}$/.test(phone()))$("e2").hidden=true};
document.querySelectorAll(".copy").forEach(b=>b.onclick=async()=>{
  const t=digits($(b.dataset.copy).textContent);let ok=true;
  try{await navigator.clipboard.writeText(t)}catch{const r=document.createRange();r.selectNodeContents($(b.dataset.copy));const s=getSelection();s.removeAllRanges();s.addRange(r);ok=false}
  b.textContent=ok?"کۆپی کرا":"دیاری کرا";b.classList.toggle("ok",ok);setTimeout(()=>{b.textContent="کۆپی";b.classList.remove("ok")},1800)});

const call=async(path,data)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),15000);
  try{const r=await fetch("/api/"+path,data?{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data),signal:c.signal}:{signal:c.signal});
    const v=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error("api"),{why:r.status===429?"many":v.why});return v}finally{clearTimeout(t)}};
const hex=()=>[...crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,"0")).join("");
let live=false,ref=hex(),timer=0;
const NO={player:"ئەم ئایدییە نەدۆزرایەوە. ژمارەکە سەیر بکەرەوە.",closed:"فرۆشگاکە ئێستا داخراوە. پارە مەنێرە.",price:"نرخەکان گۆڕاون. لاپەڕەکە نوێ بکەرەوە.",many:"زۆر جار داتگرت. خولەکێک بوەستە و دووبارە دایبگرە."};

$("form").onsubmit=async e=>{e.preventDefault();
  const id=digits($("pid").value),from=phone();
  if(found!==true){if(id.length<5)$("e1").textContent=FIVE;$("e1").hidden=false}else $("e1").hidden=true;$("e2").hidden=/^07\d{9}$/.test(from);$("e3").hidden=true;
  if(!$("e1").hidden)return $("pid").focus();if(!$("e2").hidden)return $("from").focus();
  const p=PACKS[pack];
  $("go").disabled=true;$("go").textContent="دەنێردرێت…";
  try{order=await call("orders",{ref,player:id,coins:p.coins,iqd:p.iqd,way:WAYS[way].id,from});ref=hex();keep.set(order);$("form").reset();digitsIn();whose();draw();done(true)}
  catch(x){$("e3").textContent=NO[x.why]||"داواکارییەکە نەنێردرا. ئینتەرنێتەکەت سەیر بکە و دووبارە «پارەکەم نارد» دابگرە. پارەکە دووبارە مەنێرە.";$("e3").hidden=false}
  $("go").disabled=false;$("go").textContent="پارەکەم نارد"};

const SAY={wait:["داواکارییەکەت گەیشت","کە پارەکەمان بینی، کۆینەکان دەچنە سەر ئایدییەکەت."],ok:["پارەکەت گەیشت","یارییەکە بکەرەوە، کۆینەکان خۆیان دێن."],in:["کۆینەکانت لە یارییەکەدان","یارییەکی خۆش!"],no:["پارەکەمان نەدۆزییەوە","پەیوەندی بکە بە 0775 152 2225 و کۆدی داواکارییەکە بڵێ."]};
function paint(){const s=SAY[order.state]||SAY.wait;$("st").textContent=s[0];$("sd").textContent=s[1];$("slip").textContent="";
  for(const [k,v] of [["کۆدی داواکاری",order.code],["کۆین",fmt(order.coins)],["ئایدی",order.player],["بڕی پارە",fmt(order.iqd)+" IQD"]]){const r=el("div","row");r.append(el("span",0,k),el("b","num",v));$("slip").append(r)}}
function done(go){pack=Math.max(0,PACKS.findIndex(p=>p.coins===order.coins));draw();paint();$("form").hidden=true;$("sent").hidden=false;if(go){$("sent").scrollIntoView({block:"start"});$("sent").focus({preventScroll:true})}
  follow()}
function follow(){clearInterval(timer);timer=setInterval(async()=>{if(!order||document.hidden)return;
  try{const v=await call("orders/"+order.key);if(order&&v.state!==order.state){order.state=v.state;keep.set(order);paint()}}catch{}},10000)}
$("more").onclick=()=>{clearInterval(timer);order=null;keep.set(null);$("sent").hidden=true;$("form").hidden=!live;$("closed").hidden=live;scrollTo(0,0)};

/* The owner's side, at /admin. The server asks for the password. */
const NAME=Object.fromEntries(WAYS.map(w=>[w.id,w.name]));
function office(rows,sum){
  rows.sort((a,b)=>(a.state!=="wait")-(b.state!=="wait")||b.at-a.at);
  const w=rows.filter(r=>r.state==="wait");
  $("tot").textContent="";for(const [n,t] of [[w.length,"چاوەڕێن"],[fmt(sum),"دینار گەیشتووە"]]){const d=el("div");d.append(el("b","num",n)," "+t);$("tot").append(d)}
  const L=$("list");L.textContent="";if(!rows.length)L.append(el("p","none","هێشتا کەس کۆینی نەکڕیوە. کە یەکێک پارەی نارد، لێرە دەردەکەوێت."));
  for(const r of rows){const o=el("div","ord"),a=el("div"),b=el("div"),x=el("div","act");
    const h=el("b");h.append(el("bdi","num",fmt(r.iqd))," دینار");a.append(h,el("br"));
    const s=el("span");s.append((NAME[r.way]||"")+"، لە ",el("bdi","num",r.from));a.append(s);
    b.style.textAlign="left";b.append(el("b","num",fmt(r.coins)),el("br"));const t=el("span");if(r.name)t.append(el("bdi",0,r.name)," ");t.append(el("bdi","num",r.player));b.append(t);
    const d=new Date(+r.at||0),m=el("span");m.style.gridColumn="1/-1";m.append(el("bdi","num",`${r.code}  ${d.getDate()}/${d.getMonth()+1}  ${String(d.getHours()).padStart(2,0)}:${String(d.getMinutes()).padStart(2,0)}`));
    const act=(n,c,v)=>{const q=el("button",c,n);q.onclick=async()=>{q.disabled=true;try{await call("admin",{do:"mark",key:r.key,state:v});await load()}catch{q.disabled=false;q.textContent="نەکرا، دووبارە"}};x.append(q)};
    if(r.state==="wait"){act("پارەکە گەیشت","yes","ok");act("نەگەیشتووە","","no")}
    else{const f=el("span",r.state==="ok"?"ok":"no",r.got?"کۆینەکان چوونەتە ناو یارییەکە":r.state==="ok"?"پارەکە گەیشتووە. کۆینەکان کە یارییەکەی کردەوە دەچن.":"پارەکە نەگەیشتووە");f.style.cssText="flex:1;align-self:center";x.append(f);if(!r.given)act("بیگەڕێنەوە","","wait")}
    o.append(a,b,m,x);L.append(o)}
}
let last="";
async function load(){
  try{const v=await call("admin"),now=JSON.stringify(v);$("lock").hidden=true;$("book").hidden=false;if(now===last)return;last=now;
    office(v.rows,v.sum);$("sell").setAttribute("aria-checked",v.open);$("selltext").textContent=v.open?"فرۆشگا کراوەیە":"فرۆشگا داخراوە"}
  catch(x){if(x.why==="login"){last="";$("lock").hidden=false;$("book").hidden=true}}
}
$("sell").onclick=async()=>{$("sell").disabled=true;try{await call("admin",{do:"open",open:$("sell").getAttribute("aria-checked")!=="true"});await load()}catch{}$("sell").disabled=false};
$("out").onclick=async()=>{try{await call("admin",{do:"logout"})}catch{}load()};
$("first").onclick=()=>{$("codebox").hidden=!$("codebox").hidden;$("pass").autocomplete=$("codebox").hidden?"current-password":"new-password";$("enter").textContent=$("codebox").hidden?"چوونە ژوورەوە":"دانانی وشەی نهێنی"};
const LOCK={wrong:"وشەی نهێنی هەڵەیە.",short:"وشەی نهێنی دەبێت لانیکەم 8 پیت یان ژمارە بێت.",code:"کۆدەکە هەڵەیە.",used:"وشەی نهێنی پێشتر دانراوە. بەبێ کۆد بچۆ ژوورەوە.",none:"هێشتا وشەی نهێنی دانەنراوە. «یەکەم جار» دابگرە.",many:"زۆر جار هەوڵت دا. خولەکێک بوەستە."};
/* The password itself never leaves the phone: only a key made from it does. */
const keyOf=async p=>{const t=new TextEncoder(),k=await crypto.subtle.importKey("raw",t.encode(p),"PBKDF2",false,["deriveBits"]);
  return [...new Uint8Array(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:t.encode("onyxpool.shop/owner"),iterations:600000},k,256))].map(n=>n.toString(16).padStart(2,"0")).join("")};
$("lock").onsubmit=async e=>{e.preventDefault();$("e4").hidden=true;$("enter").disabled=true;
  try{if($("pass").value.length<8)throw{why:$("codebox").hidden?"wrong":"short"};await call("login",{pass:await keyOf($("pass").value),...($("codebox").hidden?{}:{code:$("code").value||"-"})});$("lock").reset();$("codebox").hidden=true;await load()}
  catch(x){$("e4").textContent=LOCK[x.why]||"پەیوەندی نەکرا. دووبارە هەوڵ بدەرەوە.";$("e4").hidden=false}$("enter").disabled=false};

draw();digitsIn();
if(/^\/admin\/?$/.test(location.pathname)){
  /* So that it goes on the home screen as its own app. */
  document.title="کۆنترۆڵی ONYX";$("touch").href="/icon-admin.png";$("apptitle").content="کۆنترۆڵی ONYX";
  const m=el("meta");m.name="apple-mobile-web-app-capable";m.content="yes";document.head.append(m);const b=el("meta");b.name="apple-mobile-web-app-status-bar-style";b.content="black-translucent";document.head.append(b);
  $("shop").hidden=true;$("office").hidden=false;load();setInterval(()=>document.hidden||$("book").hidden||load(),8000)}
else{order=keep.get();if(order)done(false);
  call("shop").then(v=>{$("form").hidden=!!order||!v.open;$("closed").hidden=!!order||v.open;live=v.open}).catch(()=>{$("form").hidden=true;$("closed").hidden=!!order})}
}
