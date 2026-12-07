import { db, auth } from "./firebase.js";
import {
  ref,
  onValue,
  push,
  update,
  remove
} from "https://www.gstatic.com/firebasejs/12.1.0/firebase-database.js";
import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";

const $ = id => document.getElementById(id);
const ROOT = "recreantenPagina";
const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#039;" }[ch]));
let cache = { experts: {}, stories: {}, media: {} };

onAuthStateChanged(auth, user => {
  if (!user) {
    window.location.href = "login.html";
    return;
  }
  $("userInfo").textContent = user.displayName || user.email || "Beheerder";
});

$("logoutButton").addEventListener("click", async () => {
  try {
    await signOut(auth);
    window.location.href = "login.html";
  } catch (error) {
    console.error("Uitloggen mislukt:", error);
    alert("Uitloggen is niet gelukt.");
  }
});

function status(id, message, isError = false) {
  const el = $(id);
  if (!el) return;
  el.textContent = message;
  el.className = "rec-admin-status show" + (isError ? " error" : "");
}

function clearStatus(id) {
  const el = $(id);
  if (el) {
    el.textContent = "";
    el.className = "rec-admin-status";
  }
}

function sortedItems(obj) {
  return Object.entries(obj || {})
    .map(([id, item]) => ({ id, ...item }))
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0) || Number(a.created || 0) - Number(b.created || 0));
}

async function uploadImage(file) {
  if (!file) return "";
  if (!file.type.startsWith("image/")) throw new Error("Kies een afbeeldingsbestand.");
  if (file.size > 10 * 1024 * 1024) throw new Error("De afbeelding is groter dan 10 MB.");
  const form = new FormData();
  form.append("file", file);
  form.append("upload_preset", "hvnovitas_upload");
  const response = await fetch("https://api.cloudinary.com/v1_1/hwxe3jzg/image/upload", {
    method: "POST",
    body: form
  });
  if (!response.ok) throw new Error("De foto kon niet worden geüpload.");
  const result = await response.json();
  if (!result.secure_url) throw new Error("De upload gaf geen afbeeldingslink terug.");
  return result.secure_url;
}

