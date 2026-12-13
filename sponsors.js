import { db, auth } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import { ref, push, update, remove, set, onValue } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-database.js";

const byId = id => document.getElementById(id);
const sponsorList = byId("sponsorList");
const eventList = byId("eventList");
const DEFAULT_PAGE_COPY = {
  title: "Word sponsor van HV Novitas",
  intro: "HV Novitas is de handbalvereniging van Hulst en de enige handbalclub in Zeeuws-Vlaanderen. Sinds 2012 bouwen we met veel enthousiasme aan jeugdhandbal, dameshandbal en recreatief sporten. Om onze vereniging draaiende te houden en verder te ontwikkelen, zijn we blij met bedrijven en ondernemers die ons ondersteunen. Iedere bijdrage helpt!",
  whyTitle: "Waarom sponsor worden?",
  benefits: [
    "Laat jouw bedrijf zien aan leden, ouders, supporters en bezoekers.",
    "Verbind je naam aan sport en verenigingsleven in Zeeuws-Vlaanderen.",
    "Draag bij aan de ontwikkeling van jeugd en volwassenen.",
    "Word onderdeel van het netwerk van sponsoren van HV Novitas."
  ],
  howTitle: "Hoe kun je ons steunen?",
  howText: "Denk aan een bedrijfslogo op onze website, extra aandacht als Sponsor van de week, kledingsponsoring, social media of ondersteuning van evenementen en activiteiten. Ook andere ideeën en bijdragen zijn welkom. We denken graag met je mee.",
  contactTitle: "Interesse om sponsor te worden?",
  contactText: "Neem vrijblijvend contact op via info@hvnovitas.nl.",
  closing: "Samen maken we HV Novitas sterker!"
};
let sponsorCache = {};
let eventCache = {};
let editingSponsorId = null;
let editingEventId = null;

onAuthStateChanged(auth, user => {
  if (!user) {
    window.location.href = "login.html";
    return;
  }
  byId("userInfo").textContent = user.displayName || user.email || "Beheerder";
});

byId("logoutButton").addEventListener("click", async () => {
  try {
    await signOut(auth);
    window.location.href = "login.html";
  } catch (error) {
    console.error(error);
    alert("Uitloggen is niet gelukt.");
  }
});

function fillPageCopy(data = DEFAULT_PAGE_COPY) {
  const copy = { ...DEFAULT_PAGE_COPY, ...(data || {}) };
  byId("pageCopyTitle").value = copy.title || "";
  byId("pageCopyIntro").value = copy.intro || "";
  byId("pageCopyWhyTitle").value = copy.whyTitle || "";
  byId("pageCopyHowTitle").value = copy.howTitle || "";
  byId("pageCopyBenefits").value = (Array.isArray(copy.benefits) ? copy.benefits : DEFAULT_PAGE_COPY.benefits).join("\n");
  byId("pageCopyHowText").value = copy.howText || "";
  byId("pageCopyContactTitle").value = copy.contactTitle || "";
  byId("pageCopyContactText").value = copy.contactText || "";
  byId("pageCopyClosing").value = copy.closing || "";
}

onValue(ref(db, "sponsors/_pageContent"), snapshot => {
  fillPageCopy(snapshot.val() || DEFAULT_PAGE_COPY);
}, error => {
  console.error("Sponsortekst laden mislukt:", error);
  fillPageCopy(DEFAULT_PAGE_COPY);
});

