const API="https://api.tcgdex.net/v2/de";
const FALLBACK="https://api.tcgdex.net/v2/en";
const KEY="ghost-binder-collection-v3";
let saved=JSON.parse(localStorage.getItem(KEY)||"{}"), allCards=[], activeSet="Alle Sets", tab="binder", selected=null, loading=false;
const $=id=>document.getElementById(id);
const names=/^(Nebulak|Alpollo|Gengar)(?:[- ]|$)/i;
const psychicEnergy=/Psycho-Energie|Psychic Energy/i;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function persist(){localStorage.setItem(KEY,JSON.stringify(saved));render()}
function imageUrl(card,quality="low"){return card.image?card.image+"/"+quality+".webp":""}
async function getJson(url){const r=await fetch(url);if(!r.ok)throw Error("HTTP "+r.status+" bei "+url);return r.json()}
function isTarget(c){return names.test(c.name||"") || psychicEnergy.test(c.name||"")}
async function loadCatalog(){
 $("status").textContent="Lade alle Pokémon-TCG-Sets …";
 try{
  let sets=await getJson(API+"/sets");
  sets.sort((a,b)=>(a.releaseDate||"9999").localeCompare(b.releaseDate||"9999")||a.name.localeCompare(b.name,"de"));
  const detailed=[];
  const setResults=[];
  for(let i=0;i<sets.length;i+=8){
   const batch=sets.slice(i,i+8);
   $("status").textContent=`Lade Sets ${Math.min(i+batch.length,sets.length)} von ${sets.length} …`;
   const results=await Promise.all(batch.map(async s=>{
    try{return {summary:s,full:await getJson(API+"/sets/"+encodeURIComponent(s.id))}}
    catch(e){console.warn("Set konnte nicht geladen werden",s.id,e);return null}
   }));
   setResults.push(...results.filter(Boolean));
  }
  const matches=[];
  for(const item of setResults){
   const full=item.full,s=item.summary;
   for(const c of (full.cards||[]))if(isTarget(c))matches.push({brief:c,setName:full.name||s.name,setId:s.id,releaseDate:full.releaseDate||s.releaseDate||""});
  }
  for(let i=0;i<matches.length;i+=10){
   $("status").textContent=`Lade passende Karten ${Math.min(i+10,matches.length)} von ${matches.length} …`;
   const batch=matches.slice(i,i+10);
   const results=await Promise.all(batch.map(async item=>{
    let card=item.brief;
    try{card=await getJson(API+"/cards/"+encodeURIComponent(item.brief.id))}catch(e){console.warn("Kartendetails fehlen",item.brief.id)}
    let image=card.image||item.brief.image||"";
    // German card data may not contain an image; try the English catalogue using the same card ID.
    if(!image){
     try{
      const english=await getJson(FALLBACK+"/cards/"+encodeURIComponent(item.brief.id));
      image=english.image||"";
     }catch(e){console.warn("Kein englisches Bild unter derselben Karten-ID",item.brief.id)}
    }
    // Some localized card IDs differ. As a second fallback, match the card by its set and local number.
    if(!image && item.setId && item.brief.localId){
     try{
      const englishSet=await getJson(FALLBACK+"/sets/"+encodeURIComponent(item.setId));
      const match=(englishSet.cards||[]).find(x=>String(x.localId)===String(item.brief.localId));
      if(match){
       if(match.image) image=match.image;
       else {
        const englishCard=await getJson(FALLBACK+"/cards/"+encodeURIComponent(match.id));
        image=englishCard.image||"";
       }
      }
     }catch(e){console.warn("Kein englisches Set-Bild gefunden",item.setId,item.brief.localId)}
    }
    return {...card,setName:item.setName,setId:item.setId,releaseDate:item.releaseDate,image,localId:card.localId||item.brief.localId||""};
   }));
   detailed.push(...results);
  }
  allCards=detailed.sort((a,b)=>(a.releaseDate||"9999").localeCompare(b.releaseDate||"9999")||a.setName.localeCompare(b.setName,"de")||String(a.localId).localeCompare(String(b.localId),undefined,{numeric:true}));
  if(!allCards.length)throw Error("Es wurden keine passenden Karten gefunden.");
  $("status").textContent=`Katalog geladen: ${allCards.length} passende Karten aus ${sets.length} Sets.`;
  render();
 }catch(e){
  $("status").textContent="Der Live-Katalog konnte nicht geladen werden. Bitte Internetverbindung prüfen und Seite neu laden. ("+e.message+")";
  $("cards").innerHTML='<p>Keine Katalogdaten verfügbar.</p>';
 }
}
function render(){
 const owned=Object.values(saved.owned||{}).filter(Boolean).length,wish=Object.values(saved.wish||{}).filter(Boolean).length;
 $("ownedCount").textContent=owned;$("wishCount").textContent=wish;$("totalValue").textContent="–";
 const setNames=[...new Set(allCards.map(c=>c.setName))];
 $("setSelect").innerHTML='<option>Alle Sets</option>'+setNames.map(s=>`<option ${s===activeSet?"selected":""}>${esc(s)}</option>`).join("");
 const q=$("search").value.toLowerCase();
 let list=allCards.filter(c=>(activeSet==="Alle Sets"||c.setName===activeSet)&&[c.name,c.setName,c.localId].join(" ").toLowerCase().includes(q));
 if(tab==="owned")list=list.filter(c=>saved.owned?.[c.id]);if(tab==="wishlist")list=list.filter(c=>saved.wish?.[c.id]);
 $("cards").innerHTML=list.map(c=>{let has=!!saved.owned?.[c.id],src=imageUrl(c);return `<button class="binder-card ${has?"owned":"missing"}" data-card="${esc(c.id)}"><div class="card-art">${src?`<img loading="lazy" src="${esc(src)}" alt="${esc(c.name)}" onerror="this.style.display='none';this.parentElement.textContent='Bild nicht verfügbar'">`:"Bild nicht verfügbar"}</div><b>${esc(c.name)}</b><small>${esc(c.setName)} · ${esc(c.localId)}</small><em>${has?"✓ IM BESITZ":"FEHLT"}</em></button>`}).join("")||"<p>Keine Karten in dieser Ansicht.</p>";
 document.querySelectorAll("[data-card]").forEach(b=>b.onclick=()=>openCard(b.dataset.card));
 document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));
}
function openCard(id){
 const c=allCards.find(x=>x.id===id);if(!c)return;selected=id;const has=!!saved.owned?.[id],src=imageUrl(c,"high");
 $("detail").hidden=false;$("detailTitle").textContent=c.name;$("detailSet").textContent=`${c.setName} · ${c.localId}${c.releaseDate?" · "+c.releaseDate:""}`;
 $("detailImage").src=src;$("detailImage").alt=c.name;$("detailImage").style.display=src?"block":"none";
 $("detailText").textContent=c.category==="Energy"?"Energiekarte":"Pokémon-Karte";
 const v=c.variants||{};$("variantInfo").textContent="Varianten: "+Object.entries(v).filter(([k,val])=>val).map(([k])=>k).join(", ");
 $("toggleOwned").textContent=has?"Aus Sammlung entfernen":"Als vorhanden markieren";$("toggleWish").textContent=saved.wish?.[id]?"♥ Auf Wunschliste":"♡ Auf Wunschliste";
}
$("toggleOwned").onclick=()=>{if(!selected)return;saved.owned??={};saved.owned[selected]=!saved.owned[selected];persist();openCard(selected)};
$("toggleWish").onclick=()=>{if(!selected)return;saved.wish??={};saved.wish[selected]=!saved.wish[selected];persist();openCard(selected)};
$("closeDetail").onclick=()=>{$("detail").hidden=true;selected=null};
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{tab=b.dataset.tab;render()});
$("search").oninput=render;$("setSelect").onchange=e=>{activeSet=e.target.value;render()};
if("serviceWorker"in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});
loadCatalog();