const API="https://api.tcgdex.net/v2/de";
const FALLBACK="https://api.tcgdex.net/v2/en";
const KEY="ghost-binder-collection-v3";
let saved=JSON.parse(localStorage.getItem(KEY)||"{}"), allCards=[], activeSet="Alle Sets", tab="binder", selected=null, loading=false;
const $=id=>document.getElementById(id);
const names=/(?:^|[^A-Za-zÀ-ÿ])(?:(?:Dark|Mega)\s+)?(?:Nebulak|Gastly|Alpollo|Haunter|Gengar)(?:$|[^A-Za-zÀ-ÿ])|(?:ゴースト|ゴース|ゲンガー)/i;
const psychicEnergy=/Psycho-Energie|Psychic Energy/i;
const darknessEnergy=/finsternis|darkness|unlicht|dunkelheit/i;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function persist(){localStorage.setItem(KEY,JSON.stringify(saved));render()}
const PHOTO_DB="ghost-binder-photos-v1";
function openPhotoDB(){
 return new Promise((resolve,reject)=>{
  if(!("indexedDB"in window)){reject(Error("Dieser Browser unterstützt den Fotospeicher nicht."));return;}
  const request=indexedDB.open(PHOTO_DB,1);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains("photos"))db.createObjectStore("photos")};
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error||Error("Fotospeicher konnte nicht geöffnet werden."));
 });
}
async function saveCardPhoto(id,blob){
 const db=await openPhotoDB();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction("photos","readwrite");
  tx.objectStore("photos").put(blob,id);
  tx.oncomplete=()=>{db.close();resolve()};
  tx.onerror=()=>{db.close();reject(tx.error||Error("Foto konnte nicht gespeichert werden."))};
 });
}
async function getCardPhoto(id){
 const db=await openPhotoDB();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction("photos","readonly"),request=tx.objectStore("photos").get(id);
  request.onsuccess=()=>{const result=request.result||null;db.close();resolve(result)};
  request.onerror=()=>{db.close();reject(request.error||Error("Foto konnte nicht geladen werden."))};
 });
}
async function deleteCardPhoto(id){
 const db=await openPhotoDB();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction("photos","readwrite");
  tx.objectStore("photos").delete(id);
  tx.oncomplete=()=>{db.close();resolve()};
  tx.onerror=()=>{db.close();reject(tx.error||Error("Foto konnte nicht gelöscht werden."))};
 });
}
async function compressPhoto(file){
 if(!file||!file.type.startsWith("image/"))throw Error("Bitte wähle ein Bild aus.");
 const bitmap=await createImageBitmap(file);
 const scale=Math.min(1,1400/Math.max(bitmap.width,bitmap.height));
 const canvas=document.createElement("canvas");
 canvas.width=Math.max(1,Math.round(bitmap.width*scale));
 canvas.height=Math.max(1,Math.round(bitmap.height*scale));
 canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);
 bitmap.close?.();
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("Foto konnte nicht verarbeitet werden.")),"image/jpeg",.84));
}
const photoObjectUrls=new Map();
async function photoUrl(id){
 const blob=await getCardPhoto(id);
 if(!blob)return "";
 if(photoObjectUrls.has(id))return photoObjectUrls.get(id);
 const url=URL.createObjectURL(blob);photoObjectUrls.set(id,url);return url;
}
async function showSavedPhotos(){
 for(const card of allCards){
  const url=await photoUrl(card.id).catch(()=> "");
  if(!url)continue;
  const tile=document.querySelector('[data-card="'+CSS.escape(card.id)+'"] .card-art');
  if(tile){tile.innerHTML="";const img=document.createElement("img");img.src=url;img.alt=card.name+" – eigenes Kartenfoto";tile.appendChild(img)}
 }
}
async function refreshDetailPhoto(){
 if(!selected)return;
 const url=await photoUrl(selected).catch(()=> "");
 const img=$("detailImage");
 if(url){img.src=url;img.style.display="block";img.dataset.customPhoto="1";$("detailText").textContent="Eigenes Kartenfoto"}
 $("removePhoto").hidden=!url;
}
async function handlePhotoSelection(event){
 const file=event.target.files?.[0];event.target.value="";
 if(!file||!selected)return;
 try{
  $("photoStatus").textContent="Foto wird gespeichert …";
  const blob=await compressPhoto(file);
  await saveCardPhoto(selected,blob);
  const old=photoObjectUrls.get(selected);if(old)URL.revokeObjectURL(old);
  photoObjectUrls.delete(selected);
  await refreshDetailPhoto();
  await showSavedPhotos();
  $("photoStatus").textContent="Eigenes Foto gespeichert.";
 }catch(error){$("photoStatus").textContent=error.message||"Foto konnte nicht gespeichert werden."}
}

