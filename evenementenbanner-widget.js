import { db } from "./firebase.js";
import { ref, onValue } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-database.js";
const root=document.getElementById("eventRoot");
const DEFAULT_BASE={active:true,title:"HV Novitas",eyebrow:"HANDBALVERENIGING",location:"Hulst",imageUrl:"https://www.hvnovitas.nl/banners/kom-handballen-bij-novitas.webp"};
onValue(ref(db,"evenementenbanner"),snap=>render(snap.val()||{}),err=>{console.error("Banner laden mislukt",err);root.hidden=true;});
function active(item){if(!item||item.active===false||(!item.title&&!item.imageUrl))return false;const a=item.start?new Date(item.start).getTime():NaN,b=item.end?new Date(item.end).getTime():NaN;return Number.isFinite(a)&&Number.isFinite(b)&&Date.now()>=a&&Date.now()<=b;}
function render(raw){
 let base=Object.prototype.hasOwnProperty.call(raw,"base")?(raw.base?{...DEFAULT_BASE,...raw.base}:null):{...DEFAULT_BASE};
 let periods=raw.periods||{},events=raw.events||{};
 // Legacy data remains readable until it is next saved from the redesigned CMS.
 if(!raw.periods&&!raw.events){events={};["event1","event2"].forEach((k,i)=>{if(active(raw[k]))events["legacy"+i]=raw[k];});if(!raw.base&&(raw.title||raw.imageUrl)&&active(raw))events.legacy0=raw;}
 const event=Object.values(events).find(active);
 const period=Object.values(periods).find(active);
 const chosen=event||period||base;
 if(!chosen||chosen.active===false||(!chosen.title&&!chosen.imageUrl)){root.hidden=true;root.replaceChildren();return;}
 root.replaceChildren();const section=document.createElement("section");section.className="event-banner";
 if(chosen.imageUrl&&/^https?:\/\//i.test(chosen.imageUrl)){
  section.classList.add("event-banner--image");const img=document.createElement("img");img.className="event-banner-image";img.src=chosen.imageUrl;img.alt=chosen.title||"HV Novitas";img.draggable=false;section.append(img);
 }else{
  section.classList.add("event-banner--text");const eyebrow=document.createElement("div");eyebrow.className="eyebrow";eyebrow.textContent=chosen.eyebrow||"HV NOVITAS";
  const title=document.createElement("h2");title.className="title";title.textContent=chosen.title||"HV NOVITAS";
  const details=document.createElement("div");details.className="details";details.textContent=[chosen.dateText,chosen.timeText,chosen.location].filter(Boolean).join("  •  ");section.append(eyebrow,title,details);
 }
 if(chosen.link&&/^https?:\/\//i.test(chosen.link)){const a=document.createElement("a");a.className="event-link";a.href=chosen.link;a.setAttribute("aria-label",chosen.title||"HV Novitas");a.append(section);root.append(a);}else root.append(section);
 root.hidden=false;
}
