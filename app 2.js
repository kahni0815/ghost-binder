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
const IMAGE_OVERRIDES=[
 {test:c=>(c.name==="コダック"||c.name==="Psyduck")&&String(c.localId)==="010"&&/化石の秘密|Mystery of the Fossils/i.test(c.setName),url:"https://i.ebayimg.com/images/g/uoAAAOSwd~9mcLrW/s-l1600.jpg"},
 {test:c=>c.name==="Gengar"&&String(c.localId).toUpperCase()==="H09"&&/Skyridge/i.test(c.setName),url:"https://kaartenverzamelen.nl/cdn/shop/files/E-Series_Skyridge_Holo_Gengar_H9_106786e3-3367-4e83-883d-c925156a63d7.jpg?v=1755551481"},
 {test:c=>(c.name==="パンプジン"||c.name==="Gourgeist")&&String(c.localId)==="025"&&/覚醒の勇者|Awakened Heroes/i.test(c.setName),url:"https://media.okini.land/153331-large_default/pokemon-tcg-sm4s-025-050-u-gourgeist.jpg"},
 {test:c=>(c.name==="ハネッコ"||c.name==="Hoppip")&&String(c.localId)==="008"&&/超爆インパクト|Super-Burst Impact/i.test(c.setName),url:"https://www.pokemon-card.com/assets/images/card_images/large/SM8/035300_P_HANEKKO.jpg"},
 {test:c=>(c.name==="アセロラ"||c.name==="Acerola")&&String(c.localId)==="128"&&/GXウルトラシャイニー|GX Ultra Shiny/i.test(c.setName),url:"https://media.okini.land/154401-large_default/pokemon-tcg-sm8b-128-150-acerola.jpg"},
 {test:c=>c.name==="Gengar"&&String(c.localId).toUpperCase()==="TG06"&&/Verlorener Ursprung|Lost Origin/i.test(c.setName),url:"https://kaartenverzamelen.nl/cdn/shop/files/Lost_Origin_Trainer_Gallery_Holo_Gengar_TG6_30_097e5de2-b656-4ec7-af67-b81fee0902e7.png?v=1755618960"},
 {test:c=>(c.name==="Nebulak"||c.name==="Gastly")&&String(c.localId)==="7"&&/McDonald/i.test(c.setName),url:"https://cdn.d-tech-srl.com/singlecards/pokemon/gastly-holo-promo-7-12-mcdonald-s-collection-2019.jpg"},
 {test:c=>(c.name==="Alpollo"||c.name==="Haunter")&&String(c.localId)==="027"&&/MEP Black Star Promos|Mega Evolution Black Star Promos/i.test(c.setName),url:"https://www.serebii.net/card/megapromos/27.jpg"},
 {test:c=>c.name==="Gengar"&&String(c.localId)==="018"&&/30 Jahre: Klassische Sammlung|30th Classic Collection/i.test(c.setName),url:"https://images.dexli.st/de/de-30th-c-018-050eb62e93/low.webp"}
];
function imageUrl(card,quality="low"){const override=IMAGE_OVERRIDES.find(x=>x.test(card));return card.directImage||(override&&override.url)||(card.image?card.image+"/"+quality+".webp":"")}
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

  // Curated cameo checklist for the complete Gastly/Haunter/Gengar line.
  // EN and JP printings are looked up in their own TCGdex language catalogues.
  const cameoDefs=[
   {lang:"EN",set:"30th Celebration",number:"154",name:"Gengar ex",pokemon:"Gastly, Haunter"},
   {lang:"EN",set:"30th Celebration",number:"150",name:"Pikachu ex",pokemon:"Gengar"},
   {lang:"EN",set:"Temporal Forces",number:"177",name:"Gastly",pokemon:"Haunter, Gengar"},
   {lang:"EN",set:"Temporal Forces",number:"211",name:"Morty's Conviction",pokemon:"Gengar"},
   {lang:"EN",set:"151",number:"173",name:"Pikachu",pokemon:"Gengar"},
   {lang:"EN",set:"Scarlet & Violet",number:"214",name:"Greavard",pokemon:"Gastly, Gengar"},
   {lang:"EN",set:"SV Promos",number:"224",name:"Paradise Resort",pokemon:"Haunter"},
   {lang:"EN",set:"Brilliant Stars",number:"TG16",name:"Mimikyu V",pokemon:"Gengar"},
   {lang:"EN",set:"Unbroken Bonds",number:"187",name:"Surprise Box",pokemon:"Gengar"},
   {lang:"JP",setId:"sm-p",number:"395",name:"Acerola",nameJa:"アセロラ",pokemon:"Haunter, Gengar"},
   {lang:"JP",setId:"sm-p",number:"286",name:"Psyduck",nameJa:"コダック",pokemon:"Haunter, Gengar"},
   {lang:"EN",set:"Neo Revelation",number:"63",name:"Rocket's Hideout",pokemon:"Gengar"},
   {lang:"JP",setId:"vs",number:"23",name:"Morty's Marowak",nameJa:"マツバのガラガラ",pokemon:"Gastly"},
   {lang:"EN",set:"Gym Heroes",number:"97",name:"Blaine's Quiz #1",pokemon:"Gengar"},
   {lang:"EN",set:"Gym Heroes",number:"58",name:"Sabrina's Haunter",pokemon:"Gastly, Gengar"},
   {lang:"EN",set:"Team Rocket",number:"76",name:"Imposter Oak's Revenge",pokemon:"Gengar"},
   {lang:"JP",setId:"vending-machine-3",number:"",name:"Bill's PC",nameJa:"マサキのパソコン",pokemon:"Gengar"},
   {lang:"JP",setId:"xy-p",number:"rina",name:"Gourgeist",nameJa:"パンプジン",pokemon:"Gastly, Haunter, Gengar"},
   {lang:"JP",setId:"neo-era-promos",number:"55",name:"Hoppip",nameJa:"ハネッコ",pokemon:"Gengar"},
   {lang:"ZH",setId:"collection-151",number:"172",name:"Pikachu",nameJa:"皮卡丘",pokemon:"Gengar"},
   {lang:"JP",setId:"vending-machine-3",number:"",name:"The Puzzle of Pokémon Tower?",nameJa:"ポケモンタワーのなぞ",pokemon:"Gastly, Haunter, Gengar"},
   {lang:"OTHER",setId:"sv-p",number:"52",name:"Victini ex",pokemon:"Gengar"}
  ];
  const jpAPI="https://api.tcgdex.net/v2/ja";
  const zhAPI="https://api.tcgdex.net/v2/zh-tw";
  const defKey=def=>[def.lang,def.setId||def.set,def.number||def.name].join("|");
  const foundCameoKeys=new Set();
  const catalogs={EN:await getJson(FALLBACK+"/sets"),JP:await getJson(jpAPI+"/sets").catch(()=>[]),ZH:await getJson(zhAPI+"/sets").catch(()=>[]),OTHER:await getJson(FALLBACK+"/sets")};
  for(const def of cameoDefs){
   const catalog=catalogs[def.lang]||catalogs.EN;
   let set=catalog.find(s=>(def.setId&&(s.id||"").toLowerCase()===def.setId)||(def.set&&(s.name||"").toLowerCase().includes(def.set.toLowerCase())));
   // Some localized catalogues use a different set ID; try a readable set-name fallback.
   if(!set&&def.lang==="JP"&&def.setId==="web")set=catalog.find(s=>/expansion sheet|ポケモンweb|web/i.test((s.name||"")+" "+(s.id||"")));
   if(!set&&def.lang==="JP"&&def.setId==="xy-p")set=catalog.find(s=>/xy promos|xy-p|art academy|カードゲームイラスト/i.test((s.name||"")+" "+(s.id||"")));
   if(!set&&def.lang==="JP"&&def.setId==="neo-era-promos")set=catalog.find(s=>/neo era promos|neo era|ポケモンカードになったワケ/i.test((s.name||"")+" "+(s.id||"")));
   const languageAPI=def.lang==="JP"?jpAPI:def.lang==="ZH"?zhAPI:FALLBACK;
   let full=null, brief=null;
   if(set){
    try{full=await getJson(languageAPI+"/sets/"+encodeURIComponent(set.id))}
    catch(e){console.warn("Cameo-Setdetails fehlen",set.id,e)}
    if(full) brief=(full.cards||[]).find(x=>(def.number&&String(x.localId).toLowerCase()===def.number.toLowerCase())||((x.name||"").toLowerCase()===def.name.toLowerCase())||(def.nameJa&&(x.name||"")===def.nameJa));
   }
   // The catalogue's set IDs and printed collector numbers are not always consistent.
   // If the configured set lookup fails, scan the language catalogue for an exact card-name match.
   if(!brief){
    const candidates=catalog;
    const cache=new Map();
    for(let i=0;i<candidates.length&&!brief;i+=12){
     const batch=candidates.slice(i,i+12);
     const loaded=await Promise.all(batch.map(async candidate=>{
      try{return {candidate,full:await getJson(languageAPI+"/sets/"+encodeURIComponent(candidate.id))}}
      catch(e){return null}
     }));
     for(const entry of loaded.filter(Boolean)){
      cache.set(entry.candidate.id,entry.full);
      const cards=entry.full.cards||[];
      const exact=cards.find(x=>(def.nameJa&&(x.name||"")===def.nameJa)||((x.name||"").toLowerCase()===def.name.toLowerCase()));
      if(exact){
       set=entry.candidate;full=entry.full;brief=exact;break;
      }
     }
    }
   }
   let manualImage="";
   if(!brief&&def.lang==="JP"&&def.nameJa==="マツバのガラガラ"){
    set={id:"pokemon-vs",name:"Pokémon VS"};
    brief={id:"manual-jp-mortys-marowak",localId:"023/141",name:"マツバのガラガラ"};
    manualImage="https://images.wikidexcdn.net/mwuploads/wikidex/thumb/1/1e/latest/20240819161424/Morty%27s_Marowak_%28Pok%C3%A9mon_VS_JTCG%29.png/640px-Morty%27s_Marowak_%28Pok%C3%A9mon_VS_JTCG%29.png";
   }
   if(!brief&&def.lang==="JP"&&def.nameJa==="マサキのパソコン"){
    set={id:"expansion-sheet-3",name:"拡張シート 第3弾（緑版）"};
    brief={id:"manual-jp-bills-pc",localId:"—",name:"マサキのパソコン"};
    manualImage="https://s3-ap-northeast-1.amazonaws.com/jiraffe-magi/prod/images/item/2639409/1.jpg";
   }
   if(!brief&&def.lang==="JP"&&def.nameJa==="ポケモンタワーのなぞ"){
    set={id:"expansion-sheet-3",name:"拡張シート 第3弾（緑版）"};
    brief={id:"manual-jp-pokemon-tower-puzzle",localId:"49",name:"ポケモンタワーのなぞ？"};
    manualImage="https://assets.catawiki.com/image/cw_ldp_l/plain/assets/catawiki/assets/2025/2/9/b/c/e/bce5a291-8d9c-48f7-9d91-8253448efdd2.jpg";
   }
   if(!brief){console.warn("Cameo-Karte nach vollständiger Sprachkatalogsuche nicht gefunden",def);continue;}
   const id=def.lang==="EN"?brief.id:(def.lang==="JP"?"ja":def.lang==="ZH"?"zh-tw":"other")+":"+brief.id;
   const existing=matches.find(x=>def.lang==="EN"?x.brief.id===brief.id:x.cardId===id);
   if(existing){
    // A card can be both a main Gastly/Haunter/Gengar card and a cameo for the other members of the line.
    existing.cameo=true;existing.cameoPokemon=def.pokemon;existing.language=def.lang;
    existing.apiBase=def.lang==="JP"?jpAPI:def.lang==="ZH"?zhAPI:FALLBACK;
    existing.cardId=id;existing.setName=full.name||set.name;existing.setId=set.id;
    existing.releaseDate=full.releaseDate||set.releaseDate||"";
   }else{
    matches.push({brief,setName:full?.name||set.name,setId:set.id,releaseDate:full?.releaseDate||set.releaseDate||"",cameo:true,cameoPokemon:def.pokemon,language:def.lang,apiBase:def.lang==="JP"?jpAPI:def.lang==="ZH"?zhAPI:FALLBACK,cardId:id,manualImage});
    matchIds.add(id);
   }
   foundCameoKeys.add(defKey(def));
  }
  const cameoCount=matches.filter(x=>x.cameo).length;
  const foundCameos=matches.filter(x=>x.cameo).map(x=>x.brief.name||x.brief.id);
  const missingCameos=cameoDefs.filter(def=>!foundCameoKeys.has(defKey(def)));
  console.info("Ghost Binder Cameos gefunden:",foundCameos,"Nicht zugeordnet:",missingCameos);
  for(let i=0;i<matches.length;i+=10){
   $("status").textContent=`Lade passende Karten ${Math.min(i+10,matches.length)} von ${matches.length} …`;
   const batch=matches.slice(i,i+10);
   const results=await Promise.all(batch.map(async item=>{
    let card=item.brief;
    const detailAPI=item.apiBase||(item.language==="JP"?jpAPI:item.language==="ZH"?zhAPI:item.language==="EN"?FALLBACK:API);
    try{card=await getJson(detailAPI+"/cards/"+encodeURIComponent(item.brief.id))}catch(e){console.warn("Kartendetails fehlen",item.brief.id,e)}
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
    return {...card,id:item.cardId||card.id||item.brief.id,setName:item.setName,setId:item.setId,releaseDate:item.releaseDate,image, directImage:item.manualImage||"",localId:card.localId||item.brief.localId||"",cameo:!!item.cameo,cameoPokemon:item.cameoPokemon||"",language:item.language||"DE"};
   }));
   detailed.push(...results);
  }
  // Ghost Binder contains only cards whose card name is Nebulak, Alpollo or Gengar.
  // Energy and trainer cards are intentionally excluded.
  allCards=detailed.filter(c=>names.test(c.name||"")||c.cameo).sort((a,b)=>(a.releaseDate||"9999").localeCompare(b.releaseDate||"9999")||a.setName.localeCompare(b.setName,"de")||String(a.localId).localeCompare(String(b.localId),undefined,{numeric:true}));
  if(!allCards.length)throw Error("Es wurden keine passenden Karten gefunden.");
  const missingLabel=missingCameos.map(def=>def.nameJa||def.name).join(", ");
  $("status").textContent=`Katalog geladen: ${allCards.length} passende Karten aus ${sets.length} Sets · ${cameoCount} von 22 Cameos gefunden (inkl. Japanisch). Nicht gefunden: ${missingLabel}`;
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