const IMAGE_OVERRIDES=[
 {test:c=>(c.name==="コダック"||c.name==="Psyduck")&&String(c.localId)==="010"&&/化石の秘密|Mystery of the Fossils/i.test(c.setName),url:"https://i.ebayimg.com/images/g/uoAAAOSwd~9mcLrW/s-l1600.jpg"},
 {test:c=>c.name==="Gengar"&&String(c.localId).toUpperCase()==="H09"&&/Skyridge/i.test(c.setName),url:"https://www.serebii.net/card/skyridge/10.jpg"},
 {test:c=>(c.name==="パンプジン"||c.name==="Gourgeist")&&String(c.localId)==="025"&&/覚醒の勇者|Awakened Heroes/i.test(c.setName),url:"https://www.serebii.net/card/awakeninghero/25.jpg"},
 {test:c=>(c.name==="ハネッコ"||c.name==="Hoppip")&&String(c.localId)==="008"&&/超爆インパクト|Super-Burst Impact/i.test(c.setName),url:"https://www.pokemon-card.com/assets/images/card_images/large/SM8/035300_P_HANEKKO.jpg"},
 {test:c=>(c.name==="アセロラ"||c.name==="Acerola")&&String(c.localId)==="128"&&/GXウルトラシャイニー|GX Ultra Shiny/i.test(c.setName),url:"https://media.okini.land/154401-large_default/pokemon-tcg-sm8b-128-150-acerola.jpg"},
 {test:c=>c.name==="Gengar"&&String(c.localId).toUpperCase()==="TG06"&&/Verlorener Ursprung|Lost Origin/i.test(c.setName),url:"https://totalcards.net/cdn/shop/files/pkm-lor-tg06.jpg?v=1711534759&width=535"},
 {test:c=>(c.name==="Nebulak"||c.name==="Gastly")&&String(c.localId)==="7"&&/McDonald/i.test(c.setName),url:"https://images.pokemontcg.io/mcd19/7_hires.png"},
 {test:c=>(c.name==="Alpollo"||c.name==="Haunter")&&String(c.localId).replace(/^0+/,"")==="27",url:"https://img.opencard.cloud/2026/11/Haunter-7.webp"},
 {test:c=>c.name==="Gengar"&&String(c.localId).replace(/^0+/,"")==="18"&&/30 Jahre: Klassische Sammlung|30th Classic Collection/i.test(c.setName),url:"https://cdn.cardinv.de/cardinv/pokemon/namejoin/30th-c/018-5316f754.thumb.jpg"},
 {test:c=>/^Mega[- ]?Gengar(?:[- ]|$)/i.test(c.name||"")&&String(c.localId).replace(/^0+/,"")==="73"&&/MEP Black Star Promos/i.test(c.setName),url:"https://images.pokemontcg.io/mep/73_hires.png"}
];
function imageUrl(card,quality="low"){if(card.language==="JP")return "";const override=IMAGE_OVERRIDES.find(x=>x.test(card));return (override&&override.url)||card.directImage||(card.image?card.image+"/"+quality+".webp":"")}
function imageCandidates(base){
 if(!base)return [];
 return [base+"/low.webp",base+"/low.png",base+"/low.jpg",base+"/high.webp",base+"/high.png",base+"/high.jpg"];
}
function japaneseSeriesFolders(seriesId,setId){
 const raw=String(seriesId||"").trim();
 const id=String(setId||"").trim();
 const folders=[];
 const add=value=>{if(value&&!folders.includes(value))folders.push(value)};
 // TCGdex's Japanese CDN paths use the series folder, not necessarily
 // the series label shown in the app. Missing manifest entries still have
 // images at the documented /ja/{series}/{set}/{localId}/ path.
 if(/^SM/i.test(id))add("SM");
 else if(/^SV/i.test(id))add("SV");
 else if(/^S/i.test(id))add("S");
 else if(/^M[0-9]/i.test(id))add("M");
 // Preserve a real series ID from the set response (including legacy folders).
 if(/^[A-Za-z0-9_-]{1,24}$/.test(raw)){
  if(/^(sm|sv|s|m)$/i.test(raw))add(raw.toUpperCase());
  else add(raw);
 }
 // Older Japanese printings and sets missing from datas.json are not
 // consistently represented by the series metadata; try known CDN folders.
 for(const folder of ["base","S","SM","M","SV"])add(folder);
 return folders;
}
async function recoverImage(img){
 if(img.dataset.recovering==="1")return;
 img.dataset.recovering="1";
 const candidates=[];
 const addBase=base=>{for(const u of imageCandidates(base))if(!candidates.includes(u))candidates.push(u)};
 // Try alternate formats and qualities for the original language first.
 const original=img.dataset.base||"";
 addBase(original);
 // Japanese TCGdex assets can exist even when the API omits the image field.
 const setId=img.dataset.setId||"";
 const localId=img.dataset.localId||"";
 const seriesFolders=japaneseSeriesFolders(img.dataset.seriesId,setId);
 if(setId&&localId){
  for(const folder of seriesFolders){
   addBase(`https://assets.tcgdex.net/ja/${folder}/${setId}/${localId}`);
  }
 }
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
 // In the detail view the image is a direct child of the whole panel.
 // Never replace that panel's textContent: it would delete the close button
 // and trap the user in the overlay when an image is unavailable.
 if(img.id==="detailImage"){
  $("detailText").textContent="Bild nicht verfügbar";
 }else if(img.parentElement){
  img.parentElement.textContent="Bild nicht verfügbar";
 }
}
const englishMirrorCache=new Map();
function englishPokemonName(japaneseName){
 const n=String(japaneseName||"");
 if(/メガ.*ゲンガー|メガゲンガー/.test(n))return "Mega Gengar";
 if(/ゲンガー/.test(n))return "Gengar";
 if(/ゴースト/.test(n))return "Haunter";
 if(/ゴース/.test(n))return "Gastly";
 return "";
}
async function findEnglishMirror(card,brief){
 const englishName=englishPokemonName(card.name||brief.name);
 if(!englishName)return "";
 const key=englishName+"|"+String(card.localId||brief.localId||"")+"|"+String(card.hp||"")+"|"+String(card.illustrator||"");
 if(englishMirrorCache.has(key))return englishMirrorCache.get(key);
 const task=(async()=>{
  try{
   const query=encodeURIComponent(englishName.replace(/^Mega /,""));
   const candidates=await getJson(FALLBACK+"/cards?name="+query);
   if(!Array.isArray(candidates)||!candidates.length)return "";
   const number=String(card.localId||brief.localId||"").replace(/^0+(?=\\d)/,"").toLowerCase();
   const ranked=candidates.map(x=>({...x,numberMatch:String(x.localId||"").replace(/^0+(?=\\d)/,"").toLowerCase()===number?1:0}))
    .sort((a,b)=>b.numberMatch-a.numberMatch);
   let best=null,bestScore=-1;
   // Compare card facts as well as the collector number. A same-name card
   // alone is not enough: it could be a different artwork or printing.
   for(const candidate of ranked.slice(0,18)){
    let full;
    try{full=await getJson(FALLBACK+"/cards/"+encodeURIComponent(candidate.id))}
    catch(e){continue}
    let score=0;
    if(candidate.numberMatch)score+=2;
    if(card.illustrator&&full.illustrator&&String(card.illustrator).toLowerCase()===String(full.illustrator).toLowerCase())score+=6;
    if(card.hp&&full.hp&&Number(card.hp)===Number(full.hp))score+=4;
    if(card.category&&full.category&&card.category===full.category)score+=1;
    const jpSuffix=/ex|vstar|vmax|v|gx|mega/i.exec(String(card.name||""));
    const enSuffix=/ex|vstar|vmax|v|gx/i.exec(String(full.name||""));
    if(jpSuffix&&enSuffix&&jpSuffix[0].toLowerCase()===enSuffix[0].toLowerCase())score+=2;
    if(full.image&&score>bestScore){best=full;bestScore=score}
   }
   // Require corroborating metadata (or a precise number match plus matching HP).
   return best&&bestScore>=7?best.image||"": "";
  }catch(e){console.warn("Englischer Kartenabgleich fehlgeschlagen",englishName,e);return ""}
 })();
 englishMirrorCache.set(key,task);
 return task;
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

  // Load the Japanese catalogue independently: its set IDs and card IDs are language-specific.
  const jpAPI="https://api.tcgdex.net/v2/ja";
  const jpSets=await getJson(jpAPI+"/sets");
  jpSets.sort((a,b)=>(a.releaseDate||"9999").localeCompare(b.releaseDate||"9999")||a.name.localeCompare(b.name,"ja"));
  const jpSetResults=[];
  for(let i=0;i<jpSets.length;i+=8){
   const batch=jpSets.slice(i,i+8);
   $("status").textContent=`Prüfe japanische Sets ${Math.min(i+batch.length,jpSets.length)} von ${jpSets.length} …`;
   const results=await Promise.all(batch.map(async set=>{
    try{return {summary:set,full:await getJson(jpAPI+"/sets/"+encodeURIComponent(set.id))}}
    catch(e){console.warn("Japanisches Set konnte nicht geladen werden",set.id,e);return null}
   }));
   jpSetResults.push(...results.filter(Boolean));
  }
  let japaneseMainCount=0;
  for(const item of jpSetResults){
   const full=item.full,set=item.summary;
   // A few Japanese set endpoints return null; skip those sets instead of
   // aborting the entire catalogue load.
   if(!full||!set)continue;
   const fullSerie=full.serie;
   const setSerie=set.serie;
   const seriesId=(typeof fullSerie==="string"?fullSerie:fullSerie?.id)||(typeof setSerie==="string"?setSerie:setSerie?.id)||set.series?.id||"";
   for(const c of (full.cards||[]))if(isTarget(c)&&!isEnergyCard(c)){
    matches.push({brief:c,setName:full.name||set.name,setId:set.id,seriesId,releaseDate:full.releaseDate||set.releaseDate||"",language:"JP",apiBase:jpAPI,cardId:"ja:"+c.id});
    japaneseMainCount++;
   }
  }
  console.info("Japanische Hauptkarten gefunden:",japaneseMainCount,"in",jpSetResults.length,"Sets");

  // Curated cameo checklist for the complete Gastly/Haunter/Gengar line.
  // EN and JP printings are looked up in their own TCGdex language catalogues.
  const cameoDefs=[
   {lang:"EN",set:"30th Celebration",number:"154",name:"Gengar ex",pokemon:"Gastly, Haunter"},
   {lang:"EN",set:"Temporal Forces",number:"177",name:"Gastly",pokemon:"Haunter, Gengar"},
   {lang:"EN",set:"Unbroken Bonds",number:"187",name:"Surprise Box",pokemon:"Gengar"},
   {lang:"EN",set:"Neo Revelation",number:"63",name:"Rocket's Hideout",pokemon:"Gengar"},
   {lang:"JP",setId:"vs",number:"23",name:"Morty's Marowak",nameJa:"マツバのガラガラ",pokemon:"Gastly"},
   {lang:"EN",set:"Gym Heroes",number:"97",name:"Blaine's Quiz #1",pokemon:"Gengar"},
   {lang:"EN",set:"Gym Heroes",number:"58",name:"Sabrina's Haunter",pokemon:"Gastly, Gengar"},
   {lang:"EN",set:"Team Rocket",number:"76",name:"Imposter Oak's Revenge",pokemon:"Gengar"},
   {lang:"JP",setId:"vending-machine-3",number:"",name:"Bill's PC",nameJa:"マサキのパソコン",pokemon:"Gengar"},
   {lang:"JP",setId:"vending-machine-3",number:"",name:"The Puzzle of Pokémon Tower?",nameJa:"ポケモンタワーのなぞ",pokemon:"Gastly, Haunter, Gengar"},
  ];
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
    if(def.lang==="JP"){existing.englishName=def.name;existing.englishSetName=def.setId==="vs"?"Pokémon VS":"Expansion Sheet 3 (Green)";}
    existing.apiBase=def.lang==="JP"?jpAPI:def.lang==="ZH"?zhAPI:FALLBACK;
    existing.cardId=id;existing.setName=full?.name||set.name;existing.setId=set.id;
    existing.releaseDate=full?.releaseDate||set.releaseDate||"";
   }else{
    matches.push({brief,setName:full?.name||set.name,setId:set.id,englishName:def.lang==="JP"?def.name:"",englishSetName:def.lang==="JP"?(def.setId==="vs"?"Pokémon VS":"Expansion Sheet 3 (Green)"):"",seriesId:(typeof full?.serie==="string"?full.serie:full?.serie?.id)||(typeof set?.serie==="string"?set.serie:set?.serie?.id)||set?.series?.id||"",releaseDate:full?.releaseDate||set.releaseDate||"",cameo:true,cameoPokemon:def.pokemon,language:def.lang,apiBase:def.lang==="JP"?jpAPI:def.lang==="ZH"?zhAPI:FALLBACK,cardId:id,manualImage});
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
    // Some Japanese set images exist on the TCGdex CDN even when the API
    // omits the image field. Rebuild the documented asset path from set data.
    if(!image&&item.language==="JP"&&item.setId&&item.brief.localId){
     const folder=japaneseSeriesFolders(item.seriesId,item.setId)[0];
     if(folder)image=`https://assets.tcgdex.net/ja/${folder}/${item.setId}/${item.brief.localId}`;
    }
    if(image&&item.language==="JP"&&!card.image&&!item.brief.image){
     // Verify reconstructed Japanese CDN paths before accepting them. A URL
     // string alone is not proof that the scan exists.
     if(!await imageExists(image+"/low.webp"))image="";
    }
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
    // Last resort for Japanese-only set IDs: search the English Pokémon name,
    // then verify likely twins using collector number, illustrator and HP.
    if(!image&&item.language==="JP"){
     image=await findEnglishMirror(card,item.brief);
    }
    const cm=card.pricing?.cardmarket||null;
    const holo=!!(card.variants?.holo||card.variants?.firstEditionHolo||card.variants?.firstEditionHolofoil);
    const marketPrice=cm?(holo?(cm["trend-holo"]??cm["avg30-holo"]??cm["avg-holo"]??cm.trend??cm.avg30??cm.avg):(cm.trend??cm.avg30??cm.avg)):null;
    return {...card,id:item.cardId||card.id||item.brief.id,setName:item.setName,setId:item.setId,seriesId:item.seriesId||"",releaseDate:item.releaseDate,image, directImage:item.manualImage||"",localId:card.localId||item.brief.localId||"",cameo:!!item.cameo,cameoPokemon:item.cameoPokemon||"",language:item.language||"DE",englishName:item.englishName||"",englishSetName:item.englishSetName||"",marketPrice:Number.isFinite(Number(marketPrice))&&marketPrice!==null?Number(marketPrice):null,marketUpdated:cm?.updated||""};
   }));
   detailed.push(...results);
  }
  // Add English labels for Japanese cards when the English TCGdex catalogue
  // has a corresponding set and collector number.
  const englishSetCache=new Map();
  const englishSets=await getJson(FALLBACK+"/sets");
  const englishSetById=new Map(englishSets.map(set=>[String(set.id).toLowerCase(),set]));
  const japaneseToEnglishName=name=>{
   const n=String(name||"");
   if(/メガ.*ゲンガー|メガゲンガー/.test(n))return "Mega Gengar";
   if(/ゲンガー/.test(n))return "Gengar";
   if(/ゴースト/.test(n))return "Haunter";
   if(/ゴース/.test(n))return "Gastly";
   return n;
  };
  for(const card of detailed.filter(x=>x.language==="JP")){
   card.englishName=card.englishName||japaneseToEnglishName(card.name);
   const knownJapaneseSetNames={
    "拡張パック":"Base Set",
    "化石の秘密":"Fossil",
    "ジャングル":"Jungle",
    "ロケット団":"Team Rocket",
    "闇からの挑戦":"Gym Challenge",
    "リーダーズスタジアム":"Gym Heroes",
    "伝説の飛翔":"Skyridge",
    "覚醒の勇者":"Awakened Heroes",
    "タッグボルト":"Tag Bolt",
    "ダブルブレイズ":"Double Blaze",
    "漆黒のガイスト":"Jet-Black Spirit",
    "ムニキスゼロ":"Munikis Zero",
    "MEGAドリームex":"Mega Dream ex",
    "スターターセット MEGA メガゲンガーex":"Mega Gengar ex Starter Set",
    "スタートデッキ100 バトルコレクション":"Start Deck 100 Battle Collection",
    "拡張シート 第3弾（緑版）":"Expansion Sheet 3 (Green)",
    "ポケモンVS":"Pokémon VS",
    "ポケモンカードVS":"Pokémon VS",
    "ポケモンカードゲーム ソード＆シールド":"Pokémon Sword & Shield",
    "プロモカードパック":"Promo Card Pack"
   };
   card.englishSetName=knownJapaneseSetNames[card.setName]||"";
   const englishSet=englishSetById.get(String(card.setId||"").toLowerCase());
   if(!englishSet)continue;
   try{
    card.englishSetName=englishSet.name||card.englishSetName;
    let englishFull=englishSetCache.get(englishSet.id);
    if(!englishFull){
     englishFull=await getJson(FALLBACK+"/sets/"+encodeURIComponent(englishSet.id));
     englishSetCache.set(englishSet.id,englishFull);
    }
    const local=String(card.localId||"").toLowerCase();
    const counterpart=(englishFull.cards||[]).find(x=>String(x.localId||"").toLowerCase()===local);
    if(counterpart){
     let fullCounterpart=counterpart;
     try{fullCounterpart=await getJson(FALLBACK+"/cards/"+encodeURIComponent(counterpart.id))}catch(e){}
     if(fullCounterpart.name)card.englishName=fullCounterpart.name;
     card.englishSetName=englishFull.name||englishSet.name;
    }else{
     card.englishSetName=englishFull.name||englishSet.name;
    }
   }catch(e){console.warn("Englische Set-Bezeichnung nicht verfügbar",card.setId,e)}
  }
  // Tag Bolt Japanese Gengar & Mimikyu-GX printings: do not trust same-number English mirrors.
  for(const card of detailed){
   const number=String(card.localId||"").replace(/^0+/,"").split("/")[0];
   if(card.language==="JP"&&/タッグボルト|Tag Bolt/i.test(card.setName||"")&&["102","103","113"].includes(number)){
    card.englishName="Gengar & Mimikyu-GX";
    card.englishSetName="Tag Bolt";
   }
  }
  // Ghost Binder contains cards whose names contain Nebulak/Gastly, Alpollo/Haunter or Gengar.
  // Dark and Mega are accepted only directly before one of those Pokémon names.
  // Energy cards remain excluded; curated cameos are added separately.
  allCards=detailed.filter(c=>names.test(c.name||"")||c.cameo).concat((saved.customCards||[]).map(c=>({...c,language:"CUSTOM"}))).sort((a,b)=>(a.releaseDate||"9999").localeCompare(b.releaseDate||"9999")||a.setName.localeCompare(b.setName,"de")||String(a.localId).localeCompare(String(b.localId),undefined,{numeric:true}));
  if(!allCards.length)throw Error("Es wurden keine passenden Karten gefunden.");
  const missingLabel=missingCameos.map(def=>def.nameJa||def.name).join(", ");
  $("status").textContent=`Katalog geladen: ${allCards.length} passende Karten aus ${sets.length} Sets · ${cameoCount} von ${cameoDefs.length} Cameos gefunden (inkl. Japanisch). Nicht gefunden: ${missingLabel}`;
  render();
  // Authentication may finish before the card catalogue; refresh showcase options once cards exist.
  if(currentTrainerProfile) await loadShowcaseSelections();
 }catch(e){
  $("status").textContent="Der Live-Katalog konnte nicht geladen werden. Bitte Internetverbindung prüfen und Seite neu laden. ("+e.message+")";
  $("cards").innerHTML='<p>Keine Katalogdaten verfügbar.</p>';
 }
}
const money=value=>new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR"}).format(value);
function render(){
 const owned=Object.values(saved.owned||{}).filter(Boolean).length,wish=Object.values(saved.wish||{}).filter(Boolean).length;
 const ownedCards=allCards.filter(c=>saved.owned?.[c.id]);
 const marketTotal=ownedCards.reduce((sum,c)=>sum+(Number(c.marketPrice)||0),0);
 const paidTotal=ownedCards.reduce((sum,c)=>sum+(Number(saved.paid?.[c.id])||0),0);
 $("ownedCount").textContent=owned;$("wishCount").textContent=wish;$("totalValue").textContent=money(marketTotal);$("paidTotal").textContent=money(paidTotal);
 if(currentTrainerProfile&&$("ownProfileAvatar"))updateOwnProfileSummary();
 const setNames=[...new Set(allCards.map(c=>c.setName))];
 $("setSelect").innerHTML='<option>Alle Sets</option>'+setNames.map(s=>`<option ${s===activeSet?"selected":""}>${esc(s)}</option>`).join("");
 const q=$("search").value.toLowerCase();
 let list=allCards.filter(c=>(activeSet==="Alle Sets"||c.setName===activeSet)&&[c.name,c.setName,c.localId].join(" ").toLowerCase().includes(q));
 if(tab==="owned")list=list.filter(c=>saved.owned?.[c.id]);if(tab==="wishlist")list=list.filter(c=>saved.wish?.[c.id]);if(tab==="custom")list=list.filter(c=>c.setName==="Customkarten");
 $("cards").innerHTML=list.map(c=>{let has=!!saved.owned?.[c.id],src=imageUrl(c),base=c.image||"";return `<button class="binder-card ${has?"owned":"missing"}" data-card="${esc(c.id)}"><div class="card-art">${src?`<img loading="lazy" src="${esc(src)}" data-base="${esc(base)}" data-card-id="${esc(c.id)}" data-set-id="${esc(c.setId||"")}" data-series-id="${esc(c.seriesId||"")}" data-local-id="${esc(c.localId||"")}" alt="${esc(c.name)}" onerror="recoverImage(this)">`:"Bild nicht verfügbar"}</div><b>${esc(c.name)}${c.englishName?" · "+esc(c.englishName):""}</b><small>${c.cameo?"CAMEO · ":""}${esc(c.setName)}${c.englishSetName?" · "+esc(c.englishSetName):""} · ${esc(c.localId)}${c.language==="EN"?" · EN":c.language==="JP"?" · JP":c.language==="CUSTOM"?" · CUSTOM":""}</small><small class="card-price">${c.marketPrice!=null?money(c.marketPrice):saved.paid?.[c.id]!=null?"Bezahlt: "+money(saved.paid[c.id]):"Preis unbekannt"}</small><em>${has?"✓ IM BESITZ":"FEHLT"}</em></button>`}).join("")||"<p>Keine Karten in dieser Ansicht.</p>";
 document.querySelectorAll("[data-card]").forEach(b=>b.onclick=()=>openCard(b.dataset.card));
 document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));
 showSavedPhotos();
}
function openCard(id){
 const c=allCards.find(x=>x.id===id);if(!c)return;selected=id;const has=!!saved.owned?.[id],src=c.language==="CUSTOM"?"":imageUrl(c,"high");
 $("detail").hidden=false;$("detailTitle").textContent=c.englishName?c.name+" · "+c.englishName:c.name;$("detailSet").textContent=c.englishSetName?`${c.setName} · ${c.englishSetName} · ${c.localId||""}`:`${c.setName}${c.localId?" · "+c.localId:""}`;
 $("detailImage").src=src;$("detailImage").alt=c.name;$("detailImage").dataset.base=c.image||"";$("detailImage").dataset.cardId=c.id;$("detailImage").dataset.setId=c.setId||"";$("detailImage").dataset.seriesId=c.seriesId||"";$("detailImage").dataset.localId=c.localId||"";$("detailImage").onerror=()=>recoverImage($("detailImage"));$("detailImage").style.display=src?"block":"none";
 $("detailText").textContent=c.cameo?"Cameo-Karte · im Artwork: "+c.cameoPokemon:"Pokémon-Karte";
 const market=c.marketPrice!=null?money(c.marketPrice):"Keine Marktdaten verfügbar";
 $("marketPrice").textContent=c.language==="CUSTOM"?"Eigener Kartenpreis: "+market:"Cardmarket-Trend: "+market+(c.marketUpdated?" · Stand: "+new Date(c.marketUpdated).toLocaleDateString("de-DE"):"");
 $("paidPrice").value=saved.paid?.[id]??"";
 const v=c.variants||{};$("variantInfo").textContent="Varianten: "+Object.entries(v).filter(([k,val])=>val).map(([k])=>k).join(", ");
 $("toggleOwned").textContent=has?"Aus Sammlung entfernen":"Als vorhanden markieren";$("toggleWish").textContent=saved.wish?.[id]?"♥ Auf Wunschliste":"♡ Auf Wunschliste";
 $("photoStatus").textContent="";$("removePhoto").hidden=true;
 refreshDetailPhoto();
}
$("savePaidPrice").onclick=()=>{if(!selected)return;const raw=$("paidPrice").value.trim();saved.paid??={};if(raw===""){delete saved.paid[selected]}else{const amount=Number(raw.replace(",","."));if(!Number.isFinite(amount)||amount<0){$("paidStatus").textContent="Bitte einen gültigen Betrag eingeben.";return}saved.paid[selected]=Math.round(amount*100)/100}persist();openCard(selected);$("paidStatus").textContent="Kaufpreis gespeichert."};
$("toggleOwned").onclick=()=>{if(!selected)return;saved.owned??={};saved.owned[selected]=!saved.owned[selected];persist();openCard(selected)};
$("toggleWish").onclick=()=>{if(!selected)return;saved.wish??={};saved.wish[selected]=!saved.wish[selected];persist();openCard(selected)};
$("photoInput").onchange=handlePhotoSelection;
$("takePhoto").onclick=()=>{$("photoInput").click()};
$("removePhoto").onclick=async()=>{if(!selected)return;try{await deleteCardPhoto(selected);const old=photoObjectUrls.get(selected);if(old)URL.revokeObjectURL(old);photoObjectUrls.delete(selected);$("detailImage").dataset.customPhoto="";$("photoStatus").textContent="Eigenes Foto entfernt."; $("removePhoto").hidden=true;openCard(selected);showSavedPhotos()}catch(error){$("photoStatus").textContent=error.message||"Foto konnte nicht entfernt werden."}};
$("closeDetail").onclick=()=>{$("detail").hidden=true;selected=null};
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{tab=b.dataset.tab;render()});
$("search").oninput=render;$("setSelect").onchange=e=>{activeSet=e.target.value;render()};

