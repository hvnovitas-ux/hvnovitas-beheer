import { auth, db } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import { ref, onValue, push, set, update } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-database.js";

const DB_PATH = "ledenadministratie/leden";
const HISTORICAL_START_YEAR = 2012;
const HISTORICAL_START_DATE = `${HISTORICAL_START_YEAR}-01-01`;
const ledenRef = ref(db, DB_PATH);
const el = (id) => document.getElementById(id);
let user = null;
let members = {};
let currentPreview = null;
let importBusy = false;

const notice = el("notice");

function currentSeasonStartYear(date = new Date()) {
  return date.getMonth() >= 6 ? date.getFullYear() : date.getFullYear() - 1;
}

function populateSeasonOptions() {
  const select = el("seasonFilter");
  if (!select) return;
  const currentStart = currentSeasonStartYear();
  const years = [];
  for (let year = currentStart - 3; year <= currentStart + 8; year++) years.push(year);
  select.innerHTML = years.map((year) => {
    const label = `${year}-${String(year + 1).slice(-2)}`;
    return `<option value="${year}" ${year === currentStart ? "selected" : ""}>${label}</option>`;
  }).join("");
}

function nhvCategoryForBirthDate(value, seasonStartYear = Number(el("seasonFilter")?.value) || currentSeasonStartYear()) {
  if (!validISODate(value)) return { birthYear: "", age: null, category: "Onbekend" };
  const birthYear = Number(value.slice(0, 4));
  const age = seasonStartYear - birthYear;
  let category;
  if (age < 5) category = "Nog te jong";
  else if (age === 5) category = "H-jeugd";
  else if (age === 6) category = "Kabouter";
  else if (age <= 8) category = "F-jeugd";
  else if (age <= 10) category = "E-jeugd";
  else if (age <= 12) category = "D-jeugd";
  else if (age <= 14) category = "C-jeugd";
  else if (age <= 16) category = "B-jeugd";
  else if (age <= 19) category = "A-jeugd";
  else category = "Senioren";
  return { birthYear, age, category };
}

populateSeasonOptions();

onAuthStateChanged(auth, (currentUser) => {
  if (!currentUser) {
    location.href = "login.html";
    return;
  }
  user = currentUser;
  el("userInfo").textContent = "👋 " + (user.displayName || user.email || "Admin");
});

el("logoutButton").addEventListener("click", async () => {
  try {
    await signOut(auth);
    location.href = "login.html";
  } catch (error) {
    console.error(error);
    showNotice("Uitloggen is niet gelukt.", "error");
  }
});

onValue(ledenRef, (snapshot) => {
  members = snapshot.val() || {};
  renderDashboard();
  renderLongevityRanking();
  renderMemberList();
}, (error) => {
  console.error("Ledenadministratie kon niet worden gelezen:", error);
  showNotice("De ledengegevens konden niet worden geladen. Controleer de Firebase-toegangsregels.", "error");
});