byId("savePageCopy").addEventListener("click", async () => {
  const button = byId("savePageCopy");
  const benefits = byId("pageCopyBenefits").value
    .split("\n")
    .map(item => item.trim())
    .filter(Boolean);
  const payload = {
    title: byId("pageCopyTitle").value.trim(),
    intro: byId("pageCopyIntro").value.trim(),
    whyTitle: byId("pageCopyWhyTitle").value.trim(),
    benefits,
    howTitle: byId("pageCopyHowTitle").value.trim(),
    howText: byId("pageCopyHowText").value.trim(),
    contactTitle: byId("pageCopyContactTitle").value.trim(),
    contactText: byId("pageCopyContactText").value.trim(),
    closing: byId("pageCopyClosing").value.trim(),
    updatedAt: Date.now()
  };
  if (!payload.title || !payload.intro) {
    setStatus("pageCopyStatus", "Vul minimaal een titel en introductie in.", "error");
    return;
  }
  button.disabled = true;
  setStatus("pageCopyStatus", "Sponsortekst wordt opgeslagen…");
  try {
    await set(ref(db, "sponsors/_pageContent"), payload);
    setStatus("pageCopyStatus", "Sponsortekst opgeslagen. De openbare pagina wordt automatisch bijgewerkt.", "success");
  } catch (error) {
    console.error(error);
    setStatus("pageCopyStatus", error.message || "Sponsortekst opslaan is mislukt.", "error");
  } finally {
    button.disabled = false;
  }
});

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function normalizeUrl(value = "") {
  const url = String(value || "").trim();
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  if (/^www\./i.test(url)) return "https://" + url;
  if (url.includes(".") && !/\s/.test(url)) return "https://" + url;
  return "";
}

function setStatus(id, message, type = "") {
  const element = byId(id);
  element.textContent = message;
  element.className = "status" + (type ? " " + type : "");
}

const CHRISTMAS_DECORATIONS_PATH = "sponsors/_displaySettings/christmasDecorations";
const christmasDecorationsToggle = byId("christmasDecorationsToggle");

onValue(ref(db, CHRISTMAS_DECORATIONS_PATH), snapshot => {
  const enabled = snapshot.val() === true;
  christmasDecorationsToggle.checked = enabled;
  christmasDecorationsToggle.disabled = false;
  setStatus(
    "christmasDecorationsStatus",
    enabled ? "Kerstfiguren staan aan op de homepage." : "Kerstfiguren staan uit op de homepage.",
    "success"
  );
}, error => {
  console.error("Instelling feestdagenversiering laden mislukt:", error);
  christmasDecorationsToggle.disabled = true;
  setStatus("christmasDecorationsStatus", "De instelling kon niet worden geladen.", "error");
});

christmasDecorationsToggle.addEventListener("change", async () => {
  const enabled = christmasDecorationsToggle.checked;
  christmasDecorationsToggle.disabled = true;
  setStatus("christmasDecorationsStatus", "Instelling wordt opgeslagen…");
  try {
    await set(ref(db, CHRISTMAS_DECORATIONS_PATH), enabled);
    setStatus(
      "christmasDecorationsStatus",
      enabled ? "Kerstfiguren staan aan op de homepage." : "Kerstfiguren staan uit op de homepage.",
      "success"
    );
  } catch (error) {
    console.error("Instelling feestdagenversiering opslaan mislukt:", error);
    christmasDecorationsToggle.checked = !enabled;
    setStatus("christmasDecorationsStatus", "Opslaan is niet gelukt. Probeer het opnieuw.", "error");
  } finally {
    christmasDecorationsToggle.disabled = false;
  }
});

async function uploadImage(file) {
  if (!file) return "";
  if (!file.type.startsWith("image/")) throw new Error("Kies een afbeeldingsbestand.");
  if (file.size > 10 * 1024 * 1024) throw new Error("De afbeelding is groter dan 10 MB. Verklein het bestand eerst.");
  const form = new FormData();
  form.append("file", file);
  form.append("upload_preset", "hvnovitas_upload");
  const response = await fetch("https://api.cloudinary.com/v1_1/hwxe3jzg/image/upload", { method: "POST", body: form });
  const data = await response.json();
  if (!response.ok || !data.secure_url) throw new Error(data?.error?.message || "De afbeelding kon niet worden geüpload.");
  return data.secure_url;
}