function openAddCard(){
 $("addCardForm").reset();$("addCardType").value="normal";updateAddCardFields();$("addCardStatus").textContent="";$("addCardModal").hidden=false;
}
function updateAddCardFields(){
 const custom=$("addCardType").value==="custom";
 $("regularCardFields").hidden=custom;$("addCardSet").required=!custom;$("addCardNumber").required=!custom;
 $("addCardName").placeholder=custom?"Name der Customkarte":"Kartenname";
 $("addCardPrice").required=true;
}
$("addCardType").onchange=updateAddCardFields;
$("addCardButton").onclick=openAddCard;
$("customCardsButton").onclick=()=>{tab="custom";activeSet="Alle Sets";$("setSelect").value="Alle Sets";render();document.querySelectorAll(".tab").forEach(b=>b.classList.remove("active"))};
$("cancelAddCard").onclick=()=>{$("addCardModal").hidden=true};
$("addCardForm").onsubmit=async event=>{
 event.preventDefault();
 const custom=$("addCardType").value==="custom";
 const name=$("addCardName").value.trim();
 const setName=custom?"Customkarten":$("addCardSet").value.trim();
 const localId=custom?"":$("addCardNumber").value.trim();
 const price=Number($("addCardPrice").value.replace(",",".")),file=$("addCardImage").files?.[0];
 if(!name||!file||!Number.isFinite(price)||price<0||(!custom&&(!setName||!localId))){$("addCardStatus").textContent="Bitte alle erforderlichen Angaben ausfüllen und ein Bild auswählen.";return}
 const id="user:"+Date.now().toString(36)+":"+Math.random().toString(36).slice(2,7);
 try{
  $("addCardStatus").textContent="Karte wird gespeichert …";
  const blob=await compressPhoto(file);await saveCardPhoto(id,blob);
  const card={id,name,setName,localId,marketPrice:Math.round(price*100)/100,language:"CUSTOM",customType:custom?"custom":"regular",releaseDate:"9999-12-31"};
  saved.customCards??=[];saved.customCards.push(card);saved.owned??={};saved.owned[id]=true;persist();allCards.push(card);
  $("addCardModal").hidden=true;tab=custom?"custom":"binder";activeSet="Alle Sets";render();
 }catch(error){$("addCardStatus").textContent=error.message||"Karte konnte nicht gespeichert werden."}
};