function showNotice(message, type = "success") {
  notice.textContent = message;
  notice.className = "notice" + (type === "error" ? " error" : type === "info" ? " info" : "");
  notice.hidden = false;
  notice.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function normalize(value) {
  return String(value ?? "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ");
}

// Deze twee schrijfwijzen verwijzen in de ledenhistorie naar dezelfde persoon.
function canonicalPersonKey(value) {
  const key = normalize(value);
  if (key === "saskia van goethem" || key === "saskia van goethen") return "saskia van goethem";
  return key;
}

function escapeHtml(value = "") {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function validISODate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function currentRecords() {
  return Object.entries(members).map(([key, value]) => ({ key, ...(value || {}) })).filter((item) => item.naam);
}

function membershipPeriods(member) {
  if (Array.isArray(member.membershipPeriods) && member.membershipPeriods.length) {
    return member.membershipPeriods.filter((period) => validISODate(period.start));
  }
  return validISODate(member.lidSinds)
    ? [{ start: member.lidSinds, end: member.endDate || null, active: member.active !== false }]
    : [];
}

function isCurrentMember(member) {
  // Erwin Bel hoort als oprichter bij de actieve leden; zijn ranglijstvermelding is ook aan 09-05-2012 gekoppeld.
  if (normalize(member.naam) === "erwin bel") {
    return membershipPeriods(member).length > 0;
  }
  const periods = membershipPeriods(member);
  return periods.some((period) => period.active !== false && !period.end && period.start >= HISTORICAL_START_DATE) ||
    (!periods.length && member.active !== false && validISODate(member.lidSinds) && member.lidSinds >= HISTORICAL_START_DATE);
}

function formatMembershipPeriods(member) {
  const periods = membershipPeriods(member);
  if (!periods.length) return "Geen datum";
  return periods.map((period, index) => {
    const start = formatDate(period.start);
    const end = period.end ? ` t/m ${formatDate(period.end)}` : (period.active === false ? "" : " · actief");
    return `Periode ${index + 1}: ${start}${end}`;
  }).join("<br>");
}

function renderDashboard() {
  const records = currentRecords();
  const active = records.filter(isCurrentMember);
  const inactive = records.filter((member) => !isCurrentMember(member));
  const year = new Date().getFullYear();
  const datedPeriods = records.flatMap((member) => membershipPeriods(member)
    .filter((period) => period.start >= HISTORICAL_START_DATE)
    .map((period) => ({ member, period })));
  const joinedThisYear = datedPeriods.filter(({ period }) => Number(period.start.slice(0, 4)) === year).length;

  el("activeCount").textContent = String(active.length);
  el("inactiveCount").textContent = String(inactive.length);
  el("recordCount").textContent = String(records.length);
  el("yearCount").textContent = String(joinedThisYear);
  el("thisYearLabel").textContent = `Aanmelddatums in ${year}`;

  // De staafgrafiek telt iedere lidmaatschapsaanmelding met een geldige datum.
  // Dezelfde persoon kan meerdere aanmeldingen hebben, bijvoorbeeld na een terugkeer.
  const counts = new Map();
  const firstMembershipByPerson = new Map();
  for (const { member, period } of datedPeriods) {
    const y = Number(period.start.slice(0, 4));
    counts.set(y, (counts.get(y) || 0) + 1);
    const personKey = canonicalPersonKey(member.naam);
    if (!personKey) continue;
    const previous = firstMembershipByPerson.get(personKey);
    if (!previous || period.start < previous.date) {
      firstMembershipByPerson.set(personKey, { name: member.naam, date: period.start });
    }
  }

  if (!datedPeriods.length) {
    el("everCount").textContent = "0";
    el("annualChart").innerHTML = '<p class="muted">Nog geen ledengegevens. Importeer eerst de volledige ledenhistorie.</p>';
    el("cumulativeChart").innerHTML = '<p class="muted">Nog geen ledengegevens.</p>';
    el("annualTableBody").innerHTML = '<tr><td colspan="3" class="empty-cell">Nog geen gegevens</td></tr>';
    return;
  }

  // Voor het cumulatieve overzicht telt iedere persoon één keer, vanaf de eerste bekende aanmelddatum.
  const uniqueCounts = new Map();
  for (const person of firstMembershipByPerson.values()) {
    const y = Number(person.date.slice(0, 4));
    uniqueCounts.set(y, (uniqueCounts.get(y) || 0) + 1);
  }
  const years = [...counts.keys()].sort((a, b) => a - b);
  const firstYear = Math.max(HISTORICAL_START_YEAR, years[0]);
  const lastYear = Math.max(years[years.length - 1], year);
  const chartYears = [];
  for (let y = firstYear; y <= lastYear; y++) chartYears.push(y);
  const series = chartYears.map((y) => ({ year: y, count: counts.get(y) || 0 }));
  let runningUniqueTotal = 0;
  const cumulativeSeries = chartYears.map((y) => {
    runningUniqueTotal += uniqueCounts.get(y) || 0;
    return { year: y, count: counts.get(y) || 0, total: runningUniqueTotal };
  });

  el("everCount").textContent = String(firstMembershipByPerson.size);
  renderBarChart(series);
  renderCumulativeChart(cumulativeSeries);
  el("annualTableBody").innerHTML = cumulativeSeries.slice().reverse().map(({ year: y, count, total }) => `<tr><td>${y}</td><td><strong>${count}</strong></td><td><strong>${total}</strong></td></tr>`).join("");
}

function localDateFromISO(value) {
  if (!validISODate(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function getMembershipDuration(startISO, endDate = new Date()) {
  const start = localDateFromISO(startISO);
  if (!start) return null;
  const end = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
  if (start > end) return null;

  let years = end.getFullYear() - start.getFullYear();
  let months = end.getMonth() - start.getMonth();
  let days = end.getDate() - start.getDate();
  if (days < 0) {
    months -= 1;
    days += new Date(end.getFullYear(), end.getMonth(), 0).getDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years, months, days };
}

function getTotalMembershipDuration(member, endDate = new Date(), yearsToSubtract = 0) {
  const today = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
  const periods = membershipPeriods(member);
  let totalDays = 0;

  for (const period of periods) {
    const start = localDateFromISO(period.start);
    if (!start) continue;
    const periodEnd = period.end && validISODate(period.end)
      ? localDateFromISO(period.end)
      : (period.active === false ? null : today);
    if (!periodEnd || start > periodEnd) continue;
    totalDays += Math.floor((periodEnd.getTime() - start.getTime()) / 86400000);
  }

  if (!periods.length && validISODate(member.lidSinds)) {
    const start = localDateFromISO(member.lidSinds);
    const end = member.endDate && validISODate(member.endDate)
      ? localDateFromISO(member.endDate)
      : (member.active === false ? null : today);
    if (start && end && start <= end) totalDays += Math.floor((end.getTime() - start.getTime()) / 86400000);
  }

  // Zet de opgetelde lidmaatschapsdagen om naar kalenderjaren, maanden en dagen.
  const base = new Date(2000, 0, 1);
  base.setDate(base.getDate() + totalDays);
  let years = base.getFullYear() - 2000;
  let months = base.getMonth();
  let days = base.getDate() - 1;
  years = Math.max(0, years - yearsToSubtract);
  return { years, months, days };
}

function formatMembershipDuration(duration) {
  if (!duration) return "—";
  const parts = [];
  if (duration.years) parts.push(`${duration.years} ${duration.years === 1 ? "jaar" : "jaar"}`);
  if (duration.months) parts.push(`${duration.months} ${duration.months === 1 ? "maand" : "maanden"}`);
  if (duration.days) parts.push(`${duration.days} ${duration.days === 1 ? "dag" : "dagen"}`);
  if (!parts.length) return "minder dan een dag";
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]} en ${parts[1]}`;
  return `${parts[0]}, ${parts[1]} en ${parts[2]}`;
}

function renderLongevityRanking() {
  const body = el("longevityTableBody");
  const countLabel = el("longevityCount");
  if (!body || !countLabel) return;

  const today = new Date();
  const cutoffDate = new Date(today.getFullYear() - 8, today.getMonth(), today.getDate());
  const cutoffISO = `${cutoffDate.getFullYear()}-${String(cutoffDate.getMonth() + 1).padStart(2, "0")}-${String(cutoffDate.getDate()).padStart(2, "0")}`;
  const allRecords = currentRecords().filter((member) => validISODate(member.lidSinds) && member.lidSinds >= HISTORICAL_START_DATE);
  const activeRecords = allRecords.filter(isCurrentMember);
  const pattyRecord = currentRecords().find((member) => normalize(member.naam) === "patty van kerckhoven");
  // Patty's eerdere lidmaatschapsperiode en hervatting zijn door Erwin bevestigd.
  // Neem beide periodes expliciet mee, zodat de onderbreking niet meetelt en zij niet uit de ranglijst valt.
  const pattyForRanking = pattyRecord ? {
    ...pattyRecord,
    lidSinds: "2012-09-17",
    active: true,
    membershipPeriods: [
      { start: "2012-09-17", end: "2024-06-30", active: false },
      { start: "2026-12-07", end: null, active: true }
    ]
  } : null;
  if (pattyForRanking && !activeRecords.some((member) => normalize(member.naam) === "patty van kerckhoven")) {
    activeRecords.push(pattyForRanking);
  } else if (pattyForRanking) {
    const index = activeRecords.findIndex((member) => normalize(member.naam) === "patty van kerckhoven");
    activeRecords[index] = pattyForRanking;
  }
  const patricia = activeRecords.find((member) => normalize(member.naam) === "patricia bel");
  const existingErwin = activeRecords.find((member) => normalize(member.naam) === "erwin bel");

  // Ranglijst: alle huidige leden met minimaal acht jaar lidmaatschap.
  // Erwin verschijnt onder Patricia met dezelfde datum, zonder dit in de UI te vermelden.
  const rankingMembers = activeRecords
    .filter((member) => {
      const name = normalize(member.naam);
      return name !== "erwin bel" && name !== "mischa de vliegere";
    })
    .map((member) => {
      const name = canonicalPersonKey(member.naam);
      let displayName = member.naam;
      let rankingDate = member.lidSinds;

      // De actuele Excel schrijft Saskia's achternaam soms als "Goethen".
      // Gebruik voor haar ranglijst de oudste bekende aanmelddatum uit de historie.
      if (name === "saskia van goethem") {
        const historicSaskia = allRecords
          .filter((record) => canonicalPersonKey(record.naam) === "saskia van goethem")
          .sort((a, b) => a.lidSinds.localeCompare(b.lidSinds))[0];
        if (historicSaskia) rankingDate = historicSaskia.lidSinds;
        displayName = "Saskia van Goethem";
      }

      // De datum in de kolom blijft de oorspronkelijke datum. Alleen de getoonde
      // duur wordt gecorrigeerd voor de afgesproken seizoenen elders.
      const durationAdjustmentYears = {
        "carsten van waterschoot": 1,
        "erik pijpelink": 1,
        "kay scheele": 1,
        "saskia van goethem": 2
      };
      const yearsToSubtract = durationAdjustmentYears[name] || 0;
      let durationStartDate = rankingDate;
      if (yearsToSubtract > 0) {
        const date = localDateFromISO(rankingDate);
        if (date) {
          date.setFullYear(date.getFullYear() + yearsToSubtract);
          durationStartDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
        }
      }
      return { ...member, naam: displayName, rankingDate, durationStartDate };
    });

  const erwinDate = validISODate(patricia?.lidSinds)
    ? patricia.lidSinds
    : validISODate(existingErwin?.lidSinds)
      ? existingErwin.lidSinds
      : "2012-05-09";

  rankingMembers.push({
    ...(existingErwin || {}),
    naam: "Erwin Bel",
    lidSinds: erwinDate,
    rankingDate: erwinDate
  });

  const eligible = rankingMembers
    .map((member) => {
      const yearsToSubtract = member.durationStartDate && member.rankingDate
        ? Math.max(0, new Date(member.durationStartDate + "T00:00:00").getFullYear() - new Date(member.rankingDate + "T00:00:00").getFullYear())
        : 0;
      return { ...member, totalDuration: getTotalMembershipDuration(member, today, yearsToSubtract) };
    })
    .filter((member) => member.totalDuration && member.totalDuration.years >= 8)
    .sort((a, b) => {
      // Rangschik op werkelijk opgebouwde lidmaatschapsduur, langste duur eerst.
      // De oorspronkelijke startdatum blijft zichtbaar in de tabel, maar bepaalt niet de positie.
      const durationOrder =
        (b.totalDuration.years - a.totalDuration.years) ||
        (b.totalDuration.months - a.totalDuration.months) ||
        (b.totalDuration.days - a.totalDuration.days);
      if (durationOrder) return durationOrder;

      const priority = (member) => {
        const name = normalize(member.naam);
        if (name === "patricia bel") return 0;
        if (name === "erwin bel") return 1;
        return 2;
      };
      return priority(a) - priority(b) || normalize(a.naam).localeCompare(normalize(b.naam), "nl");
    });

  if (!eligible.length) {
    body.innerHTML = '<tr><td colspan="4" class="empty-cell">Nog geen huidige leden met minimaal 8 jaar lidmaatschap.</td></tr>';
    countLabel.textContent = "Alleen huidige leden met minimaal 8 jaar lidmaatschap worden getoond.";
    return;
  }

  // Geen Top 10-limiet: de nummering loopt door voor ieder lid dat aan de voorwaarde voldoet.
  body.innerHTML = eligible.map((member, index) => {
    const duration = member.totalDuration || getMembershipDuration(member.durationStartDate || member.rankingDate, today);
    return `<tr><td class="rank-cell">${index + 1}</td><td><strong>${escapeHtml(member.naam)}</strong></td><td>${escapeHtml(formatDate(member.rankingDate))}</td><td><strong>${escapeHtml(formatMembershipDuration(duration))}</strong></td></tr>`;
  }).join("");
  countLabel.textContent = `${eligible.length} ${eligible.length === 1 ? "lid" : "leden"} met minimaal 8 jaar lidmaatschap.`;
}

function renderCumulativeChart(series) {
  const container = el("cumulativeChart");
  if (!series.length) {
    container.innerHTML = '<p class="muted">Nog geen ledengegevens.</p>';
    return;
  }
  const width = 1000, height = 310;
  const margin = { top: 28, right: 28, bottom: 48, left: 48 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;
  const maxValue = Math.max(1, ...series.map((d) => d.total));
  const tickMax = Math.ceil(maxValue / 5) * 5 || 5;
  const slot = series.length > 1 ? plotW / (series.length - 1) : plotW;
  const pointX = (i) => series.length > 1 ? margin.left + i * slot : margin.left + plotW / 2;
  const pointY = (value) => margin.top + plotH - (value / tickMax) * plotH;
  let svg = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Lijngrafiek van het cumulatieve aantal leden dat HV Novitas door de jaren heen heeft gehad"><title>Totaal leden opgebouwd door de jaren heen</title>`;
  for (let tick = 0; tick <= tickMax; tick += tickMax / 5) {
    const y = pointY(tick);
    svg += `<line x1="${margin.left}" y1="${y}" x2="${width - margin.right}" y2="${y}" stroke="#e5e9ef" stroke-width="1"/>`;
    svg += `<text x="${margin.left - 10}" y="${y + 4}" text-anchor="end" font-size="12" fill="#707987">${Math.round(tick)}</text>`;
  }
  const points = series.map((item, i) => `${pointX(i)},${pointY(item.total)}`).join(" ");
  const areaPoints = `${pointX(0)},${margin.top + plotH} ${points} ${pointX(series.length - 1)},${margin.top + plotH}`;
  svg += `<polygon points="${areaPoints}" fill="#ff6a00" opacity="0.10"/>`;
  svg += `<polyline points="${points}" fill="none" stroke="#ff6a00" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
  series.forEach((item, i) => {
    const x = pointX(i), y = pointY(item.total);
    svg += `<circle cx="${x}" cy="${y}" r="4.5" fill="#ff6a00" stroke="#ffffff" stroke-width="2"><title>${item.year}: ${item.total} leden in totaal</title></circle>`;
    if (series.length <= 18 || i % 2 === 0) {
      svg += `<text x="${x}" y="${height - 19}" text-anchor="middle" font-size="12" fill="#596272">${item.year}</text>`;
      if (series.length <= 16) svg += `<text x="${x}" y="${Math.max(15, y - 10)}" text-anchor="middle" font-size="12" font-weight="700" fill="#343b46">${item.total}</text>`;
    }
  });
  svg += "</svg>";
  container.innerHTML = svg;
}

function renderBarChart(series) {
  const width = 1000, height = 310;
  const margin = { top: 28, right: 22, bottom: 48, left: 45 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;
  const maxValue = Math.max(1, ...series.map((d) => d.count));
  const tickMax = Math.ceil(maxValue / 5) * 5 || 5;
  const slot = plotW / series.length;
  const barW = Math.max(7, Math.min(38, slot * 0.62));
  let svg = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Staafgrafiek van het aantal aanmeldingen per kalenderjaar"><title>Aanmeldingen per kalenderjaar</title>`;
  for (let tick = 0; tick <= tickMax; tick += tickMax / 5) {
    const y = margin.top + plotH - (tick / tickMax) * plotH;
    svg += `<line x1="${margin.left}" y1="${y}" x2="${width - margin.right}" y2="${y}" stroke="#e5e9ef" stroke-width="1"/>`;
    svg += `<text x="${margin.left - 10}" y="${y + 4}" text-anchor="end" font-size="12" fill="#707987">${Math.round(tick)}</text>`;
  }
  series.forEach((item, i) => {
    const x = margin.left + i * slot + (slot - barW) / 2;
    const barH = (item.count / tickMax) * plotH;
    const y = margin.top + plotH - barH;
    svg += `<rect x="${x}" y="${y}" width="${barW}" height="${Math.max(0, barH)}" rx="4" fill="#ff6a00"><title>${item.year}: ${item.count} aanmelding(en)</title></rect>`;
    if (item.count > 0) svg += `<text x="${x + barW / 2}" y="${Math.max(15, y - 7)}" text-anchor="middle" font-size="12" font-weight="700" fill="#343b46">${item.count}</text>`;
    if (series.length <= 18 || i % 2 === 0) svg += `<text x="${x + barW / 2}" y="${height - 19}" text-anchor="middle" font-size="12" fill="#596272">${item.year}</text>`;
  });
  svg += "</svg>";
  el("annualChart").innerHTML = svg;
}

el("memberForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!user) return showNotice("Je moet ingelogd zijn om leden te beheren.", "error");

  const nummer = el("memberNumber").value.trim();
  const naam = el("memberName").value.trim();
  const email = el("memberEmail").value.trim();
  const lidSinds = el("memberSince").value;
  const categorie = el("memberCategory").value.trim();
  const geboorteDatum = el("memberBirthDate").value;
  if (!naam || !email || !validISODate(lidSinds)) return showNotice("Vul naam, e-mailadres en een geldige aanmelddatum in.", "error");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showNotice("Vul een geldig e-mailadres in.", "error");
  if (geboorteDatum && (!validISODate(geboorteDatum) || geboorteDatum > todayISO())) return showNotice("Vul een geldige geboortedatum in die niet in de toekomst ligt.", "error");
  const duplicate = currentRecords().find((m) => (nummer && normalize(m.nummer) === normalize(nummer)) || normalize(m.naam) === normalize(naam));
  if (duplicate) return showNotice(`Dit lijkt al geregistreerd te zijn: ${duplicate.naam}${duplicate.nummer ? ` (lidnummer ${duplicate.nummer})` : ""}. Controleer de ledenlijst voordat je een dubbel lid toevoegt.`, "error");

  const button = el("saveMemberButton");
  button.disabled = true;
  try {
    const newRef = push(ledenRef);
    const now = Date.now();
    await set(newRef, { nummer, naam, email, lidSinds, categorie, geboorteDatum, active: true, endDate: null, deactivatedManually: false, source: "cms", createdAt: now, updatedAt: now, updatedBy: user.email || "CMS" });
    el("memberForm").reset();
    showNotice(`${naam} is toegevoegd. Het lid telt vanaf de aanmelddatum mee in de grafiek.`);
  } catch (error) {
    console.error(error);
    showNotice("Het lid kon niet worden opgeslagen. Controleer de Firebase-toegangsregels.", "error");
  } finally {
    button.disabled = false;
  }
});

el("searchMembers").addEventListener("input", renderMemberList);
el("memberStatusFilter").addEventListener("change", renderMemberList);
el("seasonFilter").addEventListener("change", renderMemberList);
el("youthOnlyFilter").addEventListener("change", renderMemberList);
el("membersTableBody").addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const key = button.dataset.key;
  const record = members[key];
  if (!record) return;
  if (button.dataset.action === "saveEmail") {
    const input = el(`memberEmail-${key}`);
    const email = input?.value.trim() || "";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showNotice("Vul een geldig e-mailadres in.", "error");
      return;
    }
    button.disabled = true;
    try {
      await update(ref(db, `${DB_PATH}/${key}`), { email, updatedAt: Date.now(), updatedBy: user?.email || "CMS" });
      showNotice(`E-mailadres van ${record.naam} opgeslagen.`);
    } catch (error) {
      console.error(error);
      showNotice(`E-mailadres van ${record.naam} kon niet worden opgeslagen.`, "error");
    } finally {
      button.disabled = false;
    }
  } else if (button.dataset.action === "saveBirthDate") {
    const input = el(`birthDate-${key}`);
    const geboorteDatum = input?.value || "";
    if (geboorteDatum && (!validISODate(geboorteDatum) || geboorteDatum > todayISO())) {
      showNotice("Vul een geldige geboortedatum in die niet in de toekomst ligt.", "error");
      return;
    }
    button.disabled = true;
    try {
      await update(ref(db, `${DB_PATH}/${key}`), { geboorteDatum, updatedAt: Date.now(), updatedBy: user?.email || "CMS" });
      showNotice(geboorteDatum ? `Geboortedatum van ${record.naam} opgeslagen.` : `Geboortedatum van ${record.naam} gewist.`);
    } catch (error) {
      console.error(error);
      showNotice(`Geboortedatum van ${record.naam} kon niet worden opgeslagen.`, "error");
    } finally {
      button.disabled = false;
    }
  } else if (button.dataset.action === "deactivate") {
    if (!confirm(`Meld ${record.naam || "dit lid"} af? Het record blijft bewaard in de historie.`)) return;
    try {
      const periods = membershipPeriods(record);
      const last = periods[periods.length - 1];
      if (last && last.active !== false && !last.end) {
        last.end = todayISO();
        last.active = false;
      }
      await update(ref(db, `${DB_PATH}/${key}`), {
        membershipPeriods: periods,
        active: false,
        endDate: todayISO(),
        deactivatedManually: true,
        updatedAt: Date.now(),
        updatedBy: user?.email || "CMS"
      });
      showNotice(`${record.naam} is afgemeld. De periode is afgesloten en blijft bewaard.`);
    } catch (error) {
      console.error(error);
      showNotice("Afmelden is niet gelukt.", "error");
    }
  } else if (button.dataset.action === "newPeriod") {
    const start = prompt(`Startdatum van de nieuwe lidmaatschapsperiode voor ${record.naam} (jjjj-mm-dd):`, todayISO());
    if (start === null) return;
    if (!validISODate(start) || start < HISTORICAL_START_DATE || start > todayISO()) {
      showNotice("Vul een geldige startdatum in vanaf 2012 en niet later dan vandaag.", "error");
      return;
    }
    const periods = membershipPeriods(record);
    if (periods.some((period) => period.active !== false && !period.end)) {
      showNotice("Dit lid heeft al een actieve lidmaatschapsperiode.", "error");
      return;
    }
    if (!confirm(`Nieuwe periode voor ${record.naam} toevoegen vanaf ${formatDate(start)}? De eerdere periodes blijven behouden.`)) return;
    try {
      periods.push({ start, end: null, active: true });
      await update(ref(db, `${DB_PATH}/${key}`), {
        membershipPeriods: periods,
        active: true,
        endDate: null,
        deactivatedManually: false,
        updatedAt: Date.now(),
        updatedBy: user?.email || "CMS"
      });
      showNotice(`Nieuwe lidmaatschapsperiode voor ${record.naam} opgeslagen.`);
    } catch (error) {
      console.error(error);
      showNotice("De nieuwe periode kon niet worden opgeslagen.", "error");
    }
  }
});