const DEFAULT_SETTINGS = {
  heroKicker: "RECREATIEF HANDBAL BIJ HV NOVITAS",
  heroTitle: "WAAROM STOPPEN MET WAT JE HET LIEFSTE DOET?",
  heroLead: "Gewoon lekker bewegen, samen lachen en met een bal in je handen staan. Of je nu vroeger hebt gehandbald of het juist wilt proberen: je bent welkom.",
  heroNoteTitle: "Geen wedstrijd? Geen probleem!",
  heroNoteText: "Wel lekker gooien, vangen, bewegen en samen plezier maken. Iedereen doet mee op zijn of haar eigen niveau.",
  introKicker: "GEWOON LEKKER HANDBALLEN",
  introTitle: "Samen sporten, samen plezier",
  introText: "Geen competitie en geen prestatiedruk. Wel een bal, leuke oefeningen, samen spelen en vooral veel plezier. Of je nu opnieuw begint of handbal voor het eerst ontdekt: je hoort erbij.",
  reason1Title: "Lekker in beweging",
  reason1Text: "We doen oefeningen met de bal, werken aan techniek en zijn lekker actief bezig.",
  reason2Title: "Samen is leuker",
  reason2Text: "Je leert elkaar kennen, moedigt elkaar aan en lacht samen om een mooie actie of een misser.",
  reason3Title: "Iedereen kan meedoen",
  reason3Text: "Beginner of oud-handballer: je doet mee op je eigen niveau. Wedstrijden zijn niet nodig.",
  healthKicker: "LEKKER BEZIG, GOED BEZIG",
  healthTitle: "Samen sporten doet je goed",
  healthIntro: "We merken het zelf tijdens de training: bewegen is leuker samen. En ook landelijk onderzoek laat zien wat samen sporten kan opleveren.",
  healthBody: "Uit landelijk onderzoek onder 492 deelnemers aan verschillende sport- en beweeggroepen blijkt dat samen sporten meer oplevert dan alleen bewegen. Deelnemers noemen vooral nieuwe contacten, meer plezier in bewegen, een betere conditie en het gevoel erbij te horen.\n\nDat is ook wat we bij HV Novitas belangrijk vinden: lekker handballen, bewegen en samen plezier maken. Beginners en oud-handballers doen mee op hun eigen niveau. Geen competitie of prestatiedruk, maar leuke oefeningen, samen spelen en vooral veel lol.",
  impactContactsValue: "94%",
  impactContactsLabel: "doet nieuwe sociale contacten op",
  impactPleasureValue: "85%",
  impactPleasureLabel: "heeft meer plezier in bewegen",
  impactFitnessValue: "84%",
  impactFitnessLabel: "ervaart een verbeterde conditie",
  impactBelongingValue: "69%",
  impactBelongingLabel: "heeft meer het gevoel erbij te horen",
  healthSourceNote: "De cijfers komen uit landelijk onderzoek onder 492 deelnemers aan verschillende sport- en beweeggroepen. Het gaat om hun eigen ervaringen, niet om een meting bij HV Novitas.",
  teamKicker: "ZO GAAT HET BIJ ONS",
  teamTitle: "Wat doen we tijdens de training?",
  teamIntro: "Geen training is precies hetzelfde. We oefenen, proberen uit en spelen samen. En ondertussen hebben we vooral veel plezier.",
  teamBody: "We doen allerlei oefeningen met de bal: passen en vangen, voetenwerk, schieten op doel en kleine spelvormen. Soms gaat het meteen goed, soms moet je even oefenen. Dat hoort erbij!\n\nJe hoeft niets perfect te kunnen. We helpen elkaar, lachen samen en doen mee op ons eigen niveau. Het gaat niet om winnen of de beste zijn, maar om lekker handballen en plezier maken.",
  mediaKicker: "KIJK MAAR MEE",
  mediaTitle: "Zo ziet recreatief handbal eruit",
  mediaIntro: "Een paar beelden zeggen meer dan duizend woorden. Dit is recreatief handbal bij HV Novitas!",
  storiesKicker: "ZIJ DOEN AL MEE",
  storiesTitle: "Waarom zij graag komen handballen",
  storiesIntro: "Beginners en oud-handballers vertellen wat ze leuk vinden aan ons recreantenteam. Hun verhalen lees je hier.",
  ctaTitle: "Kom het gewoon eens proberen!",
  ctaText: "Nieuwsgierig geworden? Kom vrijblijvend een keer meedoen en ontdek zelf hoe leuk recreatief handbal kan zijn.",
  ctaLinkText: "Doe een proeftraining mee",
  ctaLink: "https://www.hvnovitas.nl/proeftrainingen.html",
};