function clearSponsorForm() {
  editingSponsorId = null;
  byId("sponsorName").value = "";
  byId("sponsorWebsite").value = "";
  byId("sponsorLocation").value = "";
  byId("sponsorDescription").value = "";
  byId("sponsorImage").value = "";
  byId("sponsorActive").checked = true;
  byId("sponsorFormTitle").textContent = "Sponsor toevoegen";
  byId("saveSponsor").textContent = "Sponsor opslaan";
  byId("cancelSponsorEdit").hidden = true;
  byId("sponsorImageHelp").textContent = "Kies een afbeelding. Gebruik bij voorkeur een scherp logo met een transparante of witte achtergrond.";
  setStatus("sponsorStatus", "");
}

function editSponsor(id) {
  const sponsor = sponsorCache[id];
  if (!sponsor) return;
  editingSponsorId = id;
  byId("sponsorName").value = sponsor.name || sponsor.sponsorName || sponsor.sponsorNaam || "";
  byId("sponsorWebsite").value = sponsor.website || sponsor.url || "";
  byId("sponsorLocation").value = sponsor.location || sponsor.plaats || "";
  byId("sponsorDescription").value = sponsor.description || sponsor.omschrijving || "";
  byId("sponsorImage").value = "";
  byId("sponsorActive").checked = sponsor.active !== false;
  byId("sponsorFormTitle").textContent = "Sponsor wijzigen";
  byId("saveSponsor").textContent = "Wijzigingen opslaan";
  byId("cancelSponsorEdit").hidden = false;
  byId("sponsorImageHelp").textContent = "Geen nieuw logo kiezen? Dan blijft het huidige logo behouden.";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

byId("cancelSponsorEdit").addEventListener("click", clearSponsorForm);

byId("saveSponsor").addEventListener("click", async () => {
  const button = byId("saveSponsor");
  const name = byId("sponsorName").value.trim();
  if (!name) {
    setStatus("sponsorStatus", "Vul eerst een bedrijfsnaam in.", "error");
    byId("sponsorName").focus();
    return;
  }

  button.disabled = true;
  setStatus("sponsorStatus", "Sponsor wordt opgeslagen…");
  try {
    const current = editingSponsorId ? (sponsorCache[editingSponsorId] || {}) : {};
    const file = byId("sponsorImage").files[0];
    let imageUrl = current.imageUrl || current.image || "";
    if (file) {
      setStatus("sponsorStatus", "Logo uploaden…");
      imageUrl = await uploadImage(file);
    }
    if (!imageUrl) throw new Error("Kies eerst een sponsorlogo.");

    const payload = {
      name,
      website: normalizeUrl(byId("sponsorWebsite").value),
      location: byId("sponsorLocation").value.trim(),
      description: byId("sponsorDescription").value.trim(),
      imageUrl,
      active: byId("sponsorActive").checked,
      created: current.created || Date.now(),
      updated: Date.now()
    };

    if (editingSponsorId) {
      await update(ref(db, "sponsors/" + editingSponsorId), payload);
    } else {
      await push(ref(db, "sponsors"), payload);
    }
    clearSponsorForm();
    setStatus("sponsorStatus", "Sponsor opgeslagen. De website wordt automatisch bijgewerkt.", "success");
  } catch (error) {
    console.error(error);
    setStatus("sponsorStatus", error.message || "Sponsor opslaan is mislukt.", "error");
  } finally {
    button.disabled = false;
  }
});

function renderSponsors(data) {
  sponsorCache = data || {};
  const items = Object.entries(sponsorCache).filter(([id]) => !["_events", "_pageContent", "_displaySettings"].includes(id));
  if (!items.length) {
    sponsorList.innerHTML = '<p class="loading">Er zijn nog geen sponsoren toegevoegd.</p>';
    return;
  }
  sponsorList.innerHTML = items.map(([id, sponsor]) => {
    const name = sponsor.name || sponsor.sponsorName || sponsor.sponsorNaam || "Sponsor";
    const imageUrl = sponsor.imageUrl || sponsor.image || "";
    const active = sponsor.active !== false;
    const website = normalizeUrl(sponsor.website || sponsor.url || "");
    return '<article class="record">' +
      '<div class="record-image">' + (imageUrl ? '<img src="' + escapeHtml(imageUrl) + '" alt="' + escapeHtml(name) + '" loading="lazy">' : '') + '</div>' +
      '<div class="record-body"><h3>' + escapeHtml(name) + '<span class="pill' + (active ? '' : ' off') + '">' + (active ? 'Actief' : 'Verborgen') + '</span></h3>' +
      (sponsor.description ? '<p>' + escapeHtml(sponsor.description) + '</p>' : '') +
      '<p class="record-meta">' + escapeHtml(sponsor.location || sponsor.plaats || "Geen plaats ingevuld") + (website ? ' · ' + escapeHtml(website) : '') + '</p></div>' +
      '<div class="record-actions"><button type="button" data-action="edit" data-id="' + escapeHtml(id) + '">Wijzigen</button>' +
      '<button type="button" class="button-toggle" data-action="toggle" data-id="' + escapeHtml(id) + '">' + (active ? 'Verbergen' : 'Activeren') + '</button>' +
      '<button type="button" class="button-danger" data-action="delete" data-id="' + escapeHtml(id) + '">Verwijderen</button></div>' +
      '</article>';
  }).join("");
}

sponsorList.addEventListener("click", async event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const id = button.dataset.id;
  const action = button.dataset.action;
  const sponsor = sponsorCache[id];
  if (!sponsor) return;
  if (action === "edit") {
    editSponsor(id);
    return;
  }
  if (action === "toggle") {
    try {
      await update(ref(db, "sponsors/" + id), { active: sponsor.active === false, updated: Date.now() });
    } catch (error) {
      console.error(error);
      alert("De status kon niet worden aangepast.");
    }
    return;
  }
  if (action === "delete" && confirm("Deze sponsor definitief verwijderen?")) {
    try {
      await remove(ref(db, "sponsors/" + id));
      if (editingSponsorId === id) clearSponsorForm();
    } catch (error) {
      console.error(error);
      alert("De sponsor kon niet worden verwijderd.");
    }
  }
});