if("serviceWorker"in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});
loadCatalog();

// Supabase trainer account: public browser key only; database access is protected by RLS.
const SUPABASE_URL="https://ufmrjsekymjsfwxattws.supabase.co";
const SUPABASE_PUBLISHABLE_KEY="sb_publishable_OnA5MsBc1oh-Gs6x63sKJg_q752hhzR";
let supabaseClient=null;
function authMessage(message){$("authStatus").textContent=message}
function trainerSlug(value){return String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,32)}
async function refreshTrainerAuth(){
 if(!supabaseClient)return;
 const {data:{session},error}=await supabaseClient.auth.getSession();
 if(error){authMessage("Anmeldestatus konnte nicht geladen werden: "+error.message);return}
 $("authSignedOut").hidden=!!session;$("authSignedIn").hidden=!session;
 if(!session){authMessage("Melde dich an oder erstelle deinen Traineraccount.");return}
 const user=session.user;
 let {data:profile,error:profileError}=await supabaseClient.from("profiles").select("trainer_name,public_slug").eq("id",user.id).maybeSingle();
 if(profileError){authMessage("Angemeldet, aber Profil konnte nicht geladen werden: "+profileError.message);return}
 if(!profile){
  const trainer=(user.user_metadata?.trainer_name||user.email?.split("@")[0]||"Trainer").trim();
  const slug=trainerSlug(trainer)+"-"+user.id.slice(0,6);
  const result=await supabaseClient.from("profiles").insert({id:user.id,trainer_name:trainer,public_slug:slug});
  if(result.error){authMessage("Account bestätigt! Profil konnte noch nicht angelegt werden: "+result.error.message);return}
  profile={trainer_name:trainer,public_slug:slug};
 }
 $("authTrainerLabel").textContent="Angemeldet als "+profile.trainer_name;
 authMessage("Willkommen zurück, "+profile.trainer_name+"!");
 await loadTrainerTools();showAppPage("home");
}
async function initTrainerAuth(){
 if(!window.supabase?.createClient){authMessage("Online-Anmeldung konnte nicht geladen werden. Bitte Internetverbindung prüfen.");return}
 supabaseClient=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
 $("authRegister").onclick=async()=>{
  const trainer=$("authTrainer").value.trim(),email=$("authEmail").value.trim(),password=$("authPassword").value;
  if(trainer.length<3){authMessage("Bitte gib einen Trainernamen mit mindestens 3 Zeichen ein.");return}
  if(!email||password.length<8){authMessage("Bitte gib eine gültige E-Mail und ein Passwort mit mindestens 8 Zeichen ein.");return}
  $("authRegister").disabled=true;authMessage("Account wird erstellt …");
  const {data,error}=await supabaseClient.auth.signUp({email,password,options:{emailRedirectTo:"https://kahni0815.github.io/ghost-binder/",data:{trainer_name:trainer}}});
  $("authRegister").disabled=false;
  if(error){authMessage("Registrierung fehlgeschlagen: "+error.message);return}
  if(data.session){await refreshTrainerAuth()}else{authMessage("Fast geschafft! Bitte bestätige deine E-Mail über den Link in deinem Postfach. Danach kannst du dich hier anmelden.")}
 };
 $("authLogin").onclick=async()=>{
  const email=$("authEmail").value.trim(),password=$("authPassword").value;
  if(!email||!password){authMessage("Bitte E-Mail und Passwort eingeben.");return}
  $("authLogin").disabled=true;authMessage("Anmeldung läuft …");
  const {error}=await supabaseClient.auth.signInWithPassword({email,password});
  $("authLogin").disabled=false;
  if(error){authMessage(error.message.includes("Email not confirmed")?"Bitte bestätige zuerst deine E-Mail-Adresse.": "Anmeldung fehlgeschlagen: "+error.message);return}
  await refreshTrainerAuth();
 };
 $("authLogout").onclick=async()=>{const {error}=await supabaseClient.auth.signOut();if(error){authMessage(error.message);return}await refreshTrainerAuth()};
 supabaseClient.auth.onAuthStateChange(()=>{refreshTrainerAuth().catch(console.error)});
 await refreshTrainerAuth();
}
initTrainerAuth();
loadPublicTrainer();