onValue(ref(db, ROOT + "/settings"), snapshot => {
  const settings = snapshot.val() || {};

  // Vervang uitsluitend de oude, ongewijzigde standaardteksten door de nieuwe inhoud.
  // Eigen teksten die in het CMS zijn aangepast, blijven behouden.
  const legacyDefaults = {
  "heroLead": "Je hoeft niet meer in competitie te spelen om te blijven handballen. Blijf bewegen, ontmoet anderen en houd plezier in de sport.",
  "heroNoteTitle": "Handbal blijft leuk!",
  "heroNoteText": "Bij HV Novitas kun je ook zonder wedstrijddruk blijven trainen. Oud-handballers en beginners zijn welkom.",
  "introKicker": "MEER DAN WEDSTRIJDEN",
  "introTitle": "Blijf bewegen met de sport die je graag doet",
  "introText": "Handbal hoeft niet te eindigen bij je laatste competitiewedstrijd. Recreatief handbal biedt ruimte om op een ontspannen manier actief te blijven, samen te sporten en plezier te hebben.",
  "reason1Title": "Blijf in beweging",
  "reason1Text": "Handbal brengt je in beweging en daagt je uit om actief bezig te blijven.",
  "reason2Title": "Blijf mensen ontmoeten",
  "reason2Text": "Samen sporten betekent samen lachen, contact houden en ergens bij horen.",
  "reason3Title": "Blijf handballen",
  "reason3Text": "Geen competitieverplichting, maar wel de bal, het samenspel en het plezier.",
  "healthKicker": "GEZOND BEWEGEN",
  "healthTitle": "Waarom samen blijven sporten belangrijk is",
  "healthIntro": "Sporten is meer dan bewegen alleen. Het kan ook zorgen voor plezier, sociale contacten en het gevoel ergens bij te horen.",
  "healthBody": "Sporten in een groep doet meer dan je conditie aanspreken. Het biedt structuur, plezier en contact met anderen. Deelnemers geven aan dat ze door samen sporten nieuwe mensen ontmoeten en zich meer verbonden voelen.\n\nOok bij HV Novitas geloven we dat handbal niet hoeft te stoppen zodra competitie niet meer past. In ons recreantenteam draait het om samen bewegen, plezier maken en contact houden. Je doet mee op je eigen niveau, zonder wedstrijddruk.",
  "teamKicker": "RECREANTEN BIJ NOVITAS",
  "teamTitle": "Maar wat doen jullie dan?",
  "teamIntro": "Een heel begrijpelijke vraag. Daarom laten we graag zien hoe onze trainingen eruitzien.",
  "teamBody": "We trainen op een ontspannen manier met de handbal als uitgangspunt. Er is aandacht voor bewegen, balvaardigheid, samenspel en afronden op doel. Iedereen doet mee op zijn of haar eigen niveau.\n\nJe hoeft geen oud-handballer te zijn en je hoeft niet aan wedstrijden mee te doen. Het gaat om actief bezig zijn en plezier hebben in handbal.",
  "mediaKicker": "KIJK MEE",
  "mediaTitle": "Recreatief handbal in beeld",
  "mediaIntro": "Foto's en video's laten beter dan woorden zien wat we samen doen en hoeveel plezier handbal kan geven.",
  "storiesKicker": "VERHALEN UIT DE GROEP",
  "storiesTitle": "Handbalplezier opnieuw ontdekt",
  "storiesIntro": "Iedereen heeft zijn eigen reden om te blijven of opnieuw te gaan handballen.",
  "ctaTitle": "Zin om weer te gaan handballen?",
  "ctaText": "Wil je weten of recreatief handbal bij je past? Neem vrijblijvend contact op met HV Novitas. We vertellen je graag meer.",
  "ctaLinkText": "Plan een proeftraining"
};
  const migrated = Object.fromEntries(
    Object.entries(legacyDefaults)
      .filter(([key, oldValue]) => settings[key] === oldValue)
      .map(([key]) => [key, DEFAULT_SETTINGS[key]])
  );

  // Ruim de oude formele toelichting op uit eerder opgeslagen CMS-teksten.
  const oldIntroText = "HV Novitas deelt vanuit de liefde voor handbal de uitnodiging om in beweging te blijven.";
  const oldMedicalText = "Voor persoonlijk medisch advies kun je terecht bij je huisarts of een andere zorgprofessional.";
  const welcomingText = "Bij HV Novitas draait het om lekker handballen, samen bewegen en plezier maken. Of je nu beginner bent of na jaren de bal weer oppakt: je bent welkom!";
  Object.entries(settings).forEach(([key, value]) => {
    if (typeof value !== "string") return;
    const cleaned = value.split(oldIntroText).join(welcomingText)
      .split(oldMedicalText).join("")
      .replace(/\\n{3,}/g, "\\n\\n").trim();
    if (cleaned !== value) migrated[key] = cleaned;
  });

  // Migreer ook varianten van de eerdere onderzoekstekst naar de luchtigere neutrale tekst.
  if (settings.healthBody && (settings.healthBody.includes("Deelnemers geven aan dat ze door samen sporten nieuwe mensen ontmoeten") ||
      settings.healthBody === legacyDefaults.healthBody)) {
    migrated.healthBody = DEFAULT_SETTINGS.healthBody;
  }
  if ((settings.impactPleasureLabel && settings.impactPleasureLabel.includes("heeft door") && settings.impactPleasureLabel.includes("meer plezier in bewegen"))) {
    migrated.impactPleasureLabel = DEFAULT_SETTINGS.impactPleasureLabel;
  }
  if (settings.healthBody && settings.healthBody.startsWith("Uit landelijk onderzoek onder 492 deelnemers aan beweeggroepen blijkt")) {
    migrated.healthBody = DEFAULT_SETTINGS.healthBody;
  }
  if (settings.healthSourceNote && (settings.healthSourceNote.includes("De gemiddelde leeftijd was") ||
      settings.healthSourceNote.includes("respondenten beoefende handbal") ||
      settings.healthSourceNote.startsWith("De impactmeting is ingevuld door 492 "))) {
    migrated.healthSourceNote = DEFAULT_SETTINGS.healthSourceNote;
  }
  if (settings.healthBody === "Uit landelijk onderzoek onder 492 deelnemers aan verschillende sport- en beweeggroepen blijkt dat samen sporten veel meer kan opleveren dan alleen bewegen. 94% deed nieuwe contacten op, 85% heeft meer plezier in bewegen, 84% ervaart een betere conditie en 69% voelt zich meer onderdeel van de groep.\n\nDat is ook wat we bij HV Novitas belangrijk vinden: lekker handballen, bewegen en samen plezier maken. Beginners en oud-handballers doen mee op hun eigen niveau. Geen competitie of prestatiedruk, maar leuke oefeningen, samen spelen en vooral veel lol.") {
    migrated.healthBody = DEFAULT_SETTINGS.healthBody;
  }


  // Start met complete standaardteksten en neem bestaande eigen, niet-lege teksten over.
  const merged = { ...DEFAULT_SETTINGS };
  Object.entries(settings).forEach(([key, value]) => {
    if (value !== null && value !== undefined && String(value).trim() !== "" && !Object.prototype.hasOwnProperty.call(migrated, key)) {
      merged[key] = value;
    }
  });
  // Laat eventuele opgeschoonde waarden ook in de CMS-velden zien.
  Object.entries(migrated).forEach(([key, value]) => { merged[key] = value; });

  const form = $("settingsForm");
  Array.from(form.elements).forEach(field => {
    if (field.name && Object.prototype.hasOwnProperty.call(merged, field.name)) {
      field.value = merged[field.name] ?? "";
    }
  });

  // Vul nieuwe impactvelden automatisch aan en migreer alleen de bekende oude standaardteksten.
  const missing = Object.fromEntries(
    Object.entries(DEFAULT_SETTINGS).filter(([key]) =>
      Object.prototype.hasOwnProperty.call(migrated, key) ||
      !Object.prototype.hasOwnProperty.call(settings, key) ||
      settings[key] === null ||
      String(settings[key]).trim() === ""
    ).map(([key]) => [key, migrated[key] ?? DEFAULT_SETTINGS[key]])
  );
  if (Object.keys(missing).length) {
    update(ref(db, ROOT + "/settings"), { ...missing, updated: Date.now() })
      .then(() => status("globalStatus", "De teksten en onderzoeksgegevens voor de recreantenpagina zijn ingevuld. Je kunt ze hieronder aanpassen en opslaan."))
      .catch(error => {
        console.error("CMS-teksten bijwerken mislukt:", error);
        status("globalStatus", "De teksten zijn in het formulier geladen, maar konden niet in Firebase worden opgeslagen. Controleer de Firebase-rechten.", true);
      });
  }
});


