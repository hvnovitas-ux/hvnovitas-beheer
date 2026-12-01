import {db} from "./firebase.js";
import {ref,onValue} from "https://www.gstatic.com/firebasejs/12.1.0/firebase-database.js";

const root=document.getElementById("eventRoot");
const DEFAULT_IMAGE="https://www.hvnovitas.nl/banners/kom-handballen-bij-novitas.webp";

onValue(ref(db,"evenementenbanner"),snap=>{
  render(snap.val()||{});
},err=>{
  console.error("Banner laden mislukt",err);
  root.replaceChildren();
});

function render(raw){
  const base=raw.base===null
    ? null
    : (raw.base?.imageUrl&&!/mooie-feestdagen/i.test(raw.base.imageUrl)
      ? raw.base
      : {imageUrl:DEFAULT_IMAGE});

  let scheduled=raw.scheduled||{};
  if(!raw.scheduled){
    scheduled={...(raw.periods||{}),...(raw.events||{})};
    if(!raw.periods&&!raw.events){
      ["event1","event2"].forEach((key,index)=>{
        if(raw[key]?.imageUrl) scheduled["legacy"+index]=raw[key];
      });
      if(raw.imageUrl&&raw.start&&raw.end) scheduled.legacyBase=raw;
    }
  }

  const active=Object.values(scheduled)
    .filter(x=>x&&x.active!==false&&x.imageUrl&&x.start&&x.end
      &&Date.now()>=new Date(x.start).getTime()
      &&Date.now()<=new Date(x.end).getTime())
    .sort((a,b)=>new Date(a.start)-new Date(b.start))[0];

  const chosen=active||base;
  if(!chosen?.imageUrl||!/^https?:\/\//i.test(chosen.imageUrl)){
    root.replaceChildren();
    return;
  }

  const section=document.createElement("section");
  section.className="event-banner";
  const img=document.createElement("img");
  img.className="event-banner-image";
  img.src=chosen.imageUrl;
  img.alt="HV Novitas – kom ook handballen";
  img.draggable=false;
  section.append(img);
  root.replaceChildren(section);
  root.hidden=false;
}