function renderMemberList() {
  const body = el("membersTableBody");
  const query = normalize(el("searchMembers").value);
  const status = el("memberStatusFilter").value;
  const youthOnly = el("youthOnlyFilter")?.checked === true;
  const seasonStartYear = Number(el("seasonFilter")?.value) || currentSeasonStartYear();
  let list = currentRecords().filter((m) => {
    const active = isCurrentMember(m);
    const nhv = nhvCategoryForBirthDate(m.geboorteDatum, seasonStartYear);
    if (status === "active" && !active) return false;
    if (status === "inactive" && active) return false;
    if (youthOnly && !["H-jeugd", "Kabouter", "F-jeugd", "E-jeugd", "D-jeugd", "C-jeugd", "B-jeugd", "A-jeugd"].includes(nhv.category)) return false;
    const haystack = normalize([m.naam, m.email, m.nummer, m.categorie, m.lidSinds, m.geboorteDatum, nhv.birthYear, nhv.category].join(" "));
    return !query || haystack.includes(query);
  });
  // Huidige leden eerst; binnen elke groep oplopend op lidnummer.
  list.sort((a, b) =>
    Number(isCurrentMember(b)) - Number(isCurrentMember(a)) ||
    compareMemberNumbers(a.nummer, b.nummer) ||
    normalize(a.naam).localeCompare(normalize(b.naam), "nl")
  );
  if (!list.length) {
    body.innerHTML = '<tr><td colspan="9" class="empty-cell">Geen leden gevonden.</td></tr>';
  } else {
    body.innerHTML = list.map((m) => {
      const active = isCurrentMember(m);
      const action = active
        ? `<button type="button" class="button button-action button-stop" data-action="deactivate" data-key="${escapeHtml(m.key)}">Afmelden</button>`
        : `<button type="button" class="button button-action button-restore" data-action="newPeriod" data-key="${escapeHtml(m.key)}">Nieuwe periode</button>`;
      const nhv = nhvCategoryForBirthDate(m.geboorteDatum, Number(el("seasonFilter")?.value) || currentSeasonStartYear());
      const nhvText = nhv.birthYear ? `${nhv.birthYear} · ${nhv.category}` : "Vul geboortedatum in";
      return `<tr><td>${escapeHtml(m.nummer || "—")}</td><td><strong>${escapeHtml(m.naam || "")}</strong></td><td><input id="memberEmail-${escapeHtml(m.key)}" class="email-input" type="email" required maxlength="254" aria-label="E-mailadres ${escapeHtml(m.naam || "")}" value="${escapeHtml(m.email || "")}" placeholder="naam@voorbeeld.nl"><button type="button" class="button button-action button-secondary" data-action="saveEmail" data-key="${escapeHtml(m.key)}">Opslaan</button></td><td>${formatMembershipPeriods(m)}</td><td><input id="birthDate-${escapeHtml(m.key)}" class="birth-date-input" type="date" aria-label="Geboortedatum ${escapeHtml(m.naam || "")}" value="${escapeHtml(validISODate(m.geboorteDatum) ? m.geboorteDatum : "")}" max="${todayISO()}"><button type="button" class="button button-action button-secondary" data-action="saveBirthDate" data-key="${escapeHtml(m.key)}">Opslaan</button></td><td><span class="age-category">${escapeHtml(nhvText)}</span></td><td>${escapeHtml(m.categorie || "—")}</td><td><span class="pill ${active ? "pill-new" : "pill-inactive"}">${active ? "Actief" : "Niet actief"}</span></td><td>${action}</td></tr>`;
    }).join("");
  }
  el("memberListCount").textContent = `${list.length} ${list.length === 1 ? "record" : "records"} getoond.`;
}