$("settingsForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const settings = {};
  Array.from(form.elements).forEach(field => {
    if (field.name) settings[field.name] = field.value.trim();
  });
  try {
    await update(ref(db, ROOT + "/settings"), { ...settings, updated: Date.now() });
    status("settingsStatus", "De pagina-teksten zijn opgeslagen.");
  } catch (error) {
    console.error(error);
    status("settingsStatus", "Opslaan is niet gelukt. Controleer je verbinding en de Firebase-rechten.", true);
  }
});

function renderList(type) {
  const target = $(type + "List");
  const items = sortedItems(cache[type]);
  if (!items.length) {
    target.innerHTML = '<p class="rec-admin-intro">Er zijn nog geen onderdelen toegevoegd.</p>';
    return;
  }
  target.innerHTML = items.map(item => {
    const title = item.title || item.name || "Zonder titel";
    const extra = type === "experts" ? (item.role || item.intro || "") :
      type === "stories" ? (item.quote || item.text || "") :
      (item.type === "video" ? "Video · " + (item.videoUrl || "") : "Foto · " + (item.text || ""));
    return `<div class="rec-admin-item">
      <div><strong>${esc(title)}</strong><small>${esc(extra)} · ${item.active === false ? "Verborgen" : "Zichtbaar"}</small></div>
      <div class="rec-admin-item-actions">
        <button type="button" class="secondary" data-edit-type="${type}" data-edit-id="${esc(item.id)}">Bewerken</button>
        <button type="button" class="danger" data-delete-type="${type}" data-delete-id="${esc(item.id)}">Verwijderen</button>
      </div>
    </div>`;
  }).join("");
}