// Trainer profiles and friend connections
let currentTrainerProfile=null;
const publicProfileBox=$("publicTrainerProfile");
function trainerInitials(name){return String(name||"Trainer").trim().split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]||"").join("").toUpperCase()||"T"}
function updateOwnProfileSummary(){
 const name=currentTrainerProfile?.trainer_name||$("profileTrainerName")?.value||"Trainer";
 const owned=Object.values(saved.owned||{}).filter(Boolean).length;
 const wish=Object.values(saved.wish||{}).filter(Boolean).length;
 const cards=allCards.filter(card=>!!saved.owned?.[card.id]);
 const total=cards.reduce((sum,card)=>sum+(Number(card.marketPrice)||0),0);
 $("ownProfileAvatar").textContent=trainerInitials(name);
 $("ownProfileDisplayName").textContent=name;
 $("profileOwnedCount").textContent=owned;
 $("profileWishCount").textContent=wish;
 $("profileMarketValue").textContent=money(total);
}

function setTrainerAvatar(element,url,name){
 if(!element)return;
 element.textContent=url?"":trainerInitials(name);
 element.style.backgroundImage=url?'url("'+String(url).replace(/["\\\\]/g,"")+'")':"";
 element.classList.toggle("has-avatar-image",!!url);
}
async function loadTrainerAvatar(){
 if(!currentTrainerProfile)return;
 const {data,error}=await supabaseClient.from("profiles").select("avatar_url").eq("id",currentTrainerProfile.id).single();
 if(error){$("trainerAvatarStatus").textContent="Profilbild-Spalte fehlt noch in der Datenbank. Bitte einmal die Einrichtung abschließen.";return}
 currentTrainerProfile.avatar_url=data.avatar_url||null;
 setTrainerAvatar($("ownProfileAvatar"),currentTrainerProfile.avatar_url,currentTrainerProfile.trainer_name);
}
async function saveTrainerAvatar(){
 const file=$("trainerAvatarInput").files?.[0];
 if(!file){$("trainerAvatarStatus").textContent="Bitte zuerst ein Bild auswählen.";return}
 if(!file.type.startsWith("image/")){$("trainerAvatarStatus").textContent="Bitte eine Bilddatei auswählen.";return}
 const button=$("saveTrainerAvatar");button.disabled=true;$("trainerAvatarStatus").textContent="Profilbild wird gespeichert …";
 try{
  const blob=await compressPhoto(file);
  const path=currentTrainerProfile.id+"/trainer-avatar.jpg";
  const {error:uploadError}=await supabaseClient.storage.from("trainer-cards").upload(path,blob,{contentType:"image/jpeg",upsert:true});
  if(uploadError)throw uploadError;
  const url=supabaseClient.storage.from("trainer-cards").getPublicUrl(path).data.publicUrl+"?v="+Date.now();
  const {error:updateError}=await supabaseClient.from("profiles").update({avatar_url:url}).eq("id",currentTrainerProfile.id);
  if(updateError)throw updateError;
  currentTrainerProfile.avatar_url=url;setTrainerAvatar($("ownProfileAvatar"),url,currentTrainerProfile.trainer_name);
  $("trainerAvatarStatus").textContent="Profilbild gespeichert. Deine Freunde sehen es jetzt auch.";
 }catch(error){$("trainerAvatarStatus").textContent="Profilbild konnte nicht gespeichert werden: "+error.message}
 finally{button.disabled=false}
}
async function removeTrainerAvatar(){
 if(!currentTrainerProfile)return;
 const {error}=await supabaseClient.from("profiles").update({avatar_url:null}).eq("id",currentTrainerProfile.id);
 if(error){$("trainerAvatarStatus").textContent="Profilbild konnte nicht entfernt werden: "+error.message;return}
 currentTrainerProfile.avatar_url=null;setTrainerAvatar($("ownProfileAvatar"),null,currentTrainerProfile.trainer_name);
 $("trainerAvatarStatus").textContent="Profilbild entfernt.";
}
async function loadTrainerTools(){
 if(!supabaseClient)return;
 const {data:{session}}=await supabaseClient.auth.getSession();
 if(!session)return;
 const {data:profile,error}=await supabaseClient.from("profiles").select("id,trainer_name,public_slug,public_profile,avatar_url").eq("id",session.user.id).single();
 if(error){authMessage("Profil konnte nicht geladen werden: "+error.message);return}
 currentTrainerProfile=profile;
 $("profileTrainerName").value=profile.trainer_name||"";
 updateOwnProfileSummary();
 setTrainerAvatar($("ownProfileAvatar"),profile.avatar_url,profile.trainer_name);
 $("profilePublic").checked=profile.public_profile!==false;
 $("profileLink").textContent="Dein Profil-Link: "+location.origin+location.pathname+"?trainer="+encodeURIComponent(profile.public_slug);
 await loadFriendLists();
 await loadShowcaseSelections();
}
async function loadFriendLists(){
 const {data:{session}}=await supabaseClient.auth.getSession();if(!session)return;
 const uid=session.user.id;
 const {data:requests,error}=await supabaseClient.from("friend_requests").select("id,sender_id,receiver_id,status").or("sender_id.eq."+uid+",receiver_id.eq."+uid);
 if(error){$("friendRequests").textContent="Anfragen konnten nicht geladen werden.";return}
 const pending=(requests||[]).filter(r=>r.status==="pending");
 const incoming=pending.filter(r=>r.receiver_id===uid);
 const outgoing=pending.filter(r=>r.sender_id===uid);
 const otherIds=[...new Set([...incoming.map(r=>r.sender_id),...outgoing.map(r=>r.receiver_id)])];
 let names={};
 if(otherIds.length){const {data}=await supabaseClient.from("profiles").select("id,trainer_name").in("id",otherIds);(data||[]).forEach(p=>names[p.id]=p.trainer_name)}
 $("friendRequests").innerHTML=incoming.length?incoming.map(r=>'<div class="trainer-result"><span>'+escapeHtml(names[r.sender_id]||"Trainer")+'</span><button data-accept="'+r.id+'">Annehmen</button></div>').join(""): "<small>Keine offenen Anfragen.</small>";
 $("friendRequests").innerHTML+=outgoing.map(r=>'<div class="trainer-result"><span>Anfrage an '+escapeHtml(names[r.receiver_id]||"Trainer")+'</span><small>Ausstehend</small></div>').join("");
 $("friendRequests").querySelectorAll("[data-accept]").forEach(b=>b.onclick=async()=>{b.disabled=true;const {error}=await supabaseClient.rpc("respond_friend_request",{p_request_id:b.dataset.accept,p_accept:true});if(error){authMessage("Annahme fehlgeschlagen: "+error.message);b.disabled=false;return}await loadFriendLists()});
 const accepted=(requests||[]).filter(r=>r.status==="accepted");
 const friendIds=[...new Set(accepted.map(r=>r.sender_id===uid?r.receiver_id:r.sender_id))];
 if(friendIds.length){const {data:friends}=await supabaseClient.from("profiles").select("id,trainer_name,public_slug").in("id",friendIds);$("friendList").innerHTML=(friends||[]).map(f=>'<div class="trainer-result"><button type="button" data-open-trainer="'+escapeHtml(f.public_slug)+'">'+escapeHtml(f.trainer_name)+'</button></div>').join("")||"<small>Noch keine Freunde.</small>";$("friendList").querySelectorAll("[data-open-trainer]").forEach(b=>b.onclick=()=>openTrainerProfile(b.dataset.openTrainer))}else $("friendList").innerHTML="<small>Noch keine Freunde.</small>";
}
function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]))}
$("saveTrainerProfile").onclick=async()=>{
 if(!currentTrainerProfile)return;
 const trainer=$("profileTrainerName").value.trim();
 if(trainer.length<3){authMessage("Der Trainername muss mindestens 3 Zeichen haben.");return}
 const slug=trainerSlug(trainer)+"-"+currentTrainerProfile.id.slice(0,6);
 const {data,error}=await supabaseClient.from("profiles").update({trainer_name:trainer,public_slug:slug,public_profile:$("profilePublic").checked}).eq("id",currentTrainerProfile.id).select("id,trainer_name,public_slug,public_profile").single();
 if(error){authMessage("Profil konnte nicht gespeichert werden: "+error.message);return}
 currentTrainerProfile=data;updateOwnProfileSummary();$("profileLink").textContent="Dein Profil-Link: "+location.origin+location.pathname+"?trainer="+encodeURIComponent(data.public_slug);authMessage("Trainerprofil gespeichert.");
};
$("searchTrainers").onclick=async()=>{
 const term=$("friendSearch").value.trim();if(term.length<2){$("trainerSearchResults").textContent="Bitte mindestens zwei Zeichen eingeben.";return}
 const {data,error}=await supabaseClient.from("profiles").select("id,trainer_name").ilike("trainer_name","%"+term+"%").neq("id",currentTrainerProfile.id).limit(10);
 if(error){$("trainerSearchResults").textContent="Suche fehlgeschlagen: "+error.message;return}
 $("trainerSearchResults").innerHTML=(data||[]).length?(data||[]).map(p=>'<div class="trainer-result"><span>'+escapeHtml(p.trainer_name)+'</span><button data-send="'+p.id+'">Anfrage senden</button></div>').join(""):"Keine Trainer gefunden.";
 $("trainerSearchResults").querySelectorAll("[data-send]").forEach(b=>b.onclick=async()=>{b.disabled=true;const {error}=await supabaseClient.rpc("send_friend_request",{p_receiver_id:b.dataset.send});if(error){authMessage("Freundschaftsanfrage fehlgeschlagen: "+error.message);b.disabled=false;return}b.textContent="Gesendet";await loadFriendLists()});
};