function clearEventForm() {
  editingEventId = null;
  byId("eventTitle").value = "";
  byId("eventDate").value = "";
  byId("eventDescription").value = "";
  byId("eventImage").value = "";
  byId("eventActive").checked = true;
  byId("eventFormTitle").textContent = "Sponsoren van een evenement toevoegen";
  byId("saveEvent").textContent = "Evenement opslaan";
  byId("cancelEventEdit").hidden = true;
  byId("eventImageHelp").textContent = "Upload een foto, collage of overzicht met de sponsoren van dit evenement.";
  setStatus("eventStatus", "");
}

function editEvent(id) {
  const item = eventCache[id];
  if (!item) return;
  editingEventId = id;
  byId("eventTitle").value = item.title || "";
  byId("eventDate").value = item.date || "";
  byId("eventDescription").value = item.description || "";
  byId("eventImage").value = "";
  byId("eventActive").checked = item.active !== false;
  byId("eventFormTitle").textContent = "Evenement wijzigen";
  byId("saveEvent").textContent = "Wijzigingen opslaan";
  byId("cancelEventEdit").hidden = false;
  byId("eventImageHelp").textContent = "Geen nieuwe foto kiezen? Dan blijft de huidige afbeelding behouden.";
  window.scrollTo({ top: byId("eventFormTitle").getBoundingClientRect().top + window.scrollY - 100, behavior: "smooth" });
}

byId("cancelEventEdit").addEventListener("click", clearEventForm);

