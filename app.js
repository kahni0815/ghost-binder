const seed=[
{id:"base-gastly",name:"Nebulak",set:"Base Set",number:"50/102",kind:"pokemon",value:0},
{id:"base-haunter",name:"Alpollo",set:"Base Set",number:" gastly-line sample",kind:"pokemon",value:0},
{id:"base-gengar",name:"Gengar",set:"Base Set",number:"5/102",kind:"pokemon",value:0},
{id:"base-psychic",name:"Psycho-Energie",set:"Base Set",number:"",kind:"energy",value:0},
{id:"fossil-gengar",name:"Gengar",set:"Fossil",number:"5/62",kind:"pokemon",value:0},
{id:"fossil-haunter",name:"Alpollo",set:"Fossil",number:"",kind:"pokemon",value:0},
{id:"fossil-gastly",name:"Nebulak",set:"Fossil",number:"",kind:"pokemon",value:0},
{id:"rocket-psychic",name:"Psycho-Energie",set:"Team Rocket",number:"",kind:"energy",value:0},
{id:"expedition-gengar",name:"Gengar",set:"Expedition",number:"",kind:"pokemon",value:0},
{id:"phantom-gengar",name:"Gengar-EX",set:"Phantom Forces",number:"",kind:"pokemon",value:0},
{id:"fusion-gengar",name:"Gengar VMAX",set:"Fusion Strike",number:"",kind:"pokemon",value:0}
];
const KEY="gengar-collection-v2";let saved=JSON.parse(localStorage.getItem(KEY)||"{}");
let cards=[...seed,...(saved.custom||[])],activeSet="Alle Sets",tab="binder",selected=null;
const $=id=>document.getElementById(id);
function persist(){saved.custom=cards.filter(c=>c.custom);localStorage.setItem(KEY,JSON.stringify(saved));render()}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function money(n){return new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR"}).format(n||0)}
function sets(){return [...new Set(cards.map(c=>c.set))]}
function render(){
 const owned=Object.values(saved.owned||{}).filter(Boolean).length,wish=Object.values(saved.wish||{}).filter(Boolean).length;
 $("ownedCount").textContent=owned;$("wishCount").textContent=wish;
 $("totalValue").textContent=money(cards.reduce((s,c)=>s+(saved.owned?.[c.id]?Number(c.value||0):0),0));
 $("setSelect").innerHTML='<option>Alle Sets</option>'+sets().map(s=>`<option ${s===activeSet?"selected":""}>${esc(s)}</option>`).join("");
 const q=$("search").value.toLowerCase();
 let list=cards.filter(c=>(activeSet==="Alle Sets"||c.set===activeSet)&&[c.name,c.set,c.number].join(" ").toLowerCase().includes(q));
 if(tab==="owned")list=list.filter(c=>saved.owned?.[c.id]);if(tab==="wishlist")list=list.filter(c=>saved.wish?.[c.id]);
 $("cards").innerHTML=list.map(c=>{let has=!!saved.owned?.[c.id];return `<button class="binder-card ${has?"owned":"missing"}" data-card="${c.id}" aria-label="${esc(c.name)} ${has?"im Besitz":"fehlt noch"}"><div class="card-art"><span>${has?(c.kind==="energy"?"✦":"👻"):"?"}</span></div><b>${esc(c.name)}</b><small>${esc(c.set)} ${c.number? "· "+esc(c.number):""}</small><em>${has?"✓ IM BESITZ":"FEHLT NOCH"}</em></button>`}).join("")||"<p>Keine Karten in dieser Ansicht.</p>";
 document.querySelectorAll("[data-card]").forEach(b=>b.onclick=()=>openCard(b.dataset.card));
 $("ownedCount").textContent=owned;
 document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));
}
function openCard(id){const c=cards.find(x=>x.id===id);if(!c)return;selected=id;const has=!!saved.owned?.[id];
 $("detail").hidden=false;$("detailTitle").textContent=c.name;$("detailSet").textContent=c.set+(c.number?" · "+c.number:"");
 $("detailArt").textContent=c.kind==="energy"?"✦":"👻";$("detailArt").className="detail-art";
 $("detailText").textContent=has?"Diese Karte ist in deinem Binder markiert.":"Diese Karte fehlt noch. Hier kannst du die Karte in Farbe ansehen und als vorhanden markieren.";
 $("toggleOwned").textContent=has?"Aus Sammlung entfernen":"Als vorhanden markieren";
 $("toggleWish").textContent=saved.wish?.[id]?"♥ Auf Wunschliste":"♡ Auf Wunschliste";
}
$("toggleOwned").onclick=()=>{if(!selected)return;saved.owned??={};saved.owned[selected]=!saved.owned[selected];persist();openCard(selected)};
$("toggleWish").onclick=()=>{if(!selected)return;saved.wish??={};saved.wish[selected]=!saved.wish[selected];persist();openCard(selected)};
$("closeDetail").onclick=()=>{$("detail").hidden=true;selected=null};
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{tab=b.dataset.tab;render()});
$("search").oninput=render;$("setSelect").onchange=e=>{activeSet=e.target.value;render()};
$("addForm").onsubmit=e=>{e.preventDefault();let name=$("newName").value.trim();if(!name)return;cards.push({id:"custom-"+Date.now(),name,set:$("newSet").value.trim()||"Eigenes Set",number:"",kind:$("newKind").value,value:0,custom:true});e.target.reset();persist()};
render();
if("serviceWorker"in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});
