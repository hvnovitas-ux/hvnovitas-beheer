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
        svg: `<svg viewBox="0 0 140 116" role="img" aria-label="Klassieke kerstman">
            <defs>
                <linearGradient id="santaCoat" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#b92c2d"/><stop offset=".55" stop-color="#7d171e"/><stop offset="1" stop-color="#54131a"/></linearGradient>
                <linearGradient id="santaHat" x1="0" y1="0" x2="0.8" y2="1"><stop stop-color="#e34b43"/><stop offset="1" stop-color="#8f1821"/></linearGradient>
                <linearGradient id="santaGold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff0b0"/><stop offset=".5" stop-color="#d9a64a"/><stop offset="1" stop-color="#9d6723"/></linearGradient>
                <radialGradient id="santaFace"><stop stop-color="#f8dfc7"/><stop offset="1" stop-color="#d79e7c"/></radialGradient>
            </defs>
            <ellipse cx="70" cy="107" rx="38" ry="5" fill="#6d4a36" opacity=".18"/>
            <path d="M37 108 Q39 71 52 65 L88 65 Q102 72 104 108Z" fill="url(#santaCoat)" stroke="#5b171c" stroke-width="1.5"/>
            <path d="M60 69 L70 83 L80 69 L77 108 L63 108Z" fill="#f3e7d8"/>
            <path d="M47 87 Q69 94 93 86" fill="none" stroke="#f6eee1" stroke-width="7" stroke-linecap="round"/>
            <path d="M47 87 Q69 94 93 86" fill="none" stroke="#d4c4ae" stroke-width="1.1" stroke-dasharray="2 3"/>
            <rect x="64" y="84" width="13" height="9" rx="2" fill="url(#santaGold)" stroke="#7f5524"/>
            <path d="M47 73 Q39 83 36 96 M93 73 Q101 83 104 96" fill="none" stroke="#7e1d23" stroke-width="9" stroke-linecap="round"/>
            <path d="M31 96 Q35 91 41 96 L44 103 Q38 109 31 103Z M99 96 Q105 91 109 96 L112 103 Q105 109 99 103Z" fill="#f1dfc8"/>
            <path d="M47 107 Q45 112 39 113 L29 113 Q25 109 30 106 L43 103 M97 107 Q99 112 105 113 L115 113 Q119 109 114 106 L101 103" fill="#292322"/>
            <ellipse cx="70" cy="43" rx="27" ry="28" fill="url(#santaFace)" stroke="#a86e5e" stroke-width="1"/>
            <path d="M45 43 Q44 67 70 76 Q96 68 95 43 Q90 54 83 54 Q70 64 57 54 Q50 53 45 43Z" fill="#f4eee6" stroke="#d5c9bb" stroke-width="1.2"/>
            <path d="M52 49 Q70 56 88 49 Q86 76 70 77 Q54 75 52 49Z" fill="#fffaf2"/>
            <path d="M47 31 Q42 13 61 8 Q81 2 94 19 L103 31 Q79 23 48 36Z" fill="url(#santaHat)" stroke="#6f1920" stroke-width="1"/>
            <path d="M45 32 Q71 24 98 32 L99 41 Q71 34 44 42Z" fill="#f6eee4" stroke="#d3c7b9" stroke-width="1"/>
            <circle cx="101" cy="20" r="8" fill="#fbf5eb" stroke="#d3c7b9"/>
            <path d="M59 40 Q63 37 67 40 M75 40 Q79 37 83 40" fill="none" stroke="#5b3931" stroke-width="2.2" stroke-linecap="round"/>
            <ellipse cx="70" cy="48" rx="4" ry="3" fill="#b96e5c"/>
            <path d="M64 57 Q70 61 76 57" fill="none" stroke="#955047" stroke-width="1.6" stroke-linecap="round"/>
            <path d="M53 62 Q70 71 87 62" fill="none" stroke="#ded3c7" stroke-width="2" opacity=".75"/>
            <circle cx="70" cy="96" r="2" fill="url(#santaGold)"/>
            <circle cx="70" cy="103" r="2" fill="url(#santaGold)"/>
            <path d="M17 39 L19 45 L25 47 L19 49 L17 55 L15 49 L9 47 L15 45Z" fill="#e8bd68"/>
            <circle cx="120" cy="64" r="2" fill="#e8bd68"/><circle cx="22" cy="77" r="1.5" fill="#fff"/>
        </svg>`
    },
    {
        className: "christmas-character--reindeer",
        name: "Rendier",
        svg: `<svg viewBox="0 0 150 116" role="img" aria-label="Rendier met feestelijk tuig">
            <defs>
                <linearGradient id="deerCoat" x1="0" y1="0" x2="0.8" y2="1"><stop stop-color="#c88a50"/><stop offset=".55" stop-color="#87512f"/><stop offset="1" stop-color="#58321f"/></linearGradient>
                <linearGradient id="deerGold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff0b0"/><stop offset="1" stop-color="#b77b35"/></linearGradient>
                <radialGradient id="deerNose"><stop stop-color="#ffb5a4"/><stop offset=".5" stop-color="#c52b2e"/><stop offset="1" stop-color="#761b24"/></radialGradient>
            </defs>
            <ellipse cx="75" cy="106" rx="47" ry="4" fill="#59412f" opacity=".18"/>
            <path d="M39 60 Q51 47 83 54 Q105 58 112 70 L103 87 Q78 96 48 84Z" fill="url(#deerCoat)" stroke="#58351f" stroke-width="1.2"/>
            <path d="M45 78 L42 105 L49 105 L57 83 M91 84 L91 105 L98 105 L103 80 M67 86 L65 105 L72 105 L77 87" fill="#704126" stroke="#4d2e20" stroke-width="2"/>
            <path d="M40 104 L51 104 L51 108 L39 108Z M89 104 L100 104 L100 108 L88 108Z M62 104 L73 104 L73 108 L61 108Z" fill="#28201d"/>
            <path d="M94 61 Q98 43 101 29 Q105 19 118 18 L123 24 Q111 26 110 37 L108 64Z" fill="url(#deerCoat)" stroke="#58351f" stroke-width="1"/>
            <path d="M104 28 Q92 11 95 4 M102 22 L88 14 M101 20 L106 7 M116 26 Q131 15 128 3 M122 20 L138 13 M124 17 L121 5" fill="none" stroke="#79502e" stroke-width="4" stroke-linecap="round"/>
            <path d="M95 23 Q86 18 82 25 Q87 34 98 33Z" fill="#8b5834"/>
            <path d="M116 29 Q130 23 136 32 Q134 44 120 44Z" fill="#9d673e"/>
            <path d="M104 40 Q116 34 132 42 Q137 50 129 61 Q116 70 103 58Z" fill="#b87948" stroke="#674027" stroke-width="1"/>
            <path d="M106 52 Q121 61 134 50 Q132 73 115 73 Q103 68 106 52Z" fill="#e6c6a2"/>
            <circle cx="119" cy="42" r="2.3" fill="#261b15"/><circle cx="130" cy="47" r="1.4" fill="#261b15"/>
            <circle cx="134" cy="55" r="5.2" fill="url(#deerNose)" stroke="#8c1f27" stroke-width="1"/>
            <path d="M51 59 Q74 67 103 60" fill="none" stroke="#a3212a" stroke-width="5"/>
            <path d="M55 58 Q77 65 100 59" fill="none" stroke="url(#deerGold)" stroke-width="1.5"/>
            <circle cx="77" cy="64" r="5" fill="url(#deerGold)" stroke="#805622"/>
            <path d="M36 58 Q26 49 23 41" fill="none" stroke="#704126" stroke-width="3" stroke-linecap="round"/>
            <path d="M21 39 L17 34 M21 39 L27 35" stroke="#704126" stroke-width="2" stroke-linecap="round"/>
            <path d="M18 72 L22 78 L29 78 L23 82 L25 89 L18 84 L12 89 L14 81 L8 77 L16 77Z" fill="url(#deerGold)"/>
            <circle cx="133" cy="13" r="2" fill="#f8df9b"/><circle cx="27" cy="20" r="2" fill="#fff"/>
        </svg>`
    },
    {
        className: "christmas-character--snowman",
        name: "Sneeuwpop",
        svg: `<svg viewBox="0 0 140 116" role="img" aria-label="Sneeuwpop met winterse accessoires">
            <defs>
                <radialGradient id="snowBody" cx=".35" cy=".2" r=".9"><stop stop-color="#fff"/><stop offset=".7" stop-color="#edf3f6"/><stop offset="1" stop-color="#b9c9d2"/></radialGradient>
                <linearGradient id="snowScarf" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e78b28"/><stop offset=".55" stop-color="#b94922"/><stop offset="1" stop-color="#772c24"/></linearGradient>
                <linearGradient id="snowHat" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#303a3b"/><stop offset="1" stop-color="#11191c"/></linearGradient>
            </defs>
            <ellipse cx="70" cy="108" rx="42" ry="4.5" fill="#52616a" opacity=".15"/>
            <path d="M37 70 Q19 62 12 50 M103 70 Q121 62 128 50" fill="none" stroke="#78502f" stroke-width="4" stroke-linecap="round"/>
            <path d="M15 52 L7 45 M15 52 L9 59 M125 52 L133 45 M125 52 L131 59" fill="none" stroke="#78502f" stroke-width="2.4" stroke-linecap="round"/>
            <circle cx="70" cy="78" r="31" fill="url(#snowBody)" stroke="#b8cbd5" stroke-width="1.3"/>
            <circle cx="70" cy="38" r="23" fill="url(#snowBody)" stroke="#b8cbd5" stroke-width="1.3"/>
            <path d="M47 31 Q48 11 70 10 Q91 10 94 31 L87 34 Q72 27 52 35Z" fill="url(#snowHat)" stroke="#0f1719"/>
            <path d="M48 30 Q70 24 93 30 L94 39 Q70 34 47 39Z" fill="#242d30"/>
            <path d="M49 32 Q70 26 92 32" fill="none" stroke="#d6a64f" stroke-width="2"/>
            <path d="M57 37 L61 35 M78 35 L82 37" stroke="#303a3b" stroke-width="2.5" stroke-linecap="round"/>
            <circle cx="60" cy="40" r="2.2" fill="#24333a"/><circle cx="80" cy="40" r="2.2" fill="#24333a"/>
            <path d="M70 45 L85 50 L70 54Z" fill="#d77b29" stroke="#a9551d" stroke-width=".8"/>
            <path d="M63 57 Q70 63 77 57" fill="none" stroke="#5e6870" stroke-width="1.6" stroke-linecap="round"/>
            <path d="M48 58 Q70 68 92 57 L89 69 Q70 78 51 68Z" fill="url(#snowScarf)" stroke="#812e24" stroke-width="1"/>
            <path d="M84 65 L93 87 L85 94 L77 68Z" fill="url(#snowScarf)" stroke="#812e24" stroke-width="1"/>
            <path d="M83 88 L94 89 L91 94 L80 94Z" fill="#e9b55e"/>
            <circle cx="70" cy="77" r="2.5" fill="#354148"/><circle cx="70" cy="89" r="2.5" fill="#354148"/>
            <path d="M46 81 Q41 88 47 93" fill="none" stroke="#fff" stroke-width="2" opacity=".8"/>
            <path d="M107 20 L109 26 L115 28 L109 30 L107 36 L105 30 L99 28 L105 26Z" fill="#d5a34d"/>
            <circle cx="29" cy="22" r="2" fill="#fff"/><circle cx="112" cy="102" r="1.8" fill="#fff"/>
        </svg>`
    },
    {
        className: "christmas-character--nutcracker",
        name: "Notenkraker",
        svg: `<svg viewBox="0 0 120 116" role="img" aria-label="Klassieke notenkraker">
            <defs>
                <linearGradient id="nutRed" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#c83b32"/><stop offset=".6" stop-color="#8e2027"/><stop offset="1" stop-color="#591922"/></linearGradient>
                <linearGradient id="nutGold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff0b6"/><stop offset=".5" stop-color="#d5a34c"/><stop offset="1" stop-color="#86521f"/></linearGradient>
                <linearGradient id="nutBlue" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#2f4148"/><stop offset="1" stop-color="#172328"/></linearGradient>
            </defs>
            <ellipse cx="60" cy="108" rx="29" ry="4" fill="#4a3730" opacity=".18"/>
            <path d="M38 43 L82 43 L88 91 Q60 104 32 91Z" fill="url(#nutRed)" stroke="#501820" stroke-width="1.4"/>
            <path d="M50 46 L60 55 L70 46 L74 96 L46 96Z" fill="url(#nutGold)"/>
            <path d="M34 61 L20 85 L29 91 L45 70 M86 61 L100 85 L91 91 L75 70" fill="none" stroke="#8c252b" stroke-width="9" stroke-linecap="round"/>
            <path d="M17 84 L25 91 M103 84 L95 91" stroke="url(#nutGold)" stroke-width="7" stroke-linecap="round"/>
            <path d="M43 92 L39 107 L53 107 L60 97 L67 107 L81 107 L77 92" fill="url(#nutBlue)" stroke="#111a1d" stroke-width="1.3"/>
            <path d="M39 106 L54 106 M66 106 L81 106" stroke="url(#nutGold)" stroke-width="3"/>
            <rect x="44" y="14" width="32" height="11" rx="2" fill="#172024"/>
            <path d="M48 15 L50 4 L70 4 L73 15Z" fill="url(#nutRed)" stroke="#5a1b22" stroke-width="1"/>
            <path d="M43 24 Q60 19 77 24 L80 31 Q60 27 40 31Z" fill="url(#nutGold)" stroke="#80531f" stroke-width="1"/>
            <circle cx="60" cy="39" r="22" fill="#e1ae83" stroke="#8b604a" stroke-width="1"/>
            <path d="M40 36 Q41 18 60 17 Q79 18 80 36 L74 31 Q62 35 46 31Z" fill="#3c2420"/>
            <circle cx="52" cy="39" r="2" fill="#202020"/><circle cx="68" cy="39" r="2" fill="#202020"/>
            <path d="M57 43 L63 43 L60 48Z" fill="#9b5b43"/>
            <path d="M46 48 Q60 52 74 48 L71 56 Q60 61 49 56Z" fill="#f1e4ce"/>
            <path d="M48 50 L72 50 L70 60 L50 60Z" fill="#f2e9db"/>
            <path d="M52 54 L68 54 M54 57 L66 57" stroke="#78503b" stroke-width="1.4"/>
            <path d="M43 63 L77 63" stroke="url(#nutGold)" stroke-width="2"/>
            <circle cx="60" cy="71" r="2.3" fill="url(#nutGold)"/><circle cx="60" cy="81" r="2.3" fill="url(#nutGold)"/>
            <path d="M13 35 L15 41 L21 43 L15 45 L13 51 L11 45 L5 43 L11 41Z" fill="url(#nutGold)"/>
            <circle cx="103" cy="28" r="2" fill="#fff"/>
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

    // Alleen de kerstman is interactief: bij een klik klinkt Jingle Bells.
    if (figure.className === "christmas-character--santa") {
        return `<button type="button"
            class="christmas-character ${figure.className}"
            data-christmas-song="jingle-bells"
            aria-label="Speel Jingle Bells af"
            title="Klik voor Jingle Bells">
            ${figure.svg}
        </button>`;
    }

    return `<div class="christmas-character ${figure.className}" aria-label="${figure.name}">
        ${figure.svg}
    </div>`;
}

const JINGLE_BELLS_URL = "https://sheetsound.com/media/music/jingle-bells-festive.mp3?v=1371abe9fea9";
let jingleBellsAudio = null;
let jingleBellsStopTimer = null;

function playJingleBells(button) {
    if (!christmasDecorationsEnabled) return;

    if (!jingleBellsAudio) {
        jingleBellsAudio = new Audio(JINGLE_BELLS_URL);
        jingleBellsAudio.preload = "auto";
        jingleBellsAudio.volume = 0.72;
    }

    if (jingleBellsStopTimer) {
        window.clearTimeout(jingleBellsStopTimer);
        jingleBellsStopTimer = null;
    }

    jingleBellsAudio.pause();
    button.classList.add("is-playing");

    // De opname vermeldt het refrein vanaf 0:32. Start daar, zodat Jingle Bells meteen herkenbaar is.
    try {
        if (jingleBellsAudio.readyState >= 1) {
            jingleBellsAudio.currentTime = 32;
        } else {
            jingleBellsAudio.addEventListener("loadedmetadata", () => {
                if (christmasDecorationsEnabled) jingleBellsAudio.currentTime = 32;
            }, { once: true });
        }
    } catch (error) {
        console.info("Het refrein start vanaf het eerst beschikbare punt.", error);
    }

    const playRequest = jingleBellsAudio.play();
    if (playRequest && typeof playRequest.then === "function") {
        playRequest.then(() => {
            jingleBellsStopTimer = window.setTimeout(() => {
                jingleBellsAudio.pause();
                button.classList.remove("is-playing");
                jingleBellsStopTimer = null;
            }, 20000);
        }).catch(error => {
            button.classList.remove("is-playing");
            console.error("Jingle Bells kon niet worden afgespeeld:", error);
        });
    }
}

track.addEventListener("click", event => {
    const button = event.target.closest("button[data-christmas-song='jingle-bells']");
    if (!button || !christmasDecorationsEnabled) return;
    playJingleBells(button);
});

function buildSponsorItems() {
    const decorationsAfter = new Map();

    if (christmasDecorationsEnabled && sponsorList.length) {
        const figureCount = Math.min(4, Math.max(1, Math.floor(sponsorList.length / 2)));
        for (let figure = 0; figure < figureCount; figure++) {
            const sponsorIndex = Math.min(
                sponsorList.length - 1,
                Math.max(0, Math.floor(((figure + 0.5) * sponsorList.length) / figureCount))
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

    // Geef de homepage dezelfde instelling door voor sneeuw op de zwarte achtergrond.
    if (window.parent && window.parent !== window) {
        window.parent.postMessage({
            type: "hvnovitas-sponsor-holiday",
            enabled
        }, "*");
    }

    if (enabled !== christmasDecorationsEnabled) {
        christmasDecorationsEnabled = enabled;

        if (!enabled && jingleBellsAudio) {
            jingleBellsAudio.pause();
            jingleBellsAudio.currentTime = 0;
            if (jingleBellsStopTimer) {
                window.clearTimeout(jingleBellsStopTimer);
                jingleBellsStopTimer = null;
            }
        }

        renderSlider();
    }
}, error => {
    console.error("Instelling feestdagenversiering kon niet worden geladen:", error);
});

window.addEventListener("DOMContentLoaded", loadSponsors);