function compareMemberNumbers(a, b) {
  const left = String(a ?? "").trim();
  const right = String(b ?? "").trim();

  // Ontbrekende lidnummers komen onderaan te staan.
  if (!left && !right) return 0;
  if (!left) return 1;
  if (!right) return -1;

  const leftNumber = Number(left.replace(",", "."));
  const rightNumber = Number(right.replace(",", "."));

  if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber) && leftNumber !== rightNumber) {
    return leftNumber - rightNumber;
  }

  return left.localeCompare(right, "nl", { numeric: true, sensitivity: "base" });
}

function formatDate(value) {
  if (!validISODate(value)) return "Geen datum";
  const [year, month, day] = value.split("-");
  return `${day}-${month}-${year}`;
}

// ================= Excel import =================

el("previewImportButton").addEventListener("click", async () => {
  if (importBusy) return;
  const file = el("importFile").files?.[0];
  if (!file) return showNotice("Kies eerst het Excel-bestand dat je wilt controleren.", "error");
  if (!window.XLSX) return showNotice("De Excel-lezer is niet geladen. Controleer je internetverbinding en probeer opnieuw.", "error");

  const button = el("previewImportButton");
  button.disabled = true;
  importBusy = true;
  el("applyImportButton").disabled = true;
  currentPreview = null;
  el("importSummary").hidden = true;
  el("importPreview").innerHTML = "<p class='muted'>Bestand wordt ingelezen en vergeleken…</p>";
  try {
    const result = await parseWorkbook(file);
    if (!result.importable.length && !result.skippedNoDate.length) throw new Error("Ik kon geen ledenregels vinden. Controleer of het bestand een tabblad met de kolommen ‘Nummer’, ‘Naam’ en ‘Lid per’ bevat.");
    currentPreview = buildImportPreview(result);
    renderImportPreview(currentPreview, result);
    el("applyImportButton").disabled = currentPreview.toWrite.length === 0;
    showNotice("Controle klaar. Er is nog niets opgeslagen. Controleer de verschillen en bevestig pas daarna de import.", "info");
  } catch (error) {
    console.error(error);
    el("importPreview").innerHTML = "";
    showNotice(error.message || "Het Excel-bestand kon niet worden gecontroleerd.", "error");
  } finally {
    importBusy = false;
    button.disabled = false;
  }
});