async function uploadCardPhoto(cardId,userId){
 const blob=await getCardPhoto(cardId).catch(()=>null);
 if(!blob)return null;
 const path=userId+"/"+encodeURIComponent(cardId)+".jpg";
 const {error}=await supabaseClient.storage.from("trainer-cards").upload(path,blob,{contentType:"image/jpeg",upsert:true});
 if(error)throw error;
 return supabaseClient.storage.from("trainer-cards").getPublicUrl(path).data.publicUrl;
}
async function syncTrainerCollection(){
 const userId=currentTrainerProfile.id;
 const tracked=allCards.filter(card=>!!saved.owned?.[card.id]||!!saved.wish?.[card.id]);
 const entries=[];
 for(const card of tracked){
  let image_url=null;
  try{image_url=await uploadCardPhoto(card.id,userId)||imageUrl(card,"high")||null}catch(error){throw Error("Bild für "+card.name+" konnte nicht hochgeladen werden: "+error.message)}
  entries.push({user_id:userId,card_id:String(card.id),card_name:String(card.name||"Unbenannte Karte"),set_name:card.setName||null,card_number:card.localId||null,owned:!!saved.owned?.[card.id],wishlist:!!saved.wish?.[card.id],market_value:Number(card.marketPrice)||null,paid_price:Number(saved.paid?.[card.id])||null,image_url,is_custom:card.language==="CUSTOM"});
 }
 if(entries.length){const {error}=await supabaseClient.from("collection_entries").upsert(entries,{onConflict:"user_id,card_id"});if(error)throw error;}
 // Remove online cards that are no longer in either the owned list or wishlist.
 const {data:existing,error:readError}=await supabaseClient.from("collection_entries").select("card_id").eq("user_id",userId);
 if(readError)throw readError;
 const activeIds=new Set(entries.map(entry=>entry.card_id));
 const staleIds=(existing||[]).map(row=>row.card_id).filter(id=>!activeIds.has(id));
 if(staleIds.length){
  const {error}=await supabaseClient.from("collection_entries").delete().eq("user_id",userId).in("card_id",staleIds);
  if(error)throw error;
 }
 // Keep showcase selections only while those cards remain owned.
 const ownedIds=new Set(allCards.filter(card=>!!saved.owned?.[card.id]).map(card=>String(card.id)));
 const {data:showcaseRows,error:showcaseReadError}=await supabaseClient.from("profile_showcase").select("card_id").eq("user_id",userId);
 if(showcaseReadError)throw showcaseReadError;
 const staleShowcase=(showcaseRows||[]).map(row=>row.card_id).filter(id=>!ownedIds.has(id));
 if(staleShowcase.length){
  const {error}=await supabaseClient.from("profile_showcase").delete().eq("user_id",userId).in("card_id",staleShowcase);
  if(error)throw error;
 }
 return entries.length;
}

