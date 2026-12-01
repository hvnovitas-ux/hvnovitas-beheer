import { db } from "./firebase.js";
import { ref, onValue } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-database.js";

const container = document.getElementById("highlightsContainer");

let newsData = {};
let selectedHighlight = null;

console.log("🏆 Highlights view geladen");

function slugify(value = "") {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 85) || "novitas-verhaal";
}

function findRelatedNews(highlight) {
  if (
    highlight?.sourceNewsId &&
    newsData[highlight.sourceNewsId]?.title &&
    String(newsData[highlight.sourceNewsId]?.text || "").trim()
  ) {
    return {
      id: highlight.sourceNewsId,
      item: newsData[highlight.sourceNewsId]
    };
  }

  // Older copied highlights have no sourceNewsId. Use the same exact
  // fallback comparison as the CMS to recognize those duplicates.
  if (Number(highlight?.created) > 0) {
    const match = Object.entries(newsData).find(([, news]) =>
      Number(news?.created) === Number(highlight.created) &&
      String(news?.title || "") === String(highlight?.title || "") &&
      String(news?.text || "") === String(highlight?.text || "") &&
      String(news?.imageUrl || "") === String(highlight?.imageUrl || "")
    );

    if (match) return { id: match[0], item: match[1] };
  }

  return null;
}

function articleUrlForHighlight(highlight) {
  const relatedNews = findRelatedNews(highlight);
  const collection = relatedNews ? "nieuws" : "highlights";
  const recordId = relatedNews ? relatedNews.id : highlight.id;
  const title = relatedNews ? relatedNews.item.title : highlight.title;
  const safeId = String(recordId || "").replace(/[^A-Za-z0-9_-]/g, "");
  return "https://www.hvnovitas.nl/" + collection + "/" + slugify(title) + "-" + safeId + ".html";
}

function renderHighlight(highlight) {
  if (!container || !highlight) return;

  const imageHtml = highlight.imageUrl
    ? `
      <div class="highlight-image-wrap">
        <img
          class="highlight-image"
          src="${escapeHTML(highlight.imageUrl)}"
          alt="${escapeHTML(highlight.title || "HV Novitas highlight")}"
          loading="eager"
        >
      </div>
    `
    : "";

  const articleUrl = articleUrlForHighlight(highlight);

  container.innerHTML = `
    <article class="highlight-card">
      ${imageHtml}
      <div class="highlight-content">
        <div class="date">${escapeHTML(highlight.date || "")}</div>
        <h1>${escapeHTML(highlight.title || "")}</h1>
        <p>${escapeHTML(highlight.text || "")}</p>
        <a href="${articleUrl}" target="_blank" rel="noopener noreferrer"
           style="display:inline-block;margin-top:8px;color:#b84b00;font-weight:700;text-decoration:none;">
          Lees het volledige verhaal
        </a>
      </div>
    </article>
  `;
}

if (!container) {
  console.error("❌ highlightsContainer niet gevonden");
} else {
  onValue(
    ref(db, "news"),
    (snapshot) => {
      newsData = snapshot.val() || {};
      // Re-render when Firebase news arrives so a copied highlight always
      // points to the one canonical news article page.
      if (selectedHighlight) renderHighlight(selectedHighlight);
    },
    (error) => console.error("❌ Nieuws kon niet worden geladen voor highlight-links:", error)
  );

  onValue(
    ref(db, "highlights"),
    (snapshot) => {
      const data = snapshot.val() || {};
      const now = new Date();
      const todayNumber = (now.getMonth() + 1) * 100 + now.getDate();

      const items = Object.entries(data)
        .filter((entry) => entry[1] && entry[1].date)
        .map(([id, value]) => {
          const parts = String(value.date).split("-");
          const month = Number(parts[1]);
          const day = Number(parts[2]);

          return {
            ...value,
            id,
            month,
            day,
            calendarNumber: month * 100 + day
          };
        })
        .filter((item) =>
          Number.isInteger(item.month) &&
          Number.isInteger(item.day) &&
          item.month >= 1 &&
          item.month <= 12 &&
          item.day >= 1 &&
          item.day <= 31
        );

      if (items.length === 0) {
        selectedHighlight = null;
        container.innerHTML = `
          <div class="empty-title">Er zijn geen highlights</div>
          <div class="empty-sub">Voeg een highlight toe via het CMS.</div>
        `;
        return;
      }

      let upcoming = items
        .filter((item) => item.calendarNumber >= todayNumber)
        .sort(compareHighlights);

      if (upcoming.length === 0) {
        upcoming = [...items].sort(compareHighlights);
      }

      selectedHighlight = upcoming[0];
      renderHighlight(selectedHighlight);
    },
    (error) => {
      console.error("❌ Firebase fout bij highlights:", error);
      container.innerHTML = `
        <div class="empty-title">Highlights konden niet worden geladen.</div>
        <div class="empty-sub">Probeer de pagina opnieuw te laden.</div>
      `;
    }
  );
}

function compareHighlights(a, b) {
  if (a.calendarNumber !== b.calendarNumber) {
    return a.calendarNumber - b.calendarNumber;
  }
  return Number(b.created || 0) - Number(a.created || 0);
}

function escapeHTML(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