async function parseWorkbook(file) {
  const buffer = await file.arrayBuffer();
  const workbook = window.XLSX.read(buffer, { type: "array", cellDates: true });
  const sheetName = workbook.SheetNames.find((name) => normalize(name) === "leden") || workbook.SheetNames[0];
  if (!sheetName) throw new Error("Het bestand bevat geen werkblad.");
  const matrix = window.XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, raw: true, defval: "" });
  let headerRowIndex = -1;
  let headerMap = {};
  for (let i = 0; i < Math.min(matrix.length, 20); i++) {
    const row = matrix[i].map((value) => normalizeHeader(value));
    const idxNumber = row.indexOf("nummer");
    const idxName = row.indexOf("naam");
    const idxDate = row.indexOf("lidper");
    if (idxName >= 0 && idxDate >= 0) {
      headerRowIndex = i;
      headerMap = {
        nummer: idxNumber,
        naam: idxName,
        lidSinds: idxDate,
        categorie: row.indexOf("categorie"),
        categorieAuto: row.indexOf("categorieautomatisch"),
        geboorteDatum: row.indexOf("geboortedatum"),
        actief: row.indexOf("actief")
      };
      break;
    }
  }
  if (headerRowIndex < 0) throw new Error("De kolomkoppen ‘Naam’ en ‘Lid per’ zijn niet gevonden in het werkblad.");

  const importable = [];
  const skippedNoDate = [];
  const skippedBeforeStart = [];
  const skippedNoName = [];
  const duplicateRows = [];
  const seenNumbers = new Set();
  const seenNames = new Set();
  for (let i = headerRowIndex + 1; i < matrix.length; i++) {
    const row = matrix[i];
    const value = (key) => headerMap[key] >= 0 ? row[headerMap[key]] : "";
    const naam = String(value("naam") ?? "").trim();
    const nummerRaw = value("nummer");
    const nummer = nummerRaw === null || nummerRaw === undefined ? "" : String(nummerRaw).trim().replace(/\.0$/, "");
    if (!naam) {
      if (row.some((cell) => String(cell ?? "").trim())) skippedNoName.push({ rowNumber: i + 1 });
      continue;
    }
    const lidSinds = parseExcelDate(value("lidSinds"));
    const categoryRaw = value("categorie") || value("categorieAuto");
    const categorie = String(categoryRaw ?? "").trim();
    const parsedBirthDate = parseExcelDate(value("geboorteDatum"));
    const geboorteDatum = parsedBirthDate && parsedBirthDate <= todayISO() ? parsedBirthDate : "";
    const sourceActive = parseActive(value("actief"));
    if (!lidSinds) {
      skippedNoDate.push({ nummer, naam, categorie, rowNumber: i + 1, reason: "Geen ‘Lid per’-datum; volgens afspraak nog niet meetellen als lid." });
      continue;
    }
    if (lidSinds < HISTORICAL_START_DATE) {
      skippedBeforeStart.push({ nummer, naam, categorie, lidSinds, rowNumber: i + 1, reason: "Aanmelddatum ligt vóór de start van HV Novitas in 2012." });
      continue;
    }
    const numberKey = normalize(nummer);
    const nameKey = normalize(naam);
    // Een lidnummer is de primaire identiteit van een aanmelding. Dezelfde naam
    // met een ander lidnummer blijft bewaard als aparte historische inschrijving.
    const duplicate = numberKey ? seenNumbers.has(numberKey) : seenNames.has(nameKey);
    if (duplicate) {
      duplicateRows.push({ nummer, naam, rowNumber: i + 1 });
      continue;
    }
    if (numberKey) seenNumbers.add(numberKey);
    else seenNames.add(nameKey);
    importable.push({ nummer, naam, lidSinds, categorie, geboorteDatum, sourceActive, rowNumber: i + 1 });
  }
  return { fileName: file.name, sheetName, isFullHistory: isFullHistoryWorkbook(file.name), importable, skippedNoDate, skippedBeforeStart, skippedNoName, duplicateRows };
}


