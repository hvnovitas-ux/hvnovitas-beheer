import { db, auth, app } from "./firebase.js";
import { ref, onValue, set } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-database.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import { getStorage, ref as storageRef, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-storage.js";

const PATH="evenementenbanner";
const IMAGE_API="https://api.github.com/repos/hvnovitas-ux/hvnovitas-home/contents/banners?ref=main";
const IMAGE_BASE="https://www.hvnovitas.nl/banners/";
const PERIODS=["period1","period2","period3","period4"];
const PERIOD_LABELS=["Periodebanner 1","Periodebanner 2","Periodebanner 3","Periodebanner 4"];
const DEFAULT_BASE={active:true,title:"HV Novitas",eyebrow:"HANDBALVERENIGING",location:"Hulst",imageUrl:IMAGE_BASE+"kom-handballen-bij-novitas.webp"};
const $=id=>document.getElementById(id);
let data={base:{...DEFAULT_BASE},periods:{},events:{}};
let selected={type:"base",id:"base"};
let ready=false;
let timer;

onAuthStateChanged(auth,user=>{if(!user){location.href="login.html";return;} listen();});
function listen(){onValue(ref(db,PATH),snap=>{data=normalize(snap.val());ready=true;renderSlots();loadForm();},err=>notify("Bannergegevens konden niet worden geladen: "+err.message,true));}
function normalize(raw){
 if(!raw)return {base:{...DEFAULT_BASE},periods:{},events:{}};
 // Older CMS structure: base/event1/event2. Preserve those event banners during migration.
 if(raw.periods||raw.events)return {base:Object.prototype.hasOwnProperty.call(raw,"base")?(raw.base?{...DEFAULT_BASE,...raw.base}:null):{...DEFAULT_BASE},periods:raw.periods||{},events:raw.events||{}};
 const events={};
 ["event1","event2"].forEach((k,i)=>{if(raw[k]&&Object.keys(raw[k]).length)events["legacy"+(i+1)]={...raw[k],name:raw[k].title||"Bestaand evenement"};});
 if(raw.title||raw.imageUrl)events.legacy1={...raw,name:raw.title||"Bestaand evenement"};
 return {base:Object.prototype.hasOwnProperty.call(raw,"base")?(raw.base?{...DEFAULT_BASE,...raw.base}:null):{...DEFAULT_BASE},periods:{},events};
}
function slotData(){if(selected.type==="base")return data.base||{};if(selected.type==="period")return data.periods[selected.id]||{};return data.events[selected.id]||{};}
function slotLabel(type,id){if(type==="base")return "Basisbanner";if(type==="period")return PERIOD_LABELS[PERIODS.indexOf(id)]||"Periodebanner";return data.events[id]?.name||data.events[id]?.title||"Nieuw evenement";}
function statusFor(item,type){
 if(!item||(!item.title&&!item.imageUrl))return "Nog niet ingevuld";
 if(!item.active)return "Uitgeschakeld";
 if(type==="base")return "Terugvalbanner";
 if(!item.start||!item.end)return "Planning ontbreekt";
 const now=Date.now(),a=new Date(item.start).getTime(),b=new Date(item.end).getTime();
 if(now<a)return "Ingepland";if(now<=b)return "Nu actief";return "Afgelopen";
}
function renderSlots(){
 const base=$("baseSlot");base.replaceChildren(makeSlot("base","base"));
 const periods=$("periodSlots");periods.replaceChildren(...PERIODS.map(id=>makeSlot("period",id)));
 const events=$("eventSlots");const ids=Object.keys(data.events);
 if(!ids.length){const p=document.createElement("p");p.className="small";p.textContent="Nog geen evenementen aangemaakt.";events.append(p);}
 else events.replaceChildren(...ids.map(id=>makeSlot("event",id)));
}
function makeSlot(type,id){
 const item=type==="base"?data.base:type==="period"?data.periods[id]:data.events[id];
 const b=document.createElement("button");b.type="button";b.className="slot"+(selected.type===type&&selected.id===id?" active":"");
 const strong=document.createElement("strong");strong.textContent=type==="base"?"Basisbanner":type==="period"?PERIOD_LABELS[PERIODS.indexOf(id)]:item?.name||item?.title||"Nieuw evenement";
 const span=document.createElement("span");span.textContent=statusFor(item,type);if(span.textContent==="Nu actief"||span.textContent==="Terugvalbanner")span.className="status";
 b.append(strong,span);b.addEventListener("click",()=>{selected={type,id};renderSlots();loadForm();});return b;
}
function loadForm(){
 const item=slotData();$("editorTitle").textContent=slotLabel(selected.type,selected.id);
 $("active").checked=item.active!==false;$("title").value=item.title||"";$("eyebrow").value=item.eyebrow||"";
 $("dateText").value=item.dateText||"";$("timeText").value=item.timeText||"";$("location").value=item.location||"";
 $("link").value=item.link||"";$("imageUrl").value=item.imageUrl||"";$("imageSelected").textContent=item.imageUrl||"Nog geen afbeelding geselecteerd.";
 $("start").value=toLocal(item.start);$("end").value=toLocal(item.end);$("status").textContent=statusFor(item,selected.type);
 $("start").closest(".field").classList.toggle("hidden",selected.type==="base");
 $("end").closest(".field").classList.toggle("hidden",selected.type==="base");
 $("imageFile").value="";$("existingImage").value="";
 $("deleteBanner").disabled=selected.type==="base"&&!Object.keys(data.base||{}).length;
}
function toLocal(v){if(!v)return "";const d=new Date(v);if(Number.isNaN(d.getTime()))return "";const p=n=>String(n).padStart(2,"0");return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+"T"+p(d.getHours())+":"+p(d.getMinutes());}
function readForm(){return {active:$("active").checked,title:$("title").value.trim(),eyebrow:$("eyebrow").value.trim(),dateText:$("dateText").value.trim(),timeText:$("timeText").value.trim(),location:$("location").value.trim(),link:$("link").value.trim(),imageUrl:$("imageUrl").value.trim(),start:selected.type==="base"?"":$("start").value,end:selected.type==="base"?"":$("end").value};}
$("bannerForm").addEventListener("submit",async e=>{
 e.preventDefault();const item=readForm();
 if(!item.title&&!item.imageUrl){notify("Vul een titel in of kies een bannerafbeelding.",true);return;}
 if(selected.type!=="base"){
  if(!item.start||!item.end){notify("Vul een begin- en einddatum in.",true);return;}
  if(new Date(item.end)<=new Date(item.start)){notify("De einddatum moet na de begindatum liggen.",true);return;}
 }
 if(item.link&&!/^https?:\/\//i.test(item.link)){notify("De doorkliklink moet met https:// beginnen.",true);return;}
 try{
  if(selected.type==="base")data.base={...item,updatedAt:Date.now()};
  else if(selected.type==="period")data.periods[selected.id]={...item,name:item.title,updatedAt:Date.now()};
  else data.events[selected.id]={...item,name:item.title,updatedAt:Date.now()};
  await set(ref(db,PATH),data);renderSlots();$("status").textContent=statusFor(item,selected.type);notify("Banner opgeslagen.",false);
  $("previewFrame").src="evenementenbanner-widget.html?v="+Date.now();
 }catch(err){console.error(err);notify("Opslaan mislukt: "+err.message,true);}
});
$("addEvent").addEventListener("click",()=>{
 const id="event_"+Date.now();data.events[id]={active:false,name:"Nieuw evenement",title:"",imageUrl:"",start:"",end:""};
 selected={type:"event",id};renderSlots();loadForm();$("title").focus();notify("Nieuw evenement aangemaakt. Vul de gegevens in en sla op.",false);
});
$("clearForm").addEventListener("click",()=>{
 ["title","eyebrow","dateText","timeText","location","link","imageUrl","start","end"].forEach(id=>$(id).value="");
 $("active").checked=false;$("imageSelected").textContent="Nog geen afbeelding geselecteerd.";
});
$("deleteBanner").addEventListener("click",async()=>{
 if(selected.type==="base"){if(!confirm("De basisbanner verwijderen? Als er geen geplande banner actief is, wordt er dan geen banner getoond."))return;data.base=null;}
 else if(!confirm("Deze banner definitief verwijderen?"))return;
 else if(selected.type==="period")delete data.periods[selected.id];else delete data.events[selected.id];
 try{await set(ref(db,PATH),data);if(selected.type==="base")selected={type:"base",id:"base"};else selected={type:"base",id:"base"};renderSlots();loadForm();$("previewFrame").src="evenementenbanner-widget.html?v="+Date.now();notify("Banner verwijderd.",false);}
 catch(err){notify("Verwijderen mislukt: "+err.message,true);}
});
async function loadExistingImages(){
 const select=$("existingImage");
 try{
  const response=await fetch(IMAGE_API,{headers:{Accept:"application/vnd.github+json"}});
  if(!response.ok)throw new Error("GitHub status "+response.status);
  const files=await response.json();
  select.replaceChildren(new Option("Kies een bestaande afbeelding…",""));
  files.filter(f=>f.type==="file"&&/\.(png|jpe?g|webp|gif|avif)$/i.test(f.name)).sort((a,b)=>a.name.localeCompare(b.name,"nl")).forEach(f=>{
   const option=new Option(f.name,IMAGE_BASE+encodeURIComponent(f.name)+"?v="+(f.sha||"").slice(0,8));select.add(option);
  });
 }catch(error){console.error(error);select.replaceChildren(new Option("Bestaande afbeeldingen niet beschikbaar",""));}
}
$("existingImage").addEventListener("change",()=>{
 const url=$("existingImage").value;if(!url)return;
 $("imageUrl").value=url;$("imageSelected").textContent="Gekozen: "+$("existingImage").selectedOptions[0].textContent;
});
loadExistingImages();
$("imageFile").addEventListener("change",async()=>{
 const file=$("imageFile").files?.[0];if(!file)return;
 if(file.size>8*1024*1024){notify("Deze afbeelding is groter dan 8 MB.",true);$("imageFile").value="";return;}
 const allowed=["image/png","image/jpeg","image/webp","image/gif","image/avif"];if(!allowed.includes(file.type)){notify("Gebruik een PNG-, JPG-, WebP-, GIF- of AVIF-afbeelding.",true);return;}
 try{const previewUrl=URL.createObjectURL(file);const dimensions=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve({width:img.naturalWidth,height:img.naturalHeight});img.onerror=reject;img.src=previewUrl;});URL.revokeObjectURL(previewUrl);const ratio=dimensions.width/dimensions.height;const target=1600/450;if(dimensions.width<1200||Math.abs(ratio-target)>0.35){notify("Let op: deze afbeelding is "+dimensions.width+" × "+dimensions.height+" px. Voor de homepage adviseren we 1600 × 450 px (verhouding 3,56:1). Je kunt toch doorgaan met uploaden.",false);}else{notify("Afbeelding "+dimensions.width+" × "+dimensions.height+" px. Dit formaat is geschikt. Upload gestart…",false);}const storage=getStorage(app);const safe=file.name.toLowerCase().replace(/[^a-z0-9._-]+/g,"-");const path="banners/"+Date.now()+"-"+safe;const uploaded=await uploadBytes(storageRef(storage,path),file,{contentType:file.type});const url=await getDownloadURL(uploaded.ref);$("imageUrl").value=url;$("imageSelected").textContent="Geüpload: "+file.name;notify("Afbeelding geüpload en geselecteerd. Sla de banner nog op.",false);}
 catch(err){console.error(err);notify("Upload mislukt. Controleer of Firebase Storage is ingeschakeld en of de opslagregels upload toestaan. "+err.message,true);}
});
$("refreshPreview").addEventListener("click",()=>$("previewFrame").src="evenementenbanner-widget.html?v="+Date.now());
function notify(text,error){const el=$("message");el.textContent=text;el.className="message show"+(error?" error":" success");clearTimeout(timer);timer=setTimeout(()=>el.className="message",5000);}
