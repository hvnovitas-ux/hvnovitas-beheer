import { db } from "./firebase.js";
import { ref, get, onValue } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-database.js";

console.log("Sponsor slider geladen");

const track = document.getElementById("sponsorTrack");
let position = 0;
const speed = 0.5;
let animationId = null;
let sponsorList = [];
let christmasDecorationsEnabled = false;

function escapeHtml(value = "") {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

const CHRISTMAS_FIGURES = [
    {
        className: "christmas-character--santa",
        name: "Kerstman",
        svg: `<svg viewBox="0 0 120 100" role="img" aria-label="Kerstman">
            <path d="M25 92 Q25 55 60 54 Q95 55 95 92Z" fill="#d9272e"/>
            <path d="M25 83 Q60 72 95 83 L95 92 L25 92Z" fill="#fff"/>
            <circle cx="60" cy="39" r="25" fill="#f3c6a5"/>
            <path d="M36 36 Q34 12 62 8 Q82 9 87 30 L72 25 L61 14 L51 29Z" fill="#d9272e"/>
            <path d="M35 32 Q61 22 86 31 L87 39 Q61 31 34 40Z" fill="#fff"/>
            <circle cx="85" cy="11" r="8" fill="#fff"/>
            <path d="M38 43 Q60 53 82 43 Q82 71 60 72 Q39 68 38 43Z" fill="#fff"/>
            <circle cx="51" cy="37" r="2.6" fill="#272727"/>
            <circle cx="69" cy="37" r="2.6" fill="#272727"/>
            <path d="M54 48 Q60 53 66 48" stroke="#a94d45" stroke-width="2.3" fill="none" stroke-linecap="round"/>
            <path d="M48 89 L48 78 L72 78 L72 89" fill="#222"/>
            <rect x="56" y="77" width="9" height="10" rx="1" fill="#f5c542"/>
        </svg>`
    },
    {
        className: "christmas-character--reindeer",
        name: "Rendier",
        svg: `<svg viewBox="0 0 120 100" role="img" aria-label="Rendier">
            <path d="M44 31 Q25 23 25 8 M31 20 L15 12 M32 20 L18 29 M76 31 Q95 23 95 8 M89 20 L105 12 M88 20 L102 29" stroke="#80512f" stroke-width="6" fill="none" stroke-linecap="round"/>
            <ellipse cx="60" cy="54" rx="31" ry="33" fill="#a96b3d"/>
            <ellipse cx="27" cy="54" rx="10" ry="15" fill="#a96b3d"/>
            <ellipse cx="93" cy="54" rx="10" ry="15" fill="#a96b3d"/>
            <ellipse cx="60" cy="68" rx="20" ry="14" fill="#f0d7b8"/>
            <circle cx="48" cy="49" r="3" fill="#241b17"/>
            <circle cx="72" cy="49" r="3" fill="#241b17"/>
            <circle cx="60" cy="65" r="7" fill="#d62828"/>
            <path d="M51 78 Q60 84 69 78" stroke="#68412c" stroke-width="2" fill="none" stroke-linecap="round"/>
            <path d="M35 26 Q43 14 54 22" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>
            <path d="M67 22 Q78 14 85 26" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>
        </svg>`
    },
    {
        className: "christmas-character--snowman",
        name: "Sneeuwpop",
        svg: `<svg viewBox="0 0 120 100" role="img" aria-label="Sneeuwpop">
            <circle cx="60" cy="69" r="26" fill="#f7fbff" stroke="#c6d9e7" stroke-width="2"/>
            <circle cx="60" cy="34" r="21" fill="#f7fbff" stroke="#c6d9e7" stroke-width="2"/>
            <path d="M39 22 L41 8 L79 8 L82 24Z" fill="#202020"/>
            <path d="M37 24 L84 24" stroke="#ed6a00" stroke-width="6" stroke-linecap="round"/>
            <circle cx="52" cy="32" r="2.5" fill="#25313c"/>
            <circle cx="68" cy="32" r="2.5" fill="#25313c"/>
            <path d="M60 38 L76 42 L60 45Z" fill="#ed8a24"/>
            <path d="M51 49 Q60 54 69 49" stroke="#26313b" stroke-width="2" fill="none" stroke-linecap="round"/>
            <path d="M40 57 Q60 66 80 57 L78 66 Q60 75 42 66Z" fill="#d52d2d"/>
            <circle cx="60" cy="68" r="2.5" fill="#333"/>
            <circle cx="60" cy="80" r="2.5" fill="#333"/>
        </svg>`
    },
    {
        className: "christmas-character--elf",
        name: "Kerstelf",
        svg: `<svg viewBox="0 0 120 100" role="img" aria-label="Kerstelf">
            <path d="M31 38 L14 29 Q13 48 34 54 M89 38 L106 29 Q107 48 86 54" fill="#e9b38f"/>
            <path d="M27 86 Q31 54 60 55 Q89 54 93 86Z" fill="#19834d"/>
            <path d="M36 29 Q35 5 75 8 Q91 14 84 34 L68 25 L52 31Z" fill="#16814a"/>
            <path d="M36 30 Q59 23 85 31 L83 38 Q59 32 36 38Z" fill="#f4d45c"/>
            <circle cx="60" cy="39" r="23" fill="#f1c49f"/>
            <path d="M38 33 Q60 25 82 34" stroke="#fff" stroke-width="5" fill="none"/>
            <circle cx="52" cy="39" r="2.5" fill="#222"/>
            <circle cx="68" cy="39" r="2.5" fill="#222"/>
            <path d="M53 49 Q60 55 67 49" stroke="#a45146" stroke-width="2" fill="none" stroke-linecap="round"/>
            <path d="M47 57 L60 69 L73 57" fill="#fff"/>
            <path d="M54 68 L60 75 L66 68" fill="#d9272e"/>
        </svg>`
    }
];

function renderSponsor(sponsor) {
    return `
        <div class="sponsor">
            ${
                sponsor.website
                    ? `<a href="${escapeHtml(sponsor.website)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(sponsor.name)}">
                            <img src="${escapeHtml(sponsor.imageUrl)}" alt="${escapeHtml(sponsor.name)}">
                       </a>`
                    : `<img src="${escapeHtml(sponsor.imageUrl)}" alt="${escapeHtml(sponsor.name)}">`
            }
        </div>
    `;
}

function renderChristmasCharacter(index) {
    const figure = CHRISTMAS_FIGURES[index % CHRISTMAS_FIGURES.length];
    return `<div class="christmas-character ${figure.className}" aria-label="${figure.name}">
        ${figure.svg}
    </div>`;
}

function buildSponsorItems() {
    const decorationsAfter = new Map();

    if (christmasDecorationsEnabled && sponsorList.length) {
        const figureCount = Math.min(4, Math.max(1, Math.floor(sponsorList.length / 2)));
        for (let figure = 0; figure < figureCount; figure++) {
            const sponsorIndex = Math.min(
                sponsorList.length - 1,
                Math.max(0, Math.round(((figure + 1) * sponsorList.length) / (figureCount + 1)) - 1)
            );
            decorationsAfter.set(sponsorIndex, figure);
        }
    }

    return sponsorList.map((sponsor, index) => {
        const figureIndex = decorationsAfter.get(index);
        return renderSponsor(sponsor) + (figureIndex !== undefined ? renderChristmasCharacter(figureIndex) : "");
    }).join("");
}

function renderSlider() {
    if (!track) return;

    if (!sponsorList.length) {
        track.innerHTML = '<p class="empty">Geen sponsors</p>';
        return;
    }

    const items = buildSponsorItems();
    track.innerHTML = items + items;
    position = 0;
    startSlider();
}

async function loadSponsors() {
    try {
        const snap = await get(ref(db, "sponsors"));
        const data = snap.val() || {};

        sponsorList = Object.entries(data)
            .map(([id, sponsor]) => ({
                id,
                imageUrl: sponsor?.imageUrl || sponsor?.image || "",
                website: sponsor?.website || "",
                name: sponsor?.name || "Sponsor",
                active: sponsor?.active !== false
            }))
            .filter(sponsor => sponsor.active && sponsor.imageUrl);

        renderSlider();
    } catch (error) {
        console.error("Sponsors laden mislukt:", error);
        if (track) track.innerHTML = '<p class="empty">Sponsors konden niet worden geladen.</p>';
    }
}

function startSlider() {
    if (animationId !== null) cancelAnimationFrame(animationId);

    function animate() {
        position -= speed;
        track.style.transform = `translate3d(${position}px, 0, 0)`;

        const halfWidth = track.scrollWidth / 2;
        if (halfWidth > 0 && Math.abs(position) >= halfWidth) {
            position = 0;
        }

        animationId = requestAnimationFrame(animate);
    }

    animationId = requestAnimationFrame(animate);
}

onValue(ref(db, "sponsors/_displaySettings/christmasDecorations"), snapshot => {
    const enabled = snapshot.val() === true;
    if (enabled !== christmasDecorationsEnabled) {
        christmasDecorationsEnabled = enabled;
        renderSlider();
    }
}, error => {
    console.error("Instelling feestdagenversiering kon niet worden geladen:", error);
});

window.addEventListener("DOMContentLoaded", loadSponsors);