function isFullHistoryWorkbook(fileName) {
  return /^administratie hv novitas(?: \(\d+\))?\.xlsm$/i.test(normalize(fileName));
}

function normalizeHeader(value) {
  return normalize(value).replace(/[^a-z0-9]/g, "");
}

function parseActive(value) {
  const v = normalize(value);
  if (["nee", "nein", "no", "false", "0", "gestopt", "inactief", "afgemeld"].includes(v)) return false;
  return true;
}

function parseExcelDate(value) {
  if (value === null || value === undefined || value === "") return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const parsed = window.XLSX.SSF.parse_date_code(value);
    if (!parsed || !parsed.y || !parsed.m || !parsed.d) return "";
    return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
  }
  const text = String(value).trim();
  let match = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (match) {
    const iso = `${match[1]}-${String(match[2]).padStart(2, "0")}-${String(match[3]).padStart(2, "0")}`;
    return validISODate(iso) ? iso : "";
  }
  match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (match) {
    // Probeer eerst de Nederlandse notatie dd/mm/jjjj. Als die ongeldig is,
    // probeer mm/dd/jjjj; in de historische administratie komt bijvoorbeeld 3/31/2022 voor.
    const dutchISO = `${match[3]}-${String(match[2]).padStart(2, "0")}-${String(match[1]).padStart(2, "0")}`;
    if (validISODate(dutchISO)) return dutchISO;
    const usISO = `${match[3]}-${String(match[1]).padStart(2, "0")}-${String(match[2]).padStart(2, "0")}`;
    return validISODate(usISO) ? usISO : "";
  }
  if (/^\d+(\.\d+)?$/.test(text)) {
    const serial = Number(text);
    if (serial > 1000 && serial < 100000) {
      const parsed = window.XLSX.SSF.parse_date_code(serial);
      if (parsed?.y && parsed?.m && parsed?.d) return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
    }
  }
  return "";
}

function buildImportPreview(parsed) {
  const existing = currentRecords();

  // De volledige historie is een expliciete vervang-import: de huidige lijst wordt
  // niet gemengd met oude records. De echte vervanging gebeurt pas na preview,
  // bevestiging én het typen van VERVANG.
  if (parsed.isFullHistory) {
    const entries = parsed.importable.map((incoming) => ({ type: "new", incoming }));
    return {
      ...parsed,
      entries,
      toWrite: entries,
      existingCount: existing.length,
      replacesAll: true,
      generatedAt: Date.now()
    };
  }

  const usedKeys = new Set();
  const entries = parsed.importable.map((incoming) => {
    let match = null;
    if (incoming.nummer) {
      match = existing.find((record) => !usedKeys.has(record.key) && normalize(record.nummer) === normalize(incoming.nummer));
    } else {
      match = existing.find((record) => !usedKeys.has(record.key) && !record.nummer && normalize(record.naam) === normalize(incoming.naam));
    }
    if (!match) return { type: "new", incoming };
    usedKeys.add(match.key);

    const preserveManualInactive = match.active === false && match.deactivatedManually === true && incoming.sourceActive;
    const targetActive = preserveManualInactive ? false : incoming.sourceActive;
    const changedFields = [];
    if (String(match.nummer || "") !== String(incoming.nummer || "")) changedFields.push("lidnummer");
    if (String(match.naam || "") !== incoming.naam) changedFields.push("naam");
    if (String(match.lidSinds || "") !== incoming.lidSinds) changedFields.push("lid per");
    if (String(match.categorie || "") !== incoming.categorie) changedFields.push("categorie");
    if (incoming.geboorteDatum && String(match.geboorteDatum || "") !== incoming.geboorteDatum) changedFields.push("geboortedatum");
    if (Boolean(match.active !== false && validISODate(match.lidSinds)) !== Boolean(targetActive && validISODate(incoming.lidSinds))) changedFields.push("status");
    if (preserveManualInactive) {
      const index = changedFields.indexOf("status");
      if (index >= 0) changedFields.splice(index, 1);
    }
    return { type: changedFields.length ? "changed" : "same", incoming, existingKey: match.key, existing: match, changedFields, preserveManualInactive };
  });
  // Bij de volledige historie verwerken we ook ongewijzigde regels zodat alle
  // rijen een migratiemarkering krijgen en een succesvolle import herkenbaar is.
  const toWrite = parsed.isFullHistory ? entries : entries.filter((item) => item.type === "new" || item.type === "changed");
  return { ...parsed, entries, toWrite, generatedAt: Date.now() };
}