function ownedShowcaseCards(){return allCards.filter(card=>!!saved.owned?.[card.id]).sort((a,b)=>a.name.localeCompare(b.name,"de"))}
async function loadShowcaseSelections(){
 const box=$("showcaseSelectors");if(!box||!supabaseClient||!currentTrainerProfile)return;
 const {data,error}=await supabaseClient.from("profile_showcase").select("card_id").eq("user_id",currentTrainerProfile.id);
 if(error){$("showcaseStatus").textContent="Showcase konnte nicht geladen werden: "+error.message;return}
 const selectedIds=(data||[]).map(row=>row.card_id);
 const owned=ownedShowcaseCards();
 const options='<option value="">Keine Karte auswählen</option>'+owned.map(card=>'<option value="'+escapeHtml(card.id)+'">'+escapeHtml(card.name+' · '+card.setName+' · '+card.localId)+'</option>').join("");
 box.innerHTML=[0,1,2].map((n)=>'<label for="showcase'+n+'">Showcase-Karte '+(n+1)+'</label><select id="showcase'+n+'">'+options+'</select>').join("");
 selectedIds.slice(0,3).forEach((id,index)=>{const select=$("showcase"+index);if(select)select.value=id});
 if(!owned.length)$("showcaseStatus").textContent="Markiere zuerst Karten als IM BESITZ, um sie hier auswählen zu können.";
}
$("saveShowcase").onclick=async()=>{
 if(!currentTrainerProfile)return;
 const ids=[0,1,2].map(n=>$("showcase"+n)?.value||"").filter(Boolean);
 if(new Set(ids).size!==ids.length){$("showcaseStatus").textContent="Bitte wähle jede Karte nur einmal.";return}
 const owned=ownedShowcaseCards();
 const ownedIds=new Set(owned.map(card=>card.id));
 if(ids.some(id=>!ownedIds.has(id))){$("showcaseStatus").textContent="Du kannst nur Karten aus deinem Besitz auswählen.";return}
 $("saveShowcase").disabled=true;
 $("showcaseStatus").textContent="Synchronisiere deine Sammlung …";
 try{await syncTrainerCollection()}catch(syncError){$("showcaseStatus").textContent="Sammlung konnte nicht synchronisiert werden: "+syncError.message;$("saveShowcase").disabled=false;return}
 const {error:deleteError}=await supabaseClient.from("profile_showcase").delete().eq("user_id",currentTrainerProfile.id);
 if(deleteError){$("showcaseStatus").textContent="Showcase konnte nicht gespeichert werden: "+deleteError.message;$("saveShowcase").disabled=false;return}
 if(ids.length){
  const {error}=await supabaseClient.from("profile_showcase").insert(ids.map((card_id,position)=>({user_id:currentTrainerProfile.id,card_id,position:position+1})));
  if(error){$("showcaseStatus").textContent="Showcase konnte nicht gespeichert werden: "+error.message;$("saveShowcase").disabled=false;return}
 }
 const syncTime=new Date().toLocaleString("de-DE",{dateStyle:"short",timeStyle:"short"});$("showcaseStatus").textContent="Sammlung synchronisiert und Showcase online gespeichert. Zuletzt synchronisiert: "+syncTime+".";$("trainerSyncStatus").textContent="Letzte Synchronisierung: "+syncTime;"Letzte Synchronisierung: "+new Date().toLocaleString("de-DE",{dateStyle:"short",timeStyle:"short"});
 $("saveShowcase").disabled=false;
};
async function openTrainerProfile(slug){
 if(!supabaseClient||!slug)return;
 publicProfileBox.hidden=false;
 $("publicTrainerTitle").textContent="Trainerprofil wird geladen …";
 $("publicTrainerStatus").textContent="";
 $("publicTrainerShowcase").innerHTML="";
 $("publicTrainerCollection").innerHTML="";
 showAppPage("public");
 const {data:profile,error}=await supabaseClient.from("profiles").select("id,trainer_name,public_slug,public_profile,avatar_url").eq("public_slug",slug).maybeSingle();
 if(error||!profile){$("publicTrainerTitle").textContent="Profil nicht verfügbar";$("publicTrainerStatus").textContent="Trainerprofil konnte nicht gefunden werden.";return}
 if(!profile.public_profile && profile.id!==currentTrainerProfile?.id){$("publicTrainerTitle").textContent="Privates Trainerprofil";$("publicTrainerStatus").textContent="Dieses Profil ist nicht öffentlich sichtbar.";return}
 $("publicTrainerTitle").textContent=profile.trainer_name;
 setTrainerAvatar($("publicProfileAvatar"),profile.avatar_url,profile.trainer_name);
 $("publicTrainerStatus").textContent="Trainerprofil · Sammlung";
 const {data:showcase,error:showcaseError}=await supabaseClient.from("profile_showcase").select("card_id,position").eq("user_id",profile.id).order("position");
 if(showcaseError){$("publicTrainerShowcase").textContent="Showcase konnte nicht geladen werden.";return}
 const {data:entries,error:entriesError}=await supabaseClient.from("collection_entries").select("card_id,card_name,set_name,card_number,owned,wishlist,market_value,image_url,is_custom").eq("user_id",profile.id);
 if(entriesError){$("publicTrainerCollection").textContent="Sammlung konnte nicht geladen werden.";return}
 const cardsById=new Map((entries||[]).filter(c=>c.owned).map(c=>[c.card_id,c]));
 const show=(showcase||[]).map(s=>cardsById.get(s.card_id)).filter(Boolean);
 const cardHtml=c=>'<button type="button" class="public-card public-card-tile" data-public-card="'+escapeHtml(c.card_id)+'" data-public-name="'+escapeHtml(c.card_name)+'" data-public-set="'+escapeHtml(c.set_name||"")+'" data-public-number="'+escapeHtml(c.card_number||"")+'" data-public-image="'+escapeHtml(c.image_url||"")+'" data-public-value="'+escapeHtml(c.market_value??"")+'">'+(c.image_url?'<img src="'+escapeHtml(c.image_url)+'" alt="'+escapeHtml(c.card_name)+'" loading="lazy">':'<span class="public-no-image">Bild nicht verfügbar</span>')+'<span class="public-card-name">'+escapeHtml(c.card_name)+'</span></button>';
 $("publicTrainerShowcase").innerHTML=show.length?'<h3>Showcase</h3>'+show.map(cardHtml).join(""):"<div class='public-card'>Noch keine Showcase-Karten.</div>";
 const ownedEntries=(entries||[]).filter(c=>c.owned);
 const total=ownedEntries.reduce((sum,c)=>sum+(Number(c.market_value)||0),0);
 $("publicProfileMetrics").innerHTML="<div><strong>"+ownedEntries.length+"</strong><span>IM BESITZ</span></div><div><strong>"+(entries||[]).filter(c=>c.wishlist).length+"</strong><span>WUNSCHLISTE</span></div><div><strong>"+money(total)+"</strong><span>MARKTWERT</span></div>";
 $("publicTrainerCollection").innerHTML='<h3>Sammlung</h3><div class="public-card">'+ownedEntries.length+' Karten im Besitz · Marktwert '+money(total)+'</div>'+ownedEntries.map(cardHtml).join("");
 const {data:{session}}=await supabaseClient.auth.getSession();
 let isFriend=false;
 if(session&&session.user.id!==profile.id){
  const {data:friendship}=await supabaseClient.from("friend_requests").select("id").eq("status","accepted").or("and(sender_id.eq."+session.user.id+",receiver_id.eq."+profile.id+"),and(sender_id.eq."+profile.id+",receiver_id.eq."+session.user.id+")").limit(1);
  isFriend=!!friendship?.length;
 }
 if(isFriend){
  const wishes=(entries||[]).filter(c=>c.wishlist);
  $("publicTrainerCollection").innerHTML+='<h3>Wunschliste</h3>'+(wishes.length?wishes.map(cardHtml).join(""):'<div class="public-card">Aktuell keine Karten auf der Wunschliste.</div>');
 }
 history.pushState({trainer:slug},"","?trainer="+encodeURIComponent(slug));
}
async function loadPublicTrainer(){
 const slug=new URLSearchParams(location.search).get("trainer");if(!slug)return;
 await openTrainerProfile(slug);
}

