import {db,auth} from "./firebase.js";
import {ref,onValue,set} from "https://www.gstatic.com/firebasejs/12.1.0/firebase-database.js";
import {onAuthStateChanged} from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";

const PATH="evenementenbanner";
const IMAGE_API="https://api.github.com/repos/hvnovitas-ux/hvnovitas-home/contents/banners?ref=main";
const IMAGE_BASE="https://www.hvnovitas.nl/banners/";
const CLOUDINARY_UPLOAD_URL="https://api.cloudinary.com/v1_1/hwxe3jzg/image/upload";
const CLOUDINARY_UPLOAD_PRESET="hvnovitas_upload";
const ids=["slot1","slot2","slot3","slot4"];
const $=id=>document.getElementById(id);
let data={base:{imageUrl:IMAGE_BASE+"kom-handballen-bij-novitas.webp"},scheduled:{}};
let images=[];
let timer;

onAuthStateChanged(auth,user=>{
  if(!user){location.href="login.html";return;}
  loadData();
  loadImages();
});

function normalize(raw){
  if(!raw)return data;
  const base=raw.base===null?{}:(raw.base?.imageUrl&&!/mooie-feestdagen/i.test(raw.base.imageUrl)?raw.base:{imageUrl:IMAGE_BASE+"kom-handballen-bij-novitas.webp"});
  const scheduled={...(raw.scheduled||{})};
  if(!raw.scheduled){
    const old=[...Object.values(raw.events||{}),...Object.values(raw.periods||{})];
    old.filter(x=>x&&x.imageUrl&&x.start&&x.end).slice(0,4).forEach((x,i)=>scheduled[ids[i]]={imageUrl:x.imageUrl,start:x.start,end:x.end,active:x.active!==false});
    if(!raw.events&&!raw.periods){
      ["event1","event2"].forEach((k,i)=>{const x=raw[k];if(x?.imageUrl&&x.start&&x.end)scheduled[ids[i]]={imageUrl:x.imageUrl,start:x.start,end:x.end,active:x.active!==false};});
    }
  }
  return {base,scheduled};
}

function rememberCurrentImages(){
  const current=[data.base?.imageUrl,...ids.map(id=>data.scheduled[id]?.imageUrl)].filter(Boolean);
  current.forEach(url=>{
    if(!images.some(item=>item.url===url)){
      const filename=decodeURIComponent((url.split("/").pop()||"Banner").split("?")[0]);
      images.push({name:filename,url});
    }
  });
  sortImages();
}

function loadData(){
  onValue(ref(db,PATH),snap=>{
    data=normalize(snap.val());
    rememberCurrentImages();
    render();
  },e=>notify("Bannerinstellingen laden mislukt: "+e.message,true));
}

async function loadImages(){
  try{
    const response=await fetch(IMAGE_API,{headers:{Accept:"application/vnd.github+json"}});
    if(!response.ok)throw new Error("Website-afbeeldingen konden niet worden opgehaald.");
    const files=await response.json();
    files.filter(f=>f.type==="file"&&/\.(png|jpe?g|webp|gif|avif)$/i.test(f.name))
      .forEach(f=>images.push({name:f.name,url:IMAGE_BASE+encodeURIComponent(f.name)+"?v="+(f.sha||"").slice(0,8)}));
  }catch(e){console.warn("Bestaande websitebanners niet geladen:",e);}
  sortImages();
  rememberCurrentImages();
  render();
}

function sortImages(){
  images=[...new Map(images.map(x=>[x.url,x])).values()].sort((a,b)=>a.name.localeCompare(b.name,"nl"));
}

function options(selected){
  return '<option value="">— Selecteer een banner —</option>'+images.map(x=>'<option value="'+escapeAttr(x.url)+'" '+(x.url===selected?'selected':'')+'>'+escapeHtml(x.name)+'</option>').join("");
}