function renderImportPreview(preview) {
  const counts = {
    new: preview.entries.filter((item) => item.type === "new").length,
    changed: preview.entries.filter((item) => item.type === "changed").length,
    same: preview.entries.filter((item) => item.type === "same").length,
    noDate: preview.skippedNoDate.length,
    beforeStart: (preview.skippedBeforeStart || []).length,
    duplicates: preview.duplicateRows.length
  };
  el("importSummary").hidden = false;
  if (preview.isFullHistory) {
    el("importSummary").innerHTML = `
      <strong>Controle van ${escapeHtml(preview.fileName)}</strong>
      <p class="muted">Werkblad: ${escapeHtml(preview.sheetName)} · ${preview.importable.length} bruikbare lidmaatschapsregels</p>
      <p class="small-note history-import-note"><strong>Let op: dit is een volledige vervanging.</strong> Bij bevestiging worden alle ${preview.existingCount} bestaande records in de ledenlijst verwijderd/vervangen door de records uit dit Excel-bestand. Alleen de ledenlijst wordt aangepast; dashboard en andere CMS-onderdelen blijven ongemoeid.</p>
      <div class="summary-grid">
        <div class="summary-item"><strong>${preview.importable.length}</strong><span>Records uit de volledige historie</span></div>
        <div class="summary-item"><strong>${preview.existingCount}</strong><span>Bestaande records die worden vervangen</span></div>
        <div class="summary-item"><strong>${counts.noDate}</strong><span>Zonder lid-datum overgeslagen</span></div>
        <div class="summary-item"><strong>${counts.beforeStart}</strong><span>Vóór 2012 uitgesloten</span></div>
        <div class="summary-item"><strong>${counts.duplicates}</strong><span>Dubbele Excel-regels overgeslagen</span></div>
        <div class="summary-item"><strong>${preview.skippedNoName.length}</strong><span>Lege regels overgeslagen</span></div>
      </div>
      <p>Na de vervanging tellen de grafieken opnieuw vanaf de historische bron. Controleer de lijst daarna; importeer het actuele bestand 2026–2027 alleen als de actuele statussen bijgewerkt moeten worden.</p>
    `;
  } else {
    el("importSummary").innerHTML = `
      <strong>Controle van ${escapeHtml(preview.fileName)}</strong>
      <p class="muted">Werkblad: ${escapeHtml(preview.sheetName)} · ${preview.importable.length} bruikbare ledenregels</p>
      <div class="summary-grid">
        <div class="summary-item"><strong>${counts.new}</strong><span>Nieuwe leden</span></div>
        <div class="summary-item"><strong>${counts.changed}</strong><span>Gewijzigd</span></div>
        <div class="summary-item"><strong>${counts.same}</strong><span>Ongewijzigd</span></div>
        <div class="summary-item"><strong>${counts.noDate}</strong><span>Zonder lid-datum overgeslagen</span></div>
        <div class="summary-item"><strong>${counts.beforeStart}</strong><span>Vóór 2012 uitgesloten</span></div>
        <div class="summary-item"><strong>${counts.duplicates}</strong><span>Dubbele regels overgeslagen</span></div>
        <div class="summary-item"><strong>${preview.skippedNoName.length}</strong><span>Lege regels overgeslagen</span></div>
      </div>
      <p>Bij bevestigen worden alleen nieuwe of gewijzigde regels verwerkt. Leden die ontbreken in het Excel-bestand blijven behouden. Handmatig afgemelde leden worden niet automatisch weer actief gemaakt.</p>
    `;
  }
  const previewRows = [];
  for (const item of preview.entries) {
    const tag = preview.isFullHistory
      ? '<span class="pill pill-change">Wordt opnieuw ingelezen</span>'
      : item.type === "new" ? '<span class="pill pill-new">Nieuw</span>'
      : item.type === "changed" ? `<span class="pill pill-change">Gewijzigd: ${escapeHtml(item.changedFields.join(", "))}</span>`
      : '<span class="pill pill-same">Geen wijziging</span>';
    previewRows.push(`<tr><td>${escapeHtml(item.incoming.nummer || "—")}</td><td>${escapeHtml(item.incoming.naam)}</td><td>${escapeHtml(formatDate(item.incoming.lidSinds))}</td><td>${escapeHtml(item.incoming.categorie || "—")}</td><td>${tag}</td></tr>`);
  }
  for (const item of preview.skippedNoDate) {
    previewRows.push(`<tr><td>${escapeHtml(item.nummer || "—")}</td><td>${escapeHtml(item.naam)}</td><td>Geen datum</td><td>${escapeHtml(item.categorie || "—")}</td><td><span class="pill pill-skip">Overgeslagen: nog geen lid</span></td></tr>`);
  }
  for (const item of (preview.skippedBeforeStart || [])) {
    previewRows.push(`<tr><td>${escapeHtml(item.nummer || "—")}</td><td>${escapeHtml(item.naam)}</td><td>${escapeHtml(formatDate(item.lidSinds))}</td><td>${escapeHtml(item.categorie || "—")}</td><td><span class="pill pill-skip">Uitgesloten: vóór 2012</span></td></tr>`);
  }
  for (const item of preview.duplicateRows) {
    previewRows.push(`<tr><td>${escapeHtml(item.nummer || "—")}</td><td>${escapeHtml(item.naam)}</td><td>—</td><td>—</td><td><span class="pill pill-inactive">Dubbele Excel-regel</span></td></tr>`);
  }
  el("importPreview").innerHTML = `<div class="table-wrap"><table class="preview-table"><thead><tr><th>Lidnr.</th><th>Naam</th><th>Lid per</th><th>Categorie</th><th>Controle</th></tr></thead><tbody>${previewRows.join("") || '<tr><td colspan="5">Geen ledenregels gevonden.</td></tr>'}</tbody></table></div>`;
}