["experts", "stories", "media"].forEach(type => {
  onValue(ref(db, ROOT + "/" + type), snapshot => {
    cache[type] = snapshot.val() || {};
    renderList(type);
  });
});

function value(id) {
  return $(id).value.trim();
}

function updateMediaFields() {
  const isVideo = $("mediaType").value === "video";
  $("mediaVideoField").hidden = !isVideo;
  $("mediaPhotoUrlField").hidden = isVideo;
  $("mediaPhotoFileField").hidden = isVideo;
}

$("mediaType").addEventListener("change", updateMediaFields);
updateMediaFields();

async function saveItem(type, payload, id, fileInputId, urlInputId, statusId) {
  try {
    const file = fileInputId ? $(fileInputId).files[0] : null;
    if (file) {
      status(statusId, "Foto uploaden...");
      payload.imageUrl = await uploadImage(file);
    } else if (urlInputId) {
      payload.imageUrl = value(urlInputId);
    }
    payload.active = $(type === "experts" ? "expertActive" : type === "stories" ? "storyActive" : "mediaActive").checked;
    payload.order = Number(payload.order || 10);
    payload.updated = Date.now();
    if (id) {
      await update(ref(db, ROOT + "/" + type + "/" + id), payload);
      status(statusId, "Wijzigingen opgeslagen.");
    } else {
      payload.created = Date.now();
      await push(ref(db, ROOT + "/" + type), payload);
      status(statusId, "Onderdeel toegevoegd aan de pagina.");
    }
    $(type === "experts" ? "expertForm" : type === "stories" ? "storyForm" : "mediaForm").reset();
    $(type === "experts" ? "expertId" : type === "stories" ? "storyId" : "mediaId").value = "";
    if (type === "experts") $("expertOrder").value = "10";
    if (type === "stories") $("storyOrder").value = "10";
    if (type === "media") { $("mediaOrder").value = "10"; updateMediaFields(); }
    $(type === "experts" ? "expertActive" : type === "stories" ? "storyActive" : "mediaActive").checked = true;
  } catch (error) {
    console.error(error);
    status(statusId, error.message || "Opslaan is niet gelukt. Controleer de verbinding en probeer opnieuw.", true);
  }
}

