const API="https://api.tcgdex.net/v2/de";
const FALLBACK="https://api.tcgdex.net/v2/en";
const KEY="ghost-binder-collection-v3";
let saved=JSON.parse(localStorage.getItem(KEY)||"{}"), allCards=[], activeSet="Alle Sets", tab="binder", selected=null, loading=false;
const $=id=>document.getElementById(id);
const names=/^(Nebulak|Alpollo|Gengar)(?:[- ]|$)/i;
const psychicEnergy=/Psycho-Energie|Psychic Energy/i;
const darknessEnergy=/finsternis|darkness|unlicht|dunkelheit/i;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function persist(){localStorage.setItem(KEY,JSON.stringify(saved));render()}
function imageUrl(card,quality="low"){return card.image?card.image+"/"+quality+".webp":""}
function imageCandidates(base){
 if(!base)return [];
 return [base+"/low.webp",base+"/low.png",base+"/high.webp",base+"/high.png"];
}
async function recoverImage(img){
 if(img.dataset.recovering==="1")return;
 img.dataset.recovering="1";
 const candidates=[];
 const addBase=base=>{for(const u of imageCandidates(base))if(!candidates.includes(u))candidates.push(u)};
 // Try alternate formats and qualities for the original language first.
 const original=img.dataset.base||"";
 addBase(original);
 let found=false;
 for(const url of candidates){
  if(url===img.src)continue;
  if(await imageExists(url)){img.src=url;found=true;break;}
 }
 if(found)return;
 // If the German asset is absent, look up the English card by its card ID.
 try{
  const id=img.dataset.cardId;
  if(id){
   const english=await getJson(FALLBACK+"/cards/"+encodeURIComponent(id));
   addBase(english.image||"");
  }
 }catch(e){console.warn("Englische Karte per ID nicht gefunden",e)}
 // Some localized IDs differ; try matching by set ID and collector number.
 try{
  const setId=img.dataset.setId, localId=img.dataset.localId;
  if(setId&&localId){
   const set=await getJson(FALLBACK+"/sets/"+encodeURIComponent(setId));
   const match=(set.cards||[]).find(c=>String(c.localId)===String(localId));
   if(match){
    let full=match;
    try{full=await getJson(FALLBACK+"/cards/"+encodeURIComponent(match.id))}catch(e){}
    addBase(full.image||match.image||"");
   }
  }
 }catch(e){console.warn("Englische Karte per Set/Kartennummer nicht gefunden",e)}
 for(const url of candidates){
  if(url===img.src)continue;
  if(await imageExists(url)){img.src=url;return;}
 }
 img.style.display="none";
 img.parentElement.textContent="Bild nicht verfügbar";
}
async function imageExists(url){
 return new Promise(resolve=>{
  const probe=new Image();
  probe.onload=()=>resolve(true);
  probe.onerror=()=>resolve(false);
  probe.src=url+(url.includes("?")?"&":"?")+"ghostcheck=1";
 });
}
async function getJson(url){const r=await fetch(url);if(!r.ok)throw Error("HTTP "+r.status+" bei "+url);return r.json()}
function isEnergyCard(c){return /^(energy|energie)$/i.test(c.category||"") || !!c.energyType}
function isTarget(c){return names.test(c.name||"")}
function isWantedEnergy(c){
 const text=[c.name,c.energyType,c.type,c.effect,...(c.types||[])].filter(Boolean).join(" ").toLowerCase();
 return /psycho|psychic|finsternis|darkness|unlicht|dunkelheit|dark/i.test(text);
}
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
  const matchIds=new Set();
  for(const item of setResults){
   const full=item.full,s=item.summary;
   for(const c of (full.cards||[]))if(isTarget(c)){
    matches.push({brief:c,setName:full.name||s.name,setId:s.id,releaseDate:full.releaseDate||s.releaseDate||""});
    matchIds.add(c.id);
   }
  }

  // Curated artwork cameos: cards where Gastly, Haunter or Gengar appear
  // in the illustration but are not the card's named subject.
  const cameoDefs=[
   {set:"30th Celebration",number:"150",pokemon:"Gengar"},
   {set:"Temporal Forces",number:"211",pokemon:"Gengar"},
   {set:"151",number:"173",pokemon:"Gengar"},
   {set:"Scarlet & Violet",number:"214",pokemon:"Gastly, Gengar"},
   {set:"Scarlet & Violet Black Star Promos",number:"224",pokemon:"Haunter"},
   {set:"Brilliant Stars",number:"TG16",pokemon:"Gengar"},
   {set:"Unbroken Bonds",number:"187",pokemon:"Gengar"},
   {set:"Neo Revelation",number:"63",pokemon:"Gengar"},
   {set:"Gym Heroes",number:"97",pokemon:"Gengar"},
   {set:"Team Rocket",number:"76",pokemon:"Gengar"}
  ];
  try{
   const englishSets=await getJson(FALLBACK+"/sets");
   for(const def of cameoDefs){
    const set=englishSets.find(s=>(s.name||"").toLowerCase()===def.set.toLowerCase());
    if(!set)continue;
    let full;
    try{full=await getJson(FALLBACK+"/sets/"+encodeURIComponent(set.id))}catch(e){continue}
    const brief=(full.cards||[]).find(x=>String(x.localId).toLowerCase()===def.number.toLowerCase());
    if(!brief||matchIds.has(brief.id))continue;
    matches.push({brief,setName:full.name||set.name,setId:set.id,releaseDate:full.releaseDate||set.releaseDate||"",cameo:true,cameoPokemon:def.pokemon,language:"EN"});
    matchIds.add(brief.id);
   }
  }catch(e){console.warn("Cameo-Karten konnten nicht ergänzt werden",e)}
  for(let i=0;i<matches.length;i+=10){
   $("status").textContent=`Lade passende Karten ${Math.min(i+10,matches.length)} von ${matches.length} …`;
   const batch=matches.slice(i,i+10);
   const results=await Promise.all(batch.map(async item=>{
    let card=item.brief;
    try{card=await getJson(API+"/cards/"+encodeURIComponent(item.brief.id))}catch(e){console.warn("Kartendetails fehlen",item.brief.id)}
    let image=card.image||item.brief.image||"";
    if(!image){
     try{
      const english=await getJson(FALLBACK+"/cards/"+encodeURIComponent(item.brief.id));
      image=english.image||"";
     }catch(e){console.warn("Kein englisches Bild unter derselben Karten-ID",item.brief.id)}
    }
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
    return {...card,setName:item.setName,setId:item.setId,releaseDate:item.releaseDate,image,localId:card.localId||item.brief.localId||"",cameo:!!item.cameo,cameoPokemon:item.cameoPokemon||"",language:item.language||"DE"};
   }));
   detailed.push(...results);
  }
  // Ghost Binder contains only cards whose card name is Nebulak, Alpollo or Gengar.
  // Energy and trainer cards are intentionally excluded.
  allCards=detailed.filter(c=>names.test(c.name||"")||c.cameo).sort((a,b)=>(a.releaseDate||"9999").localeCompare(b.releaseDate||"9999")||a.setName.localeCompare(b.setName,"de")||String(a.localId).localeCompare(String(b.localId),undefined,{numeric:true}));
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
 $("cards").innerHTML=list.map(c=>{let has=!!saved.owned?.[c.id],src=imageUrl(c),base=c.image||"";return `<button class="binder-card ${has?"owned":"missing"}" data-card="${esc(c.id)}"><div class="card-art">${src?`<img loading="lazy" src="${esc(src)}" data-base="${esc(base)}" data-card-id="${esc(c.id)}" data-set-id="${esc(c.setId||"")}" data-local-id="${esc(c.localId||"")}" alt="${esc(c.name)}" onerror="recoverImage(this)">`:"Bild nicht verfügbar"}</div><b>${esc(c.name)}</b><small>${c.cameo?"CAMEO · ":""}${esc(c.setName)} · ${esc(c.localId)}${c.language==="EN"?" · EN":""}</small><em>${has?"✓ IM BESITZ":"FEHLT"}</em></button>`}).join("")||"<p>Keine Karten in dieser Ansicht.</p>";
 document.querySelectorAll("[data-card]").forEach(b=>b.onclick=()=>openCard(b.dataset.card));
 document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));
}
function openCard(id){
 const c=allCards.find(x=>x.id===id);if(!c)return;selected=id;const has=!!saved.owned?.[id],src=imageUrl(c,"high");
 $("detail").hidden=false;$("detailTitle").textContent=c.name;$("detailSet").textContent=`${c.setName} · ${c.localId}${c.releaseDate?" · "+c.releaseDate:""}`;
 $("detailImage").src=src;$("detailImage").alt=c.name;$("detailImage").style.display=src?"block":"none";
 $("detailText").textContent=c.cameo?"Cameo-Karte · im Artwork: "+c.cameoPokemon:"Pokémon-Karte";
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