el("applyImportButton").addEventListener("click", async () => {
  if (!currentPreview || !currentPreview.toWrite.length || importBusy) return;
  const preview = currentPreview;
  const freshCount = preview.toWrite.filter((item) => item.type === "new").length;
  const changedCount = preview.toWrite.filter((item) => item.type === "changed").length;
  const sameCount = preview.toWrite.filter((item) => item.type === "same").length;
  const confirmation = preview.isFullHistory
    ? `LET OP: DE BESTAANDE LEDENLIJST WORDT VERVANGEN.\n\nBestaande records die worden vervangen: ${preview.existingCount}\nNieuwe records uit Administratie HV Novitas.xlsm: ${preview.importable.length}\nOvergeslagen zonder lid-datum: ${preview.skippedNoDate.length}\n\nDit vervangt uitsluitend ledenadministratie/leden. Het dashboard en andere CMS-gegevens blijven staan. Wil je doorgaan?`
    : `De gecontroleerde import verwerken?\n\nNieuwe leden: ${freshCount}\nBijgewerkte records: ${changedCount}\nOvergeslagen zonder lid-datum: ${preview.skippedNoDate.length}\n\nLeden die niet in het bestand staan, worden niet verwijderd.`;
  if (!confirm(confirmation)) return;
  if (preview.isFullHistory) {
    const typed = prompt("Laatste controle: typ VERVANG om de bestaande ledenlijst volledig te vervangen door de historie vanaf 2012.");
    if (String(typed || "").trim().toUpperCase() !== "VERVANG") {
      showNotice("Vervanging afgebroken. Er is niets gewijzigd.", "info");
      return;
    }
  }

  importBusy = true;
  el("applyImportButton").disabled = true;
  el("previewImportButton").disabled = true;
  try {
    if (preview.isFullHistory) {
      const replacementData = {};
      const now = Date.now();
      for (const item of preview.toWrite) {
        const incoming = item.incoming;
        const memberRef = push(ledenRef);
        // Bewaar eerder handmatig ingevoerde geboortedata bij een historische herimport.
        const previousRecord = currentRecords().find((record) =>
          incoming.nummer && normalize(record.nummer) === normalize(incoming.nummer)
        ) || currentRecords().find((record) =>
          canonicalPersonKey(record.naam) === canonicalPersonKey(incoming.naam)
        );
        const previousBirthDate = previousRecord?.geboorteDatum && validISODate(previousRecord.geboorteDatum)
          ? previousRecord.geboorteDatum : "";
        const previousMembershipPeriods = Array.isArray(previousRecord?.membershipPeriods)
          ? previousRecord.membershipPeriods : null;
        replacementData[memberRef.key] = {
          nummer: incoming.nummer,
          naam: incoming.naam,
          lidSinds: incoming.lidSinds,
          categorie: incoming.categorie,
          geboorteDatum: incoming.geboorteDatum || previousBirthDate,
          ...(previousMembershipPeriods ? { membershipPeriods: previousMembershipPeriods } : {}),
          active: incoming.sourceActive,
          endDate: null,
          deactivatedManually: false,
          source: "historie",
          historicalRecord: true,
          historicalImportComplete: true,
          historicalImportedAt: now,
          createdAt: now,
          updatedAt: now,
          importedAt: now,
          updatedBy: user?.email || "CMS"
        };
      }
      if (!Object.keys(replacementData).length) {
        throw new Error("De historie bevat geen bruikbare records. De bestaande ledenlijst is niet aangepast.");
      }

      // Eén atomaire write: eerst staat de preview klaar; na VERVANG wordt alleen
      // ledenadministratie/leden volledig vervangen. Andere Firebase-paden blijven onaangeroerd.
      await set(ledenRef, replacementData);
      currentPreview = null;
      el("importSummary").hidden = true;
      el("importPreview").innerHTML = "";
      el("applyImportButton").disabled = true;
      el("importFile").value = "";
      showNotice(`Volledige ledenadministratie opnieuw opgebouwd: ${Object.keys(replacementData).length} lidmaatschapsrecords geladen. De historische grafiek is nu gebaseerd op deze bron. Controleer de actuele ledenstatussen; importeer het bestand 2026–2027 als die nog moeten worden bijgewerkt.`);
      return;
    }

    let added = 0;
    let updated = 0;
    let unchangedMarked = 0;
    const processedHistoryKeys = [];
    for (const item of preview.toWrite) {
      const incoming = item.incoming;
      if (item.type === "new") {
        const newRef = push(ledenRef);
        const now = Date.now();
        await set(newRef, {
          nummer: incoming.nummer,
          naam: incoming.naam,
          lidSinds: incoming.lidSinds,
          categorie: incoming.categorie,
          geboorteDatum: incoming.geboorteDatum || "",
          active: incoming.sourceActive,
          endDate: null,
          deactivatedManually: false,
          source: preview.isFullHistory ? "historie" : "excel",
          ...(preview.isFullHistory ? { historicalRecord: true, historicalImportComplete: false, historicalImportedAt: now } : {}),
          createdAt: now,
          updatedAt: now,
          importedAt: now,
          updatedBy: user?.email || "CMS"
        });
        added++;
        if (preview.isFullHistory) processedHistoryKeys.push(newRef.key);
      } else if (item.type === "same" && preview.isFullHistory) {
        const now = Date.now();
        await update(ref(db, `${DB_PATH}/${item.existingKey}`), {
          historicalRecord: true,
          historicalImportComplete: false,
          historicalImportedAt: now
        });
        processedHistoryKeys.push(item.existingKey);
        unchangedMarked++;
      } else {
        const existing = item.existing || {};
        const nextActive = item.preserveManualInactive ? false : incoming.sourceActive;
        const now = Date.now();
        const patch = {
          nummer: incoming.nummer,
          naam: incoming.naam,
          lidSinds: incoming.lidSinds,
          categorie: incoming.categorie,
          ...(incoming.geboorteDatum ? { geboorteDatum: incoming.geboorteDatum } : {}),
          active: nextActive,
          source: preview.isFullHistory ? "historie" : (existing.source === "cms" ? "cms+excel" : "excel"),
          updatedAt: now,
          importedAt: now,
          updatedBy: user?.email || "CMS",
          ...(preview.isFullHistory ? { historicalRecord: true, historicalImportComplete: false, historicalImportedAt: now } : {})
        };
        if (item.preserveManualInactive) {
          patch.endDate = existing.endDate || null;
          patch.deactivatedManually = true;
        } else if (nextActive) {
          patch.endDate = null;
          patch.deactivatedManually = false;
        } else {
          patch.endDate = existing.endDate || null;
          patch.deactivatedManually = Boolean(existing.deactivatedManually);
        }
        await update(ref(db, `${DB_PATH}/${item.existingKey}`), patch);
        updated++;
        if (preview.isFullHistory) processedHistoryKeys.push(item.existingKey);
      }
    }

    if (preview.isFullHistory && processedHistoryKeys.length) {
      // Pas nadat alle gegevens zijn verwerkt, wordt de volledige import als geslaagd gemarkeerd.
      // Bij een gedeeltelijke fout kan de import daardoor veilig opnieuw worden geprobeerd.
      const completionPatch = {};
      for (const key of processedHistoryKeys) completionPatch[`${key}/historicalImportComplete`] = true;
      await update(ledenRef, completionPatch);
    }

    currentPreview = null;
    el("importSummary").hidden = true;
    el("importPreview").innerHTML = "";
    el("applyImportButton").disabled = true;
    el("importFile").value = "";
    const skippedText = `${preview.skippedNoDate.length} regels zonder ‘Lid per’-datum zijn niet geïmporteerd; ${(preview.skippedBeforeStart || []).length} regels met een aanmelddatum vóór 2012 zijn uitgesloten.`;
    if (preview.isFullHistory) {
      showNotice(`Volledige historie verwerkt: ${added} nieuwe lidmaatschapsrecords toegevoegd, ${updated} bijgewerkt en ${unchangedMarked} ongewijzigde records gemarkeerd. ${skippedText} Importeer nu het actuele bestand Administratie HV Novitas 2026-2027.xlsm om actieve statussen bij te werken.`);
    } else {
      showNotice(`Import verwerkt: ${added} nieuwe leden toegevoegd en ${updated} bestaande records bijgewerkt. ${skippedText}`);
    }
  } catch (error) {
    console.error(error);
    showNotice("De import is niet volledig verwerkt. Controleer de ledenlijst voordat je opnieuw importeert; de import kan gedeeltelijk zijn opgeslagen. Bij de volledige historie kun je dezelfde historische import opnieuw proberen zolang de afronding niet is bevestigd.", "error");
  } finally {
    importBusy = false;
    el("previewImportButton").disabled = false;
    if (currentPreview) el("applyImportButton").disabled = currentPreview.toWrite.length === 0;
  }
});

el("exportButton").addEventListener("click", () => {
  const records = currentRecords().sort((a, b) => normalize(a.naam).localeCompare(normalize(b.naam), "nl"));
  const rows = [["Lidnummer", "Naam", "Lidmaatschapsperiodes", "Geboortedatum", "Categorie", "Actief", "Bron"]];
  for (const m of records) rows.push([m.nummer || "", m.naam || "", membershipPeriods(m).map((period, index) => `Periode ${index + 1}: ${period.start}${period.end ? ` t/m ${period.end}` : ""}`).join(" | "), m.geboorteDatum || "", m.categorie || "", isCurrentMember(m) ? "Ja" : "Nee", m.source || ""]);
  const csv = "\uFEFF" + rows.map((row) => row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `HV-Novitas-leden-${todayISO()}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
});