// Simple mobile navigation for the trainer area.
function showAppPage(page){document.querySelectorAll("[data-app-page]").forEach(el=>el.hidden=el.dataset.appPage!==page);const home=$("homePage");if(home)home.hidden=page!=="home";const auth=$("trainerAuth");if(auth)auth.hidden=page==="home"&&!!currentTrainerProfile;const publicView=$("publicTrainerProfile");if(publicView)publicView.hidden=page!=="public";const menuToggle=$("menuToggle");if(menuToggle)menuToggle.hidden=false;const menu=$("appMenu");if(menu)menu.hidden=true;menuToggle?.setAttribute("aria-expanded","false");}

$("publicTrainerProfile").addEventListener("click",event=>{
 const button=event.target.closest("[data-public-card]");
 if(!button)return;
 $("publicDetailName").textContent=button.dataset.publicName||"Karte";
 $("publicDetailSet").textContent=[button.dataset.publicSet,button.dataset.publicNumber].filter(Boolean).join(" · ");
 $("publicDetailValue").textContent=button.dataset.publicValue!==""?"Marktwert: "+money(Number(button.dataset.publicValue)):"Kein Marktpreis hinterlegt";
 const img=$("publicDetailImage");
 img.src=button.dataset.publicImage||"";img.alt=button.dataset.publicName||"Karte";img.hidden=!button.dataset.publicImage;
 $("publicCardDetail").hidden=false;
});
function closePublicCardDetail(){$("publicCardDetail").hidden=true}
$("closePublicCardDetail").addEventListener("click",closePublicCardDetail);
$("publicCardDetail").addEventListener("click",event=>{if(event.target===$("publicCardDetail"))closePublicCardDetail()});
$("menuToggle")?.addEventListener("click",()=>{const menu=$("appMenu");menu.hidden=!menu.hidden;$("menuToggle").setAttribute("aria-expanded",String(!menu.hidden))});
document.querySelectorAll("#appMenu [data-page]").forEach(b=>b.addEventListener("click",()=>showAppPage(b.dataset.page)));
$("saveTrainerAvatar")?.addEventListener("click",saveTrainerAvatar);
$("removeTrainerAvatar")?.addEventListener("click",removeTrainerAvatar);
$("menuLogout")?.addEventListener("click",()=>$("authLogout")?.click());
