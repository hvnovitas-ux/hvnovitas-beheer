import { db } from "./firebase.js";
import { ref, get } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-database.js";

const content=document.getElementById("videoWeekContent");
async function loadVideoOfTheWeek(){
  if(!content)return;
  try{
    const legacySnap=await get(ref(db,"videoWeek"));
    const legacy=legacySnap.val()||{};
    let plans={};
    try{
      const plansSnap=await get(ref(db,"videoWeekPlans"));
      plans=plansSnap.val()||{};
    }catch(planError){
      // Keep the existing video visible if Firebase rules for the new planning node
      // have not yet been published.
      console.warn("Video planning is nog niet leesbaar; huidige video wordt getoond.",planError);
    }
    const info=getIsoWeekInfo();
    const planned=plans[String(info.week)];
    const usePlan=planned&&(planned.repeatAnnual===true||Number(planned.year)===info.year);
    const data=usePlan?planned:legacy;
    const youtubeUrl=data.youtubeUrl||data.url||"",title=data.title||"Video van de Week";
    const description=data.description||"",buttonText=data.buttonText||"BEKIJK OP YOUTUBE";
    if(data.active===false||!youtubeUrl){content.innerHTML='<div class="video-week-empty">Er is momenteel geen video van de week ingesteld.</div>';return;}
    const videoId=extractYouTubeId(youtubeUrl);
    if(!videoId){content.innerHTML='<div class="error">De ingestelde YouTube-link is niet geldig.</div>';return;}
    renderVideo({videoId,title,description,buttonText,youtubeUrl});
  }catch(error){console.error("Fout bij Video van de Week:",error);content.innerHTML='<div class="error">Video van de Week kon niet worden geladen.</div>';}
}
function getIsoWeekInfo(){
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Amsterdam",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const v=Object.fromEntries(parts.map(p=>[p.type,p.value]));const d=new Date(Date.UTC(Number(v.year),Number(v.month)-1,Number(v.day)));
  const day=d.getUTCDay()||7;d.setUTCDate(d.getUTCDate()+4-day);
  const year=d.getUTCFullYear(),start=new Date(Date.UTC(year,0,1));
  return {year,week:Math.ceil((((d-start)/86400000)+1)/7)};
}
function extractYouTubeId(value){
  const input=String(value||"").trim();if(!input)return "";
  try{
    const url=new URL(input),host=url.hostname.toLowerCase().replace(/^www\./,"");
    if(host==="youtu.be"){const id=url.pathname.replace(/^\//,"").trim();return isValidVideoId(id)?id:"";}
    if(host==="youtube.com"||host==="m.youtube.com"){
      const watch=url.searchParams.get("v");if(watch&&isValidVideoId(watch))return watch;
      const parts=url.pathname.split("/").filter(Boolean);
      for(const kind of ["shorts","embed"]){const i=parts.indexOf(kind);if(i>=0&&parts[i+1])return isValidVideoId(parts[i+1])?parts[i+1]:"";}
    }
  }catch(e){}
  return isValidVideoId(input)?input:"";
}
function isValidVideoId(value){return !!value&&value.length===11&&/^[A-Za-z0-9_-]+$/.test(value);}
function renderVideo({videoId,title,description,buttonText,youtubeUrl}){
  content.innerHTML=`<div class="video-week-player"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?rel=0" title="${escapeHtml(title)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div><a class="video-week-button" href="${escapeAttribute(youtubeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(buttonText)}</a><div class="video-week-meta"><div class="video-week-name">${escapeHtml(title)}</div>${description?`<div class="video-week-description">${escapeHtml(description)}</div>`:""}</div>`;
}
function escapeHtml(v=""){return String(v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#039;");}
function escapeAttribute(v=""){return escapeHtml(v);}
window.addEventListener("DOMContentLoaded",loadVideoOfTheWeek);