byId("saveEvent").addEventListener("click", async () => {
  const button = byId("saveEvent");
  const title = byId("eventTitle").value.trim();
  if (!title) {
    setStatus("eventStatus", "Vul eerst de naam van het evenement in.", "error");
    byId("eventTitle").focus();
    return;
  }
  button.disabled = true;
  setStatus("eventStatus", "Evenement wordt opgeslagen…");
  try {
    const current = editingEventId ? (eventCache[editingEventId] || {}) : {};
    const file = byId("eventImage").files[0];
    let imageUrl = current.imageUrl || "";
    if (file) {
      setStatus("eventStatus", "Foto uploaden…");
      imageUrl = await uploadImage(file);
    }
    if (!imageUrl) throw new Error("Kies eerst een foto of sponsoroverzicht.");
    const payload = {
      title,
      date: byId("eventDate").value,
      description: byId("eventDescription").value.trim(),
      imageUrl,
      active: byId("eventActive").checked,
      created: current.created || Date.now(),
      updated: Date.now()
    };
    if (editingEventId) {
      await update(ref(db, "sponsors/_events/" + editingEventId), payload);
    } else {
      await push(ref(db, "sponsors/_events"), payload);
    }
    clearEventForm();
    setStatus("eventStatus", "Evenement opgeslagen. Het staat nu op de sponsorpagina.", "success");
  } catch (error) {
    console.error(error);
    setStatus("eventStatus", error.message || "Evenement opslaan is mislukt.", "error");
  } finally {
    button.disabled = false;
  }
});

function renderEvents(data) {
  eventCache = data || {};
  const items = Object.entries(eventCache).sort((a, b) => String(b[1]?.date || "").localeCompare(String(a[1]?.date || "")));
  if (!items.length) {
    eventList.innerHTML = '<p class="loading">Er zijn nog geen sponsorevenementen toegevoegd.</p>';
    return;
  }
  eventList.innerHTML = items.map(([id, item]) => {
    const active = item.active !== false;
    const date = item.date || "Geen datum";
    return '<article class="record">' +
      '<div class="record-image">' + (item.imageUrl ? '<img src="' + escapeHtml(item.imageUrl) + '" alt="' + escapeHtml(item.title || "Evenement") + '" loading="lazy">' : '') + '</div>' +
      '<div class="record-body"><h3>' + escapeHtml(item.title || "Evenement") + '<span class="pill' + (active ? '' : ' off') + '">' + (active ? 'Zichtbaar' : 'Verborgen') + '</span></h3>' +
      (item.description ? '<p>' + escapeHtml(item.description) + '</p>' : '') +
      '<p class="record-meta">' + escapeHtml(date) + '</p></div>' +
      '<div class="record-actions"><button type="button" data-action="edit" data-id="' + escapeHtml(id) + '">Wijzigen</button>' +
      '<button type="button" class="button-toggle" data-action="toggle" data-id="' + escapeHtml(id) + '">' + (active ? 'Verbergen' : 'Tonen') + '</button>' +
      '<button type="button" class="button-danger" data-action="delete" data-id="' + escapeHtml(id) + '">Verwijderen</button></div>' +
      '</article>';
  }).join("");
}

eventList.addEventListener("click", async event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const id = button.dataset.id;
  const action = button.dataset.action;
  const item = eventCache[id];
  if (!item) return;
  if (action === "edit") {
    editEvent(id);
    return;
  }
  if (action === "toggle") {
    try {
      await update(ref(db, "sponsors/_events/" + id), { active: item.active === false, updated: Date.now() });
    } catch (error) {
      console.error(error);
      alert("De zichtbaarheid kon niet worden aangepast.");
    }
    return;
  }
  if (action === "delete" && confirm("Dit evenement definitief verwijderen?")) {
    try {
      await remove(ref(db, "sponsors/_events/" + id));
      if (editingEventId === id) clearEventForm();
    } catch (error) {
      console.error(error);
      alert("Het evenement kon niet worden verwijderd.");
    }
  }
});

onValue(ref(db, "sponsors"), snapshot => renderSponsors(snapshot.val() || {}), error => {
  console.error(error);
  sponsorList.innerHTML = '<p class="loading">Sponsoren konden niet worden geladen.</p>';
});
onValue(ref(db, "sponsors/_events"), snapshot => renderEvents(snapshot.val() || {}), error => {
  console.error(error);
  eventList.innerHTML = '<p class="loading">Evenementen konden niet worden geladen.</p>';
});