function escapeHtml(s){
  return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function escapeAttr(s){return escapeHtml(s);}

function render(){
  const base=data.base?.imageUrl||"";
  $("baseImage").innerHTML=options(base);
  preview("basePreview",base);
  $("slots").innerHTML=ids.map((id,i)=>{
    const x=data.scheduled[id]||{};
    return '<article class="slot"><div class="slothead"><strong>Planning '+(i+1)+'</strong><label class="check"><input type="checkbox" id="'+id+'_active" '+(x.active!==false&&x.imageUrl?'checked':'')+'> Ingeschakeld</label></div><div class="thumb" id="'+id+'_preview">Banner niet geselecteerd</div><div class="field"><label for="'+id+'_image">Bannerafbeelding</label><select id="'+id+'_image">'+options(x.imageUrl||"")+'</select></div><div class="slotgrid"><div class="field"><label for="'+id+'_start">Zichtbaar vanaf</label><input id="'+id+'_start" type="datetime-local" value="'+toLocal(x.start)+'"></div><div class="field"><label for="'+id+'_end">Zichtbaar tot</label><input id="'+id+'_end" type="datetime-local" value="'+toLocal(x.end)+'"></div></div></article>';
  }).join("");
  ids.forEach(id=>{
    preview(id+"_preview",data.scheduled[id]?.imageUrl||"");
    $(id+"_image").addEventListener("change",e=>preview(id+"_preview",e.target.value));
  });
  $("baseImage").addEventListener("change",e=>preview("basePreview",e.target.value));
}

function preview(id,url){
  const el=$(id);el.replaceChildren();
  if(url){const img=document.createElement("img");img.src=url;img.alt="Geselecteerde banner";el.append(img);}
  else el.textContent="Geen afbeelding geselecteerd";
}

function toLocal(value){
  if(!value)return "";
  const d=new Date(value);if(isNaN(d))return "";
  const p=n=>String(n).padStart(2,"0");
  return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+"T"+p(d.getHours())+":"+p(d.getMinutes());
}

function readDimensions(file){
  return new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(file);
    const img=new Image();
    img.onload=()=>{URL.revokeObjectURL(url);resolve({w:img.naturalWidth,h:img.naturalHeight});};
    img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("Afbeelding kan niet worden gelezen."));};
    img.src=url;
  });
}

async function uploadToCloudinary(file){
  const form=new FormData();
  form.append("file",file);
  form.append("upload_preset",CLOUDINARY_UPLOAD_PRESET);
  const response=await fetch(CLOUDINARY_UPLOAD_URL,{method:"POST",body:form});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(result?.error?.message||"Cloudinary upload mislukt ("+response.status+").");
  if(!result.secure_url)throw new Error("Cloudinary gaf geen afbeeldingsadres terug.");
  return result;
}

$("uploadBtn").addEventListener("click",async()=>{
  const files=[...($("uploadFiles").files||[])];
  if(!files.length){notify("Selecteer eerst een of meer afbeeldingen.",true);return;}
  const allowed=["image/png","image/jpeg","image/webp","image/gif","image/avif"];
  for(const file of files){
    if(!allowed.includes(file.type)||file.size>8*1024*1024){
      notify(file.name+" is geen ondersteund afbeeldingsbestand of groter dan 8 MB.",true);
      return;
    }
  }
  $("uploadBtn").disabled=true;
  $("uploadStatus").textContent="Upload wordt gestart via Cloudinary…";
  let uploadedCount=0;
  try{
    for(let i=0;i<files.length;i++){
      const file=files[i];
      $("uploadStatus").textContent="Bezig met uploaden ("+(i+1)+" van "+files.length+"): "+file.name;
      const dims=await readDimensions(file);
      if(dims.w<1200||Math.abs(dims.w/dims.h-1600/450)>.35){
        notify("Let op: "+file.name+" is "+dims.w+" × "+dims.h+" px. Aanbevolen is 1600 × 450 px.",false);
      }
      const result=await uploadToCloudinary(file);
      images.push({name:file.name,url:result.secure_url});
      uploadedCount++;
    }
    sortImages();
    render();
    $("uploadFiles").value="";
    $("uploadStatus").textContent=uploadedCount+" afbeelding(en) succesvol geüpload naar Cloudinary. Je kunt ze nu selecteren.";
    notify("Upload afgerond. Selecteer de afbeeldingen en sla je instellingen op.",false);
  }catch(e){
    console.error("Banner upload mislukt:",e);
    const message="Uploaden mislukt: "+(e.message||"onbekende fout");
    $("uploadStatus").textContent=message;
    notify(message,true);
  }finally{
    $("uploadBtn").disabled=false;
  }
});

$("saveBase").addEventListener("click",async()=>{
  data.base={imageUrl:$("baseImage").value};
  await save("Basisbanner opgeslagen.");
});

$("saveSchedule").addEventListener("click",async()=>{
  const scheduled={};
  for(const id of ids){
    const imageUrl=$(id+"_image").value;
    const start=$(id+"_start").value;
    const end=$(id+"_end").value;
    const active=$(id+"_active").checked;
    if(imageUrl&&active){
      if(!start||!end){notify("Vul bij iedere ingeschakelde banner een begin- en einddatum in.",true);return;}
      if(new Date(end)<=new Date(start)){notify("Een einddatum moet na de begindatum liggen.",true);return;}
    }
    scheduled[id]={imageUrl,start,end,active};
  }
  data.scheduled=scheduled;
  await save("Alle vier planningen opgeslagen.");
});

async function save(message){
  try{
    await set(ref(db,PATH),data);
    notify(message,false);
    $("previewFrame").src="evenementenbanner-widget.html?v="+Date.now();
  }catch(e){notify("Opslaan mislukt: "+e.message,true);}
}

$("refreshPreview").addEventListener("click",()=>$("previewFrame").src="evenementenbanner-widget.html?v="+Date.now());

function notify(message,error){
  const el=$("message");
  el.textContent=message;
  el.className="message show"+(error?" error":"");
  clearTimeout(timer);
  timer=setTimeout(()=>el.className="message",6000);
}