$("expertForm").addEventListener("submit", event => {
  event.preventDefault();
  const payload = {
    title: value("expertTitle"),
    name: value("expertName"),
    role: value("expertRole"),
    intro: value("expertIntro"),
    detail: value("expertDetail"),
    order: value("expertOrder")
  };
  if (!payload.title || !payload.intro) {
    status("expertStatus", "Vul minimaal de titel en korte introductie in.", true);
    return;
  }
  saveItem("experts", payload, value("expertId"), "expertImageFile", "expertImageUrl", "expertStatus");
});

$("storyForm").addEventListener("submit", event => {
  event.preventDefault();
  const payload = {
    title: value("storyTitle"),
    name: value("storyName"),
    quote: value("storyQuote"),
    text: value("storyText"),
    order: value("storyOrder")
  };
  if (!payload.title || !payload.text) {
    status("storyStatus", "Vul minimaal de titel en het verhaal in.", true);
    return;
  }
  saveItem("stories", payload, value("storyId"), null, null, "storyStatus");
});

$("mediaForm").addEventListener("submit", event => {
  event.preventDefault();
  const type = value("mediaType");
  const payload = {
    title: value("mediaItemTitle"),
    type,
    text: value("mediaText"),
    videoUrl: value("mediaVideoUrl"),
    order: value("mediaOrder")
  };
  if (!payload.title) {
    status("mediaStatus", "Vul een titel in.", true);
    return;
  }
  if (type === "video" && !payload.videoUrl) {
    status("mediaStatus", "Vul de videolink in.", true);
    return;
  }
  saveItem("media", payload, value("mediaId"), "mediaImageFile", "mediaImageUrl", "mediaStatus");
});

function fillForm(type, item) {
  const map = {
    experts: {
      id: "expertId", title: "expertTitle", name: "expertName", role: "expertRole",
      intro: "expertIntro", detail: "expertDetail", order: "expertOrder",
      imageUrl: "expertImageUrl", active: "expertActive"
    },
    stories: {
      id: "storyId", title: "storyTitle", name: "storyName", quote: "storyQuote",
      text: "storyText", order: "storyOrder", active: "storyActive"
    },
    media: {
      id: "mediaId", title: "mediaItemTitle", type: "mediaType", text: "mediaText",
      imageUrl: "mediaImageUrl", videoUrl: "mediaVideoUrl", order: "mediaOrder", active: "mediaActive"
    }
  }[type];
  Object.entries(map).forEach(([key, id]) => {
    if (key === "id") $(id).value = item.id;
    else if (key === "active") $(id).checked = item.active !== false;
    else if ($(id)) $(id).value = item[key] ?? "";
  });
  if (type === "media") updateMediaFields();
  const formId = type === "experts" ? "expertForm" : type === "stories" ? "storyForm" : "mediaForm";
  $(formId).scrollIntoView({ behavior: "smooth", block: "center" });
}

document.addEventListener("click", async event => {
  const edit = event.target.closest("[data-edit-type]");
  if (edit) {
    const item = cache[edit.dataset.editType]?.[edit.dataset.editId];
    if (item) fillForm(edit.dataset.editType, { id: edit.dataset.editId, ...item });
    return;
  }
  const del = event.target.closest("[data-delete-type]");
  if (del) {
    const type = del.dataset.deleteType;
    const id = del.dataset.deleteId;
    if (!confirm("Dit onderdeel definitief verwijderen?")) return;
    try {
      await remove(ref(db, ROOT + "/" + type + "/" + id));
      status(type === "experts" ? "expertStatus" : type === "stories" ? "storyStatus" : "mediaStatus", "Onderdeel verwijderd.");
    } catch (error) {
      console.error(error);
      status(type === "experts" ? "expertStatus" : type === "stories" ? "storyStatus" : "mediaStatus", "Verwijderen is niet gelukt.", true);
    }
  }
});

document.querySelectorAll("[data-reset]").forEach(button => {
  button.addEventListener("click", () => {
    const form = $(button.dataset.reset);
    form.reset();
    const id = form.querySelector('input[type="hidden"]');
    if (id) id.value = "";
    const active = form.querySelector('input[type="checkbox"]');
    if (active) active.checked = true;
  });
});
