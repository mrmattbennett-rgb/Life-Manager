/* ==========================================================================
   LifeLockIn — Moon-Climb Core Engine, Task Lifecycle, Rewards & Views
   ========================================================================== */

let moonTab = 'indulgences';
let lastUndoAction = null;
let celebrationTimer = null;
let boostAnimActive = false;
let rewardBoxTimer = null;
const expandedDoneIds = new Set();
let doneOrbsExpanded = false;
let landingReplayKey = 0;
const MAX_AURA_EASTER_EGGS = [
  { id: 'dance', badge: '🕺 Lunar Groove Emote!' },
  { id: 'abduct', badge: '🛸 Aliens Zapped You Away!' },
  { id: 'explode', badge: '💥 Moon Kaboom!' },
  { id: 'jetloop', badge: '🚀 Turbo Zero-G Backflip!' }
];
let easterEggMode = null;
let easterEggIdx = -1;
let tomorrowDrawerOpen = false;
let selectedTaskId = null;
let propelling = false;
let propelTimer = null;
let prevDisplayPct = null;

function renderRealisticMoonSvg(pct) {
  return `
    <svg class="realistic-moon-svg" viewBox="0 0 180 180" aria-hidden="true">
      <defs>
        <radialGradient id="moonHaloGrad" cx="50%" cy="50%" r="50%">
          <stop offset="45%" stop-color="rgba(232,240,224,0.34)"/>
          <stop offset="78%" stop-color="rgba(204,255,0,0.12)"/>
          <stop offset="100%" stop-color="rgba(204,255,0,0)"/>
        </radialGradient>
        <radialGradient id="moonSphereGrad" cx="38%" cy="35%" r="68%">
          <stop offset="0%" stop-color="#FAFBF7"/>
          <stop offset="48%" stop-color="#E2E5DC"/>
          <stop offset="82%" stop-color="#B9C0B5"/>
          <stop offset="100%" stop-color="#878F85"/>
        </radialGradient>
        <clipPath id="moonDiskClip">
          <circle cx="90" cy="90" r="60"/>
        </clipPath>
      </defs>
      <circle cx="90" cy="90" r="84" fill="url(#moonHaloGrad)"/>
      <circle cx="90" cy="90" r="60" fill="url(#moonSphereGrad)" stroke="rgba(255,255,255,0.45)" stroke-width="1.2"/>
      <g clip-path="url(#moonDiskClip)">
        <!-- Lunar Maria (realistic basaltic plains) -->
        <ellipse cx="64" cy="64" rx="22" ry="17" transform="rotate(-18 64 64)" fill="rgba(96,104,98,0.28)"/>
        <ellipse cx="103" cy="66" rx="16" ry="14" transform="rotate(14 103 66)" fill="rgba(88,96,92,0.25)"/>
        <ellipse cx="116" cy="84" rx="13" ry="11" fill="rgba(92,100,95,0.24)"/>
        <ellipse cx="52" cy="92" rx="18" ry="22" transform="rotate(12 52 92)" fill="rgba(85,93,88,0.26)"/>
        <circle cx="131" cy="70" r="7.5" fill="rgba(82,88,84,0.28)"/>
        <!-- Rimmed Craters & Rays -->
        <g opacity="0.55">
          <circle cx="84" cy="126" r="6" fill="rgba(250,252,245,0.42)" stroke="rgba(105,112,105,0.45)" stroke-width="1"/>
          <path d="M84 126 L68 144 M84 126 L102 142 M84 126 L78 106 M84 126 L98 112" stroke="rgba(255,255,255,0.28)" stroke-width="1"/>
          <circle cx="62" cy="84" r="5.5" fill="rgba(210,214,206,0.5)" stroke="rgba(90,96,90,0.45)" stroke-width="1.1"/>
          <circle cx="108" cy="108" r="8" fill="rgba(195,200,192,0.4)" stroke="rgba(92,98,92,0.4)" stroke-width="1"/>
          <circle cx="78" cy="52" r="3.5" fill="rgba(180,185,178,0.42)" stroke="rgba(85,90,86,0.4)" stroke-width="0.8"/>
          <circle cx="120" cy="56" r="3" fill="rgba(245,248,242,0.35)" stroke="rgba(95,100,96,0.35)" stroke-width="0.7"/>
          <circle cx="48" cy="112" r="4" fill="rgba(185,190,182,0.38)" stroke="rgba(88,92,88,0.38)" stroke-width="0.8"/>
        </g>
      </g>
    </svg>`;
}

function renderAstronautSvg(isPropelling) {
  return `
    <svg class="astronaut-svg" viewBox="0 0 120 154" aria-hidden="true">
      <defs>
        <linearGradient id="astroSuitGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="100%" stop-color="#CBD5E1"/>
        </linearGradient>
        <radialGradient id="visorGrad" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#334155"/>
          <stop offset="55%" stop-color="#1E293B"/>
          <stop offset="100%" stop-color="#090D16"/>
        </radialGradient>
        <linearGradient id="flameOuterGrad" x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stop-color="#CCFF00"/>
          <stop offset="45%" stop-color="#F59E0B"/>
          <stop offset="100%" stop-color="rgba(239,68,68,0)"/>
        </linearGradient>
        <linearGradient id="flameCoreGrad" x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="55%" stop-color="#CCFF00"/>
          <stop offset="100%" stop-color="rgba(204,255,0,0)"/>
        </linearGradient>
      </defs>

      <!-- Twin Rocket Pack Thrusters -->
      <rect x="26" y="48" width="14" height="44" rx="5" fill="#475569" stroke="#94A3B8" stroke-width="1.5"/>
      <rect x="80" y="48" width="14" height="44" rx="5" fill="#475569" stroke="#94A3B8" stroke-width="1.5"/>
      <polygon points="28,92 38,92 41,100 25,100" fill="#1E293B" stroke="#94A3B8" stroke-width="1.2"/>
      <polygon points="82,92 92,92 95,100 79,100" fill="#1E293B" stroke="#94A3B8" stroke-width="1.2"/>

      <!-- Rocket Propulsion Plumes -->
      <g class="astro-flames">
        <path d="M25,100 Q33,144 33,148 Q33,144 41,100 Z" fill="url(#flameOuterGrad)"/>
        <path d="M29,100 Q33,128 33,132 Q33,128 37,100 Z" fill="url(#flameCoreGrad)"/>
        <path d="M79,100 Q87,144 87,148 Q87,144 95,100 Z" fill="url(#flameOuterGrad)"/>
        <path d="M83,100 Q87,128 87,132 Q87,128 91,100 Z" fill="url(#flameCoreGrad)"/>
        ${isPropelling ? `
          <circle cx="33" cy="140" r="2.2" fill="#CCFF00"/>
          <circle cx="87" cy="142" r="2.2" fill="#CCFF00"/>
          <circle cx="60" cy="134" r="1.8" fill="#FFFFFF" opacity="0.8"/>
        ` : ''}
      </g>

      <!-- Arms & Gloves Raised in Ascent -->
      <path d="M38 56 C27 60 22 72 24 82" fill="none" stroke="url(#astroSuitGrad)" stroke-width="10" stroke-linecap="round"/>
      <path d="M82 56 C93 60 98 72 96 82" fill="none" stroke="url(#astroSuitGrad)" stroke-width="10" stroke-linecap="round"/>
      <circle cx="24" cy="83" r="5" fill="#CCFF00" stroke="#121417" stroke-width="1.5"/>
      <circle cx="96" cy="83" r="5" fill="#CCFF00" stroke="#121417" stroke-width="1.5"/>

      <!-- Boots & Legs -->
      <rect x="43" y="88" width="13" height="24" rx="5" fill="url(#astroSuitGrad)" stroke="#475569" stroke-width="1.4"/>
      <rect x="64" y="88" width="13" height="24" rx="5" fill="url(#astroSuitGrad)" stroke="#475569" stroke-width="1.4"/>
      <rect x="41" y="108" width="16" height="8" rx="4" fill="#1E293B" stroke="#CCFF00" stroke-width="1.3"/>
      <rect x="63" y="108" width="16" height="8" rx="4" fill="#1E293B" stroke="#CCFF00" stroke-width="1.3"/>

      <!-- Torso & Chest Control Module -->
      <rect x="38" y="48" width="44" height="44" rx="12" fill="url(#astroSuitGrad)" stroke="#64748B" stroke-width="1.5"/>
      <rect x="48" y="59" width="24" height="16" rx="4" fill="#121417" stroke="#CCFF00" stroke-width="1.5"/>
      <circle cx="55" cy="67" r="2.5" fill="#22C55E"/>
      <rect x="61" y="65" width="7" height="4" rx="1.5" fill="#CCFF00"/>

      <!-- Helmet & Reflective Visor -->
      <circle cx="60" cy="30" r="22" fill="url(#astroSuitGrad)" stroke="#CCFF00" stroke-width="2"/>
      <ellipse cx="60" cy="30" rx="15" ry="12" fill="url(#visorGrad)" stroke="#94A3B8" stroke-width="1.2"/>
      <path d="M51 24 C55 21 63 21 67 24" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="2" stroke-linecap="round"/>
      <circle cx="68" cy="27" r="1.5" fill="#CCFF00"/>
    </svg>`;
}

function getAscentAtmosphere(pct) {
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  const stops = [
    { at: 0, label: 'Ground Level', top: [22, 60, 107], mid: [43, 106, 163], bot: [105, 169, 212], star: 0 },
    { at: 14, label: 'Low Sky', top: [18, 51, 99], mid: [36, 91, 150], bot: [83, 146, 196], star: 0.04 },
    { at: 28, label: 'Mountain Peaks', top: [14, 41, 84], mid: [29, 75, 134], bot: [66, 126, 180], star: 0.14 },
    { at: 40, label: 'Cloud Deck', top: [10, 31, 68], mid: [21, 58, 110], bot: [46, 96, 150], star: 0.30 },
    { at: 53, label: 'Stratosphere', top: [6, 19, 43], mid: [14, 41, 84], bot: [27, 68, 122], star: 0.56 },
    { at: 68, label: 'Low Earth Orbit', top: [3, 8, 20], mid: [7, 20, 41], bot: [14, 37, 71], star: 0.84 },
    { at: 84, label: 'Lunar Approach', top: [2, 4, 10], mid: [5, 10, 20], bot: [10, 19, 36], star: 0.96 },
    { at: 100, label: 'Lunar Approach', top: [2, 4, 10], mid: [5, 10, 20], bot: [10, 19, 36], star: 1 }
  ];
  let a = stops[0];
  let b = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i++) {
    if (p >= stops[i].at && p <= stops[i + 1].at) {
      a = stops[i];
      b = stops[i + 1];
      break;
    }
  }
  const span = Math.max(1, b.at - a.at);
  const t = Math.max(0, Math.min(1, (p - a.at) / span));
  const mix = (c1, c2) => c1.map((v, idx) => Math.round(v + (c2[idx] - v) * t));
  const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;
  const zoneIdx = stops.reduce((best, s, idx) => (p >= s.at ? idx : best), 0);
  return {
    label: stops[zoneIdx].label,
    skyGradient: `linear-gradient(180deg, ${rgb(mix(a.top, b.top))} 0%, ${rgb(mix(a.mid, b.mid))} 54%, ${rgb(mix(a.bot, b.bot))} 100%)`,
    starOpacity: +(a.star + (b.star - a.star) * t).toFixed(2)
  };
}

function strictBandAlpha(pct, start, end) {
  const p = Math.round(Number(pct) || 0);
  if (p < start || p > end) return 0;
  if (p === start || p === end) return 0.85;
  return 1;
}

function renderRealisticEarthSvg(pct) {
  const pctNum = Math.max(0, Math.min(100, Number(pct) || 0));
  const p = pctNum / 100;
  const R = 38 + 980 * Math.pow(1 - p, 2.75);
  const topY = 142 + 10 * Math.sin(p * Math.PI) - 10 * Math.pow(p, 2);
  const cy = topY + R;
  const s = R / 100;
  const atmoAlpha = +(0.35 + 0.6 * Math.min(1, p * 1.4)).toFixed(3);
  const terrainAlpha = strictBandAlpha(pctNum, 0, 13);
  const bldgAlpha = strictBandAlpha(pctNum, 0, 13);
  const groundDrop = +(Math.min(1, pctNum / 14) * 38).toFixed(1);

  return `
    <svg class="ascent-earth-svg" viewBox="0 0 600 220" preserveAspectRatio="xMidYMax slice" data-earth-radius="${R.toFixed(1)}" data-earth-top="${topY.toFixed(1)}" aria-hidden="true">
      <defs>
        <radialGradient id="earthAtmoGlow" cx="50%" cy="46%" r="54%">
          <stop offset="68%" stop-color="rgba(56,189,248,0.52)"/>
          <stop offset="86%" stop-color="rgba(96,165,250,0.22)"/>
          <stop offset="100%" stop-color="rgba(56,189,248,0)"/>
        </radialGradient>
        <radialGradient id="earthOceanGrad" cx="38%" cy="28%" r="72%">
          <stop offset="0%" stop-color="#3B9AE1"/>
          <stop offset="42%" stop-color="#1B5EBA"/>
          <stop offset="78%" stop-color="#0B2E6B"/>
          <stop offset="100%" stop-color="#04122E"/>
        </radialGradient>
        <radialGradient id="earthTerminatorGrad" cx="28%" cy="22%" r="76%">
          <stop offset="52%" stop-color="rgba(4,12,28,0)"/>
          <stop offset="84%" stop-color="rgba(4,10,24,0.44)"/>
          <stop offset="100%" stop-color="rgba(2,6,18,0.78)"/>
        </radialGradient>
        <clipPath id="earthGlobeClip">
          <circle cx="0" cy="0" r="100"/>
        </clipPath>
      </defs>

      <!-- Receding Realistic Earth Planet (Always Visible at Bottom) -->
      <g transform="translate(300, ${cy.toFixed(1)}) scale(${s.toFixed(4)})">
        <circle cx="0" cy="0" r="116" fill="url(#earthAtmoGlow)" opacity="${atmoAlpha}"/>
        <circle cx="0" cy="0" r="100" fill="url(#earthOceanGrad)"/>
        <g clip-path="url(#earthGlobeClip)">
          <!-- Continents & Terrain -->
          <path d="M-76 -48 C-56 -72,-18 -82,8 -62 C26 -48,14 -26,-8 -16 C-34 -6,-52 8,-68 -8 C-82 -20,-86 -34,-76 -48 Z" fill="#2F855A"/>
          <path d="M-54 -44 C-38 -60,-14 -62,-2 -48 C6 -36,-8 -24,-28 -22 C-46 -20,-58 -32,-54 -44 Z" fill="#3FA368" opacity="0.85"/>
          <path d="M18 -56 C44 -66,76 -48,84 -18 C90 4,68 24,42 18 C22 14,14 -6,12 -28 C10 -44,10 -52,18 -56 Z" fill="#2D7A53"/>
          <path d="M28 -36 C48 -42,66 -26,64 -8 C60 8,36 10,24 -4 C16 -14,18 -30,28 -36 Z" fill="#BFA265" opacity="0.72"/>
          <path d="M-38 14 C-14 4,14 14,22 38 C28 58,6 82,-18 76 C-38 70,-52 44,-48 24 C-46 18,-42 16,-38 14 Z" fill="#368E5E"/>
          <path d="M-24 28 C-10 22,8 30,8 46 C8 60,-8 66,-20 56 C-28 48,-30 34,-24 28 Z" fill="#BFA265" opacity="0.52"/>
          <path d="M-28 -96 C-8 -102,16 -102,34 -94 C24 -84,-18 -84,-28 -96 Z" fill="#F1F5F9" opacity="0.88"/>
          <path d="M-36 86 C-12 80,16 82,36 88 C22 102,-22 102,-36 86 Z" fill="#E2E8F0" opacity="0.8"/>

          <!-- Swirling Atmospheric Cloud Bands -->
          <g fill="rgba(255,255,255,0.68)">
            <path d="M-86 -26 C-56 -38,-14 -24,18 -32 C42 -38,68 -24,84 -12 C56 -16,28 -20,-4 -14 C-38 -8,-66 -12,-86 -26 Z" opacity="0.72"/>
            <path d="M-64 8 C-34 -4,4 16,42 6 C64 0,80 12,88 22 C62 18,32 22,-4 16 C-32 10,-50 18,-64 8 Z" opacity="0.58"/>
            <path d="M-48 -68 C-20 -78,24 -76,56 -60 C28 -64,-12 -64,-48 -68 Z" opacity="0.65"/>
            <path d="M-72 44 C-42 36,-10 52,26 44 C46 40,62 50,74 58 C46 56,16 60,-16 54 C-42 48,-58 54,-72 44 Z" opacity="0.48"/>
          </g>

          <!-- 3D Terminator Shading -->
          <circle cx="0" cy="0" r="100" fill="url(#earthTerminatorGrad)"/>
        </g>
        <!-- Crisp Outer Atmospheric Rim -->
        <circle cx="0" cy="0" r="100" fill="none" stroke="rgba(147,197,253,0.62)" stroke-width="1.6"/>
      </g>

      <!-- Ground-Level Terrain & City Buildings (Fade smoothly during early climb) -->
      ${terrainAlpha > 0 ? `
        <g data-layer="terrain" opacity="${terrainAlpha}" transform="translate(0, ${groundDrop})">
          <path d="M0 156 Q95 130 205 152 Q315 170 435 144 Q525 128 600 148 L600 220 L0 220 Z" fill="#1E4D32"/>
          <path d="M0 172 Q130 154 275 170 Q420 186 600 162 L600 220 L0 220 Z" fill="#286640"/>
          <path d="M0 190 Q170 176 315 188 Q465 200 600 182 L600 220 L0 220 Z" fill="#173A26"/>
          <path d="M0 190 Q170 176 315 188 Q465 200 600 182" fill="none" stroke="rgba(204,255,0,0.3)" stroke-width="1.5"/>
          <!-- Tree Silhouettes -->
          <g fill="#123020">
            <polygon points="154,174 162,150 170,174"/>
            <polygon points="168,176 175,155 182,176"/>
            <polygon points="418,172 426,148 434,172"/>
            <polygon points="432,175 439,154 446,175"/>
          </g>
        </g>
      ` : ''}

      ${bldgAlpha > 0 ? `
        <g data-layer="buildings" opacity="${bldgAlpha}" transform="translate(0, ${groundDrop})">
          <!-- Left Skyline Flank -->
          <rect x="64" y="108" width="26" height="66" rx="1.5" fill="#141C27" stroke="#283548" stroke-width="1"/>
          <rect x="94" y="92" width="32" height="82" rx="1.5" fill="#182230" stroke="#2D3C52" stroke-width="1"/>
          <rect x="130" y="122" width="24" height="52" rx="1.5" fill="#141C27" stroke="#283548" stroke-width="1"/>
          <g fill="#FDE68A" opacity="0.85">
            <rect x="70" y="116" width="4" height="5"/><rect x="78" y="116" width="4" height="5"/>
            <rect x="70" y="128" width="4" height="5"/><rect x="78" y="140" width="4" height="5"/>
            <rect x="100" y="100" width="5" height="6"/><rect x="112" y="100" width="5" height="6"/>
            <rect x="100" y="114" width="5" height="6"/><rect x="112" y="114" width="5" height="6"/>
            <rect x="100" y="128" width="5" height="6"/><rect x="112" y="142" width="5" height="6"/>
            <rect x="136" y="130" width="4" height="5"/><rect x="144" y="142" width="4" height="5"/>
          </g>
          <!-- Right Skyline Flank -->
          <rect x="446" y="118" width="26" height="58" rx="1.5" fill="#141C27" stroke="#283548" stroke-width="1"/>
          <rect x="476" y="88" width="34" height="88" rx="1.5" fill="#182230" stroke="#2D3C52" stroke-width="1"/>
          <rect x="514" y="112" width="26" height="64" rx="1.5" fill="#141C27" stroke="#283548" stroke-width="1"/>
          <g fill="#FDE68A" opacity="0.85">
            <rect x="452" y="126" width="4" height="5"/><rect x="462" y="138" width="4" height="5"/>
            <rect x="483" y="96" width="5" height="6"/><rect x="496" y="96" width="5" height="6"/>
            <rect x="483" y="110" width="5" height="6"/><rect x="496" y="110" width="5" height="6"/>
            <rect x="483" y="124" width="5" height="6"/><rect x="496" y="138" width="5" height="6"/>
            <rect x="520" y="120" width="4" height="5"/><rect x="530" y="132" width="4" height="5"/>
          </g>
        </g>
      ` : ''}
    </svg>`;
}

function renderAscentBackdrop(pct) {
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  const atm = getAscentAtmosphere(p);

  const kiteA = strictBandAlpha(p, 0, 13);
  const birdA = strictBandAlpha(p, 14, 27);
  const balloonA = strictBandAlpha(p, 14, 27);
  const heliA = strictBandAlpha(p, 14, 27);
  const mtnA = strictBandAlpha(p, 28, 39);
  const cloudA = strictBandAlpha(p, 40, 52);
  const planeA = strictBandAlpha(p, 53, 67);
  const satA = strictBandAlpha(p, 68, 83);
  const ufoA = strictBandAlpha(p, 84, 100);

  const kiteY = +(p * 2.2).toFixed(1);
  const birdY = +((p - 20) * 1.6).toFixed(1);
  const balloonY = +((p - 20) * 1.6).toFixed(1);
  const heliY = +((p - 20) * 1.6).toFixed(1);
  const mtnY = +((p - 33) * 1.4).toFixed(1);
  const cloudY = +((p - 46) * 1.5).toFixed(1);
  const planeY = +((p - 60) * 1.5).toFixed(1);
  const satY = +((p - 75) * 1.4).toFixed(1);
  const ufoY = +((p - 92) * 1.1).toFixed(1);

  return `
    <div class="ascent-backdrop" style="background:${atm.skyGradient}" data-pct="${p}" data-zone="${esc(atm.label)}" aria-hidden="true">
      <svg class="ascent-stars-svg" viewBox="0 0 600 640" preserveAspectRatio="xMidYMid slice" style="opacity:${atm.starOpacity}" aria-hidden="true">
        <g fill="#FFFFFF">
          <circle class="sc-twinkle" cx="115" cy="78" r="1.4" opacity="0.85"/>
          <circle cx="176" cy="48" r="1.1" opacity="0.65"/>
          <circle cx="240" cy="96" r="1.5" opacity="0.9"/>
          <circle class="sc-twinkle" cx="388" cy="64" r="1.3" opacity="0.8"/>
          <circle cx="456" cy="92" r="1.6" opacity="0.95"/>
          <circle cx="512" cy="138" r="1.1" opacity="0.7"/>
          <circle cx="88" cy="168" r="1.2" opacity="0.75"/>
          <circle cx="148" cy="212" r="1" opacity="0.55"/>
          <circle class="sc-twinkle" cx="478" cy="204" r="1.4" opacity="0.82"/>
          <circle cx="122" cy="442" r="1.3" opacity="0.78"/>
          <circle cx="188" cy="488" r="1.1" opacity="0.62"/>
          <circle class="sc-twinkle" cx="436" cy="462" r="1.5" opacity="0.88"/>
          <circle cx="494" cy="512" r="1.2" opacity="0.72"/>
          <circle cx="348" cy="144" r="1.1" opacity="0.6"/>
        </g>
        <g fill="#CCFF00" opacity="0.75">
          <circle cx="142" cy="118" r="1.3"/>
          <circle cx="468" cy="152" r="1.3"/>
          <circle cx="412" cy="498" r="1.2"/>
        </g>
      </svg>

      <svg class="ascent-scenery-svg" viewBox="0 0 600 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        ${mtnA > 0 ? `
          <g data-layer="mountains" opacity="${mtnA}" transform="translate(0, ${mtnY})">
            <!-- Distant Mountain Ranges -->
            <polygon points="48,548 122,454 198,548" fill="#2A4A6F"/>
            <polygon points="104,477 122,454 141,478 128,472 116,480" fill="#E2E8F0" opacity="0.9"/>
            <polygon points="94,548 156,484 224,548" fill="#1E3958"/>
            <polygon points="382,548 456,448 538,548" fill="#2A4A6F"/>
            <polygon points="436,474 456,448 478,475 464,469 449,478" fill="#E2E8F0" opacity="0.9"/>
            <polygon points="416,548 492,482 562,548" fill="#1E3958"/>
          </g>
        ` : ''}

        ${kiteA > 0 ? `
          <g data-layer="kites" opacity="${kiteA}" transform="translate(0, ${kiteY})">
            <g transform="translate(128, 446)">
              <g class="sc-sway">
                <path d="M0 16 Q-8 44 -28 74" fill="none" stroke="rgba(255,255,255,0.5)" stroke-width="1"/>
                <path d="M0 16 Q6 32 -4 48 Q-10 60 -2 72" fill="none" stroke="#F43F5E" stroke-width="1.6" stroke-dasharray="4 3"/>
                <polygon points="0,-16 12,0 0,18 -12,0" fill="#F43F5E" stroke="#FDE047" stroke-width="1.2"/>
                <line x1="-12" y1="0" x2="12" y2="0" stroke="#FDE047" stroke-width="0.9"/>
                <line x1="0" y1="-16" x2="0" y2="18" stroke="#FDE047" stroke-width="0.9"/>
              </g>
            </g>
            <g transform="translate(476, 438) scale(0.9)">
              <g class="sc-sway">
                <path d="M0 16 Q10 42 26 70" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1"/>
                <path d="M0 16 Q-5 32 4 46" fill="none" stroke="#CCFF00" stroke-width="1.6" stroke-dasharray="4 3"/>
                <polygon points="0,-15 11,0 0,16 -11,0" fill="#38BDF8" stroke="#CCFF00" stroke-width="1.2"/>
              </g>
            </g>
          </g>
        ` : ''}

        ${birdA > 0 ? `
          <g data-layer="birds" opacity="${birdA}" transform="translate(0, ${birdY})">
            <g class="sc-drift-slow" fill="none" stroke="#0F172A" stroke-width="2" stroke-linecap="round">
              <path d="M116 126 Q124 118 130 126 Q136 118 144 126"/>
              <path d="M150 112 Q156 106 160 112 Q164 106 170 112"/>
              <path d="M446 138 Q454 130 460 138 Q466 130 474 138"/>
              <path d="M418 460 Q425 454 430 460 Q435 454 442 460"/>
            </g>
          </g>
        ` : ''}

        ${balloonA > 0 ? `
          <g data-layer="balloon" opacity="${balloonA}" transform="translate(0, ${balloonY})">
            <g transform="translate(134, 134)">
              <g class="sc-bob">
                <path d="M-20 -10 C-22 -34,22 -34,20 -10 C18 6,8 16,6 22 L-6 22 C-8 16,-18 6,-20 -10 Z" fill="#F97316" stroke="#FED7AA" stroke-width="1.2"/>
                <path d="M-8 -30 C-10 -12,-5 10,-3 22 L3 22 C5 10,10 -12,8 -30 Z" fill="#FACC15"/>
                <path d="M-20 -10 Q0 -4 20 -10" fill="none" stroke="#EC4899" stroke-width="3"/>
                <line x1="-5" y1="22" x2="-4" y2="31" stroke="#CBD5E1" stroke-width="1"/>
                <line x1="5" y1="22" x2="4" y2="31" stroke="#CBD5E1" stroke-width="1"/>
                <rect x="-6" y="31" width="12" height="8" rx="1.5" fill="#92400E" stroke="#FDE68A" stroke-width="0.9"/>
              </g>
            </g>
          </g>
        ` : ''}

        ${heliA > 0 ? `
          <g data-layer="helicopter" opacity="${heliA}" transform="translate(0, ${heliY})">
            <g transform="translate(462, 148)">
              <g class="sc-drift-alt">
                <!-- Spinning Main Rotor -->
                <ellipse cx="0" cy="-16" rx="34" ry="3.2" fill="rgba(226,232,240,0.65)"/>
                <line x1="0" y1="-16" x2="0" y2="-8" stroke="#94A3B8" stroke-width="2"/>
                <!-- Tail Boom & Rotor -->
                <line x1="16" y1="-2" x2="42" y2="-5" stroke="#334155" stroke-width="3.5" stroke-linecap="round"/>
                <circle cx="43" cy="-6" r="6" fill="none" stroke="#CBD5E1" stroke-width="1.4"/>
                <!-- Body & Cockpit -->
                <ellipse cx="0" cy="0" rx="20" ry="11" fill="#1E293B" stroke="#CCFF00" stroke-width="1.3"/>
                <path d="M-16 -2 C-16 -8,-4 -10,2 -8 L2 2 L-16 2 Z" fill="#38BDF8" opacity="0.82"/>
                <!-- Skids -->
                <line x1="-12" y1="14" x2="14" y2="14" stroke="#94A3B8" stroke-width="2" stroke-linecap="round"/>
                <line x1="-7" y1="9" x2="-9" y2="14" stroke="#94A3B8" stroke-width="1.5"/>
                <line x1="7" y1="9" x2="9" y2="14" stroke="#94A3B8" stroke-width="1.5"/>
              </g>
            </g>
          </g>
        ` : ''}

        ${cloudA > 0 ? `
          <g data-layer="clouds" opacity="${cloudA}" transform="translate(0, ${cloudY})">
            <g class="sc-drift-slow" fill="rgba(255,255,255,0.82)">
              <path d="M98 118 Q98 102 114 102 Q122 88 140 94 Q156 90 162 104 Q176 106 174 118 Z"/>
              <path d="M406 476 Q406 462 422 462 Q432 450 448 456 Q464 452 470 466 Q482 468 480 478 Z" opacity="0.72"/>
            </g>
            <g class="sc-drift-alt" fill="rgba(241,245,249,0.72)">
              <path d="M412 114 Q412 100 428 100 Q438 86 456 92 Q472 90 476 104 Q490 106 488 116 Z"/>
              <path d="M114 468 Q114 454 128 454 Q138 442 154 448 Q168 446 172 460 Q182 462 180 472 Z" opacity="0.68"/>
            </g>
          </g>
        ` : ''}

        ${planeA > 0 ? `
          <g data-layer="airplanes" opacity="${planeA}" transform="translate(0, ${planeY})">
            <g transform="translate(456, 128) rotate(-14)">
              <g class="sc-drift-slow">
                <!-- Jet Contrail -->
                <path d="M22 2 L106 10" stroke="rgba(255,255,255,0.45)" stroke-width="3" stroke-linecap="round"/>
                <!-- Jetliner Fuselage & Wings -->
                <ellipse cx="0" cy="0" rx="24" ry="5" fill="#F8FAFC" stroke="#64748B" stroke-width="1"/>
                <polygon points="-2,-1 10,-22 15,-22 7,-1" fill="#E2E8F0"/>
                <polygon points="-2,2 8,19 13,19 6,2" fill="#CBD5E1"/>
                <polygon points="15,-2 22,-13 26,-13 21,-1" fill="#3B82F6"/>
                <path d="M-19 -2 L-13 -2 L-14 0 L-20 0 Z" fill="#0EA5E9"/>
              </g>
            </g>
            <g transform="translate(136, 464) rotate(10) scale(0.75)">
              <g class="sc-drift-alt">
                <path d="M-22 2 L-82 6" stroke="rgba(255,255,255,0.38)" stroke-width="2.5" stroke-linecap="round"/>
                <ellipse cx="0" cy="0" rx="22" ry="4.5" fill="#E2E8F0"/>
                <polygon points="2,-1 -8,-18 -13,-18 -6,-1" fill="#CBD5E1"/>
                <polygon points="-15,-2 -21,-11 -24,-11 -20,-1" fill="#38BDF8"/>
              </g>
            </g>
          </g>
        ` : ''}

        ${satA > 0 ? `
          <g data-layer="satellites" opacity="${satA}" transform="translate(0, ${satY})">
            <g transform="translate(466, 132) rotate(-22)">
              <g class="sc-bob">
                <!-- Solar Panel Wings -->
                <rect x="-42" y="-7" width="28" height="14" rx="1" fill="#1D4ED8" stroke="#93C5FD" stroke-width="1"/>
                <line x1="-32" y1="-7" x2="-32" y2="7" stroke="#60A5FA" stroke-width="0.8"/>
                <line x1="-22" y1="-7" x2="-22" y2="7" stroke="#60A5FA" stroke-width="0.8"/>
                <rect x="14" y="-7" width="28" height="14" rx="1" fill="#1D4ED8" stroke="#93C5FD" stroke-width="1"/>
                <line x1="24" y1="-7" x2="24" y2="7" stroke="#60A5FA" stroke-width="0.8"/>
                <line x1="34" y1="-7" x2="34" y2="7" stroke="#60A5FA" stroke-width="0.8"/>
                <!-- Metallic Gold Bus & Parabolic Dish -->
                <rect x="-14" y="-10" width="28" height="20" rx="2" fill="#F59E0B" stroke="#FEF08A" stroke-width="1.2"/>
                <path d="M-7 10 Q0 20 7 10 Z" fill="#CBD5E1" stroke="#E2E8F0" stroke-width="1"/>
                <line x1="0" y1="15" x2="0" y2="22" stroke="#CCFF00" stroke-width="1.2"/>
                <circle cx="0" cy="23" r="2" fill="#CCFF00"/>
              </g>
            </g>
          </g>
        ` : ''}

        ${ufoA > 0 ? `
          <g data-layer="ufos" opacity="${ufoA}" transform="translate(0, ${ufoY})">
            <g transform="translate(132, 128)">
              <g class="sc-ufo">
                <!-- Beam Glow -->
                <polygon points="-14,6 14,6 24,36 -24,36" fill="rgba(204,255,0,0.14)"/>
                <!-- Cockpit Dome -->
                <path d="M-13 -2 C-13 -16,13 -16,13 -2 Z" fill="rgba(56,189,248,0.65)" stroke="#BAE6FD" stroke-width="1.2"/>
                <!-- Saucer Rim -->
                <ellipse cx="0" cy="0" rx="27" ry="7.5" fill="#475569" stroke="#CBD5E1" stroke-width="1.3"/>
                <circle cx="-16" cy="1" r="2" fill="#CCFF00"/>
                <circle cx="0" cy="2.5" r="2.2" fill="#38BDF8"/>
                <circle cx="16" cy="1" r="2" fill="#CCFF00"/>
              </g>
            </g>
            <g transform="translate(468, 456) scale(0.78)">
              <g class="sc-ufo">
                <path d="M-12 -2 C-12 -14,12 -14,12 -2 Z" fill="rgba(167,139,250,0.65)" stroke="#DDD6FE" stroke-width="1.2"/>
                <ellipse cx="0" cy="0" rx="25" ry="7" fill="#334155" stroke="#94A3B8" stroke-width="1.2"/>
                <circle cx="-12" cy="1" r="1.8" fill="#CCFF00"/>
                <circle cx="0" cy="2" r="2" fill="#CCFF00"/>
                <circle cx="12" cy="1" r="1.8" fill="#CCFF00"/>
              </g>
            </g>
          </g>
        ` : ''}
      </svg>

      ${renderRealisticEarthSvg(p)}
    </div>`;
}

function renderMoonLandingAnimationSvg(isRestDay, eggMode) {
  const egg = eggMode || null;
  return `
    <svg class="moon-landing-svg${egg ? ` is-egg-${egg}` : ''}" viewBox="0 0 600 390" data-replay="${landingReplayKey}" data-easter-egg="${egg || 'landing'}" aria-hidden="true">
      <defs>
        <linearGradient id="mlSkyGrad" x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stop-color="#02040A"/>
          <stop offset="55%" stop-color="#081124"/>
          <stop offset="100%" stop-color="#121E36"/>
        </linearGradient>
        <radialGradient id="mlSurfaceGrad" cx="50%" cy="18%" r="78%">
          <stop offset="0%" stop-color="#E2E6DE"/>
          <stop offset="38%" stop-color="#B6BEB3"/>
          <stop offset="76%" stop-color="#7B837A"/>
          <stop offset="100%" stop-color="#484F49"/>
        </radialGradient>
        <radialGradient id="mlEarthAtmo" cx="50%" cy="50%" r="55%">
          <stop offset="62%" stop-color="rgba(56,189,248,0.55)"/>
          <stop offset="100%" stop-color="rgba(56,189,248,0)"/>
        </radialGradient>
        <radialGradient id="mlEarthOcean" cx="35%" cy="30%" r="72%">
          <stop offset="0%" stop-color="#60A5FA"/>
          <stop offset="50%" stop-color="#1D4ED8"/>
          <stop offset="100%" stop-color="#0B2358"/>
        </radialGradient>
        <clipPath id="mlEarthClip">
          <circle cx="0" cy="0" r="24"/>
        </clipPath>
        <linearGradient id="mlFireTextGrad" x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stop-color="#FFFBEB"/>
          <stop offset="35%" stop-color="#FDE047"/>
          <stop offset="72%" stop-color="#F97316"/>
          <stop offset="100%" stop-color="#DC2626"/>
        </linearGradient>
        <linearGradient id="mlFlameOuter" x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stop-color="#EF4444" stop-opacity="0"/>
          <stop offset="35%" stop-color="#F97316" stop-opacity="0.92"/>
          <stop offset="78%" stop-color="#FACC15" stop-opacity="0.96"/>
          <stop offset="100%" stop-color="#FEF9C3"/>
        </linearGradient>
        <linearGradient id="mlFlameInner" x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stop-color="#FACC15" stop-opacity="0"/>
          <stop offset="45%" stop-color="#FEF08A" stop-opacity="0.92"/>
          <stop offset="100%" stop-color="#FFFFFF"/>
        </linearGradient>
        <radialGradient id="mlBlastGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="rgba(254,240,138,0.85)"/>
          <stop offset="38%" stop-color="rgba(249,115,22,0.58)"/>
          <stop offset="72%" stop-color="rgba(204,255,0,0.22)"/>
          <stop offset="100%" stop-color="rgba(239,68,68,0)"/>
        </radialGradient>
        <linearGradient id="mlAstroSuitGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="100%" stop-color="#CBD5E1"/>
        </linearGradient>
        <radialGradient id="mlAstroVisorGrad" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#334155"/>
          <stop offset="55%" stop-color="#1E293B"/>
          <stop offset="100%" stop-color="#090D16"/>
        </radialGradient>
        <linearGradient id="mlBeamGrad" x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stop-color="rgba(204,255,0,0.78)"/>
          <stop offset="55%" stop-color="rgba(56,189,248,0.38)"/>
          <stop offset="100%" stop-color="rgba(204,255,0,0.06)"/>
        </linearGradient>
      </defs>

      <!-- Deep Space Sky & Stars -->
      <rect x="0" y="0" width="600" height="390" fill="url(#mlSkyGrad)"/>
      <g fill="#FFFFFF">
        <circle class="ml-star" cx="44" cy="40" r="1.3" opacity="0.8"/>
        <circle cx="136" cy="28" r="1.1" opacity="0.6"/>
        <circle class="ml-star" cx="204" cy="54" r="1.5" opacity="0.9"/>
        <circle cx="428" cy="42" r="1.4" opacity="0.85"/>
        <circle class="ml-star" cx="516" cy="34" r="1.6" opacity="0.95"/>
        <circle cx="558" cy="96" r="1.2" opacity="0.72"/>
        <circle cx="48" cy="148" r="1.2" opacity="0.75"/>
        <circle class="ml-star" cx="154" cy="164" r="1.1" opacity="0.65"/>
        <circle cx="468" cy="158" r="1.4" opacity="0.82"/>
        <circle cx="536" cy="196" r="1.2" opacity="0.7"/>
      </g>
      <g fill="#CCFF00" opacity="0.75">
        <circle cx="246" cy="34" r="1.3"/>
        <circle cx="378" cy="46" r="1.4"/>
        <circle cx="508" cy="138" r="1.2"/>
      </g>

      ${egg === 'dance' ? `
        <g class="ml-egg-disco">
          <polygon points="248,210 120,0 190,0" fill="rgba(236,72,153,0.18)"/>
          <polygon points="248,210 265,0 335,0" fill="rgba(204,255,0,0.18)"/>
          <polygon points="248,210 410,0 480,0" fill="rgba(56,189,248,0.18)"/>
        </g>
        <g class="ml-egg-notes" fill="#CCFF00" font-size="22" font-weight="800">
          <text x="176" y="196">♪</text>
          <text x="296" y="176" fill="#F472B6">♫</text>
          <text x="202" y="156" fill="#38BDF8">♫</text>
        </g>
      ` : ''}

      ${egg === 'jetloop' ? `
        <g class="ml-egg-trails" fill="none" stroke-linecap="round">
          <ellipse cx="300" cy="164" rx="146" ry="86" stroke="rgba(204,255,0,0.45)" stroke-width="4" stroke-dasharray="18 14"/>
          <ellipse cx="300" cy="164" rx="134" ry="76" stroke="rgba(56,189,248,0.35)" stroke-width="2.5" stroke-dasharray="10 12"/>
        </g>
      ` : ''}

      <!-- Distant Earthrise in Sky -->
      <g transform="translate(84, 86)">
        <circle cx="0" cy="0" r="32" fill="url(#mlEarthAtmo)"/>
        <circle cx="0" cy="0" r="24" fill="url(#mlEarthOcean)"/>
        <g clip-path="url(#mlEarthClip)">
          <path d="M-18 -10 C-10 -18,4 -16,10 -6 C12 2,4 8,-6 6 C-14 4,-22 -4,-18 -10 Z" fill="#34D399" opacity="0.9"/>
          <path d="M2 8 C10 4,18 10,16 18 C10 22,0 20,-2 14 Z" fill="#22C55E" opacity="0.85"/>
          <path d="M-20 -4 C-6 -8,8 -2,22 -6 C12 -2,-4 2,-20 -4 Z" fill="rgba(255,255,255,0.68)"/>
        </g>
        <circle cx="0" cy="0" r="24" fill="none" stroke="rgba(147,197,253,0.65)" stroke-width="1"/>
      </g>

      <g class="ml-camera">
        <!-- Blast & Fiery Effects Behind MAX AURA -->
        <g transform="translate(300, 106)">
          <g class="ml-blast-fx">
            <ellipse class="ml-blast-core" cx="0" cy="0" rx="164" ry="62" fill="url(#mlBlastGlow)"/>
            <circle class="ml-shockwave-1" cx="0" cy="0" r="46" fill="none" stroke="#F97316" stroke-width="4"/>
            <circle class="ml-shockwave-2" cx="0" cy="0" r="36" fill="none" stroke="#CCFF00" stroke-width="2.5"/>
            <g class="ml-fire-plumes">
              <path d="M-112 26 Q-98 -32 -76 12 Q-52 -46 -26 6 Q0 -58 26 6 Q52 -44 76 12 Q98 -30 112 26 Q56 42 0 38 Q-56 42 -112 26 Z" fill="url(#mlFlameOuter)"/>
              <path d="M-76 26 Q-58 -16 -38 14 Q-16 -34 0 -4 Q16 -34 38 14 Q58 -16 76 26 Z" fill="url(#mlFlameInner)"/>
            </g>
            <g class="ml-sparks">
              <circle cx="-122" cy="-24" r="2.8" fill="#FDE047"/>
              <circle cx="124" cy="-22" r="2.8" fill="#F97316"/>
              <circle cx="-94" cy="-48" r="2.2" fill="#CCFF00"/>
              <circle cx="96" cy="-46" r="2.4" fill="#FDE047"/>
              <circle cx="-138" cy="14" r="2.4" fill="#EF4444"/>
              <circle cx="138" cy="12" r="2.4" fill="#CCFF00"/>
              <circle cx="0" cy="-58" r="3" fill="#FFFFFF"/>
            </g>
          </g>
        </g>

        <!-- Bold Fiery MAX AURA Title -->
        <g transform="translate(300, 114)">
          <g class="ml-title-group">
            <text class="ml-title-text" x="0" y="0" text-anchor="middle" fill="url(#mlFireTextGrad)" stroke="#121417" stroke-width="5" paint-order="stroke fill">MAX AURA</text>
          </g>
        </g>

        <!-- Zoomed-In Realistic Cratered Lunar Surface -->
        <g class="ml-lunar-surface">
          <path d="M0 278 Q155 246 300 258 Q455 270 600 248 L600 390 L0 390 Z" fill="url(#mlSurfaceGrad)"/>
          <path d="M0 278 Q155 246 300 258 Q455 270 600 248" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.5"/>
          <!-- Midground & Foreground Craters -->
          <ellipse cx="118" cy="316" rx="52" ry="15" fill="rgba(72,79,73,0.42)" stroke="rgba(226,230,222,0.48)" stroke-width="1.2"/>
          <ellipse cx="118" cy="318" rx="40" ry="9" fill="rgba(50,56,52,0.38)"/>
          <ellipse cx="474" cy="306" rx="64" ry="18" fill="rgba(68,75,69,0.44)" stroke="rgba(226,230,222,0.45)" stroke-width="1.2"/>
          <ellipse cx="474" cy="309" rx="48" ry="11" fill="rgba(46,52,48,0.4)"/>
          <ellipse cx="294" cy="350" rx="44" ry="12" fill="rgba(64,70,65,0.36)" stroke="rgba(220,224,216,0.35)" stroke-width="1"/>
          <ellipse cx="206" cy="272" rx="20" ry="6" fill="rgba(74,82,76,0.35)"/>
          <ellipse cx="408" cy="274" rx="24" ry="7" fill="rgba(74,82,76,0.35)"/>
          <!-- Lunar Boulders -->
          <polygon points="56,288 68,274 82,284 74,294 58,294" fill="#949C92" stroke="#646D66" stroke-width="1"/>
          <polygon points="526,276 540,264 552,276 544,284 530,282" fill="#9CA49A" stroke="#646D66" stroke-width="1"/>
          ${egg === 'explode' ? `
            <g class="ml-egg-cracks" fill="none" stroke-linecap="round">
              <path d="M180 264 L225 292 L195 338 L240 378" stroke="#F97316" stroke-width="4"/>
              <path d="M300 258 L314 306 L282 344 L322 388" stroke="#FDE047" stroke-width="3.5"/>
              <path d="M412 266 L372 302 L408 352 L380 388" stroke="#EF4444" stroke-width="4"/>
            </g>
          ` : ''}
        </g>

        ${egg === 'explode' ? `
          <g transform="translate(300, 268)">
            <circle class="ml-egg-boom" cx="0" cy="0" r="88" fill="none" stroke="#F97316" stroke-width="8"/>
            <g class="ml-egg-debris">
              <polygon points="-140,-20 -122,-34 -108,-18 -126,-6" fill="#949C92" stroke="#F97316" stroke-width="1.5"/>
              <polygon points="118,-28 138,-40 148,-22 128,-12" fill="#A1A8A0" stroke="#FDE047" stroke-width="1.5"/>
              <polygon points="-42,-44 -26,-56 -16,-40 -34,-32" fill="#7B837A"/>
              <polygon points="46,-38 62,-50 72,-32 54,-24" fill="#7B837A"/>
              <circle cx="-86" cy="-58" r="5" fill="#F97316"/>
              <circle cx="88" cy="-54" r="4.5" fill="#FDE047"/>
            </g>
          </g>
        ` : ''}

        <!-- Touchdown Lunar Dust Puff -->
        <g transform="translate(248, 286)">
          <g class="ml-dust-burst">
            <ellipse cx="-26" cy="2" rx="18" ry="8" fill="rgba(226,232,240,0.65)"/>
            <ellipse cx="26" cy="2" rx="18" ry="8" fill="rgba(226,232,240,0.65)"/>
            <ellipse cx="-42" cy="-2" rx="12" ry="6" fill="rgba(203,213,225,0.48)"/>
            <ellipse cx="42" cy="-2" rx="12" ry="6" fill="rgba(203,213,225,0.48)"/>
          </g>
        </g>

        <!-- Planted American Flag on the Moon -->
        <g transform="translate(326, 190)">
          <g class="ml-flag-rig">
            <ellipse cx="0" cy="102" rx="12" ry="4" fill="rgba(72,79,73,0.55)"/>
            <rect x="-2" y="2" width="4" height="100" rx="1.5" fill="#E2E8F0" stroke="#64748B" stroke-width="0.8"/>
            <circle cx="0" cy="1" r="3.5" fill="#FACC15" stroke="#92400E" stroke-width="0.8"/>
            <rect x="0" y="5" width="70" height="2.6" rx="1" fill="#CBD5E1"/>
            <g transform="translate(2, 7)">
              <g class="ml-flag-cloth">
                <rect x="0" y="0" width="66" height="40" rx="1" fill="#F8FAFC" stroke="rgba(15,23,42,0.35)" stroke-width="0.8"/>
                <g fill="#DC2626">
                  <rect x="0" y="0" width="66" height="3.1"/>
                  <rect x="0" y="6.2" width="66" height="3.1"/>
                  <rect x="0" y="12.3" width="66" height="3.1"/>
                  <rect x="0" y="18.5" width="66" height="3.1"/>
                  <rect x="0" y="24.6" width="66" height="3.1"/>
                  <rect x="0" y="30.8" width="66" height="3.1"/>
                  <rect x="0" y="36.9" width="66" height="3.1"/>
                </g>
                <rect x="0" y="0" width="27" height="21.6" fill="#1E3A8A"/>
                <g fill="#FFFFFF">
                  <circle cx="4.5" cy="4" r="1.1"/><circle cx="10.5" cy="4" r="1.1"/><circle cx="16.5" cy="4" r="1.1"/><circle cx="22.5" cy="4" r="1.1"/>
                  <circle cx="7.5" cy="7.5" r="1.1"/><circle cx="13.5" cy="7.5" r="1.1"/><circle cx="19.5" cy="7.5" r="1.1"/>
                  <circle cx="4.5" cy="11" r="1.1"/><circle cx="10.5" cy="11" r="1.1"/><circle cx="16.5" cy="11" r="1.1"/><circle cx="22.5" cy="11" r="1.1"/>
                  <circle cx="7.5" cy="14.5" r="1.1"/><circle cx="13.5" cy="14.5" r="1.1"/><circle cx="19.5" cy="14.5" r="1.1"/>
                  <circle cx="4.5" cy="18" r="1.1"/><circle cx="10.5" cy="18" r="1.1"/><circle cx="16.5" cy="18" r="1.1"/><circle cx="22.5" cy="18" r="1.1"/>
                </g>
              </g>
            </g>
          </g>
        </g>

        <!-- Rocket-Pack Astronaut Landing Beside the Flag -->
        <g transform="translate(248, 224) scale(0.84)">
          <g class="ml-astro-lander">
            <ellipse cx="0" cy="76" rx="28" ry="7" fill="rgba(18,20,23,0.42)"/>
            <rect x="-34" y="-12" width="14" height="44" rx="5" fill="#475569" stroke="#94A3B8" stroke-width="1.5"/>
            <rect x="20" y="-12" width="14" height="44" rx="5" fill="#475569" stroke="#94A3B8" stroke-width="1.5"/>
            <polygon points="-32,32 -22,32 -19,40 -35,40" fill="#1E293B" stroke="#94A3B8" stroke-width="1.2"/>
            <polygon points="22,32 32,32 35,40 19,40" fill="#1E293B" stroke="#94A3B8" stroke-width="1.2"/>
            <g class="ml-landing-flames">
              <path d="M-35,40 Q-27,88 -27,92 Q-27,88 -19,40 Z" fill="url(#mlFlameOuter)"/>
              <path d="M19,40 Q27,88 27,92 Q27,88 35,40 Z" fill="url(#mlFlameOuter)"/>
            </g>
            <!-- Left & Right Arms (independently animated for Dance Emote) -->
            <g class="ml-arm-l">
              <path d="M-22 -4 C-33 2 -36 14 -34 24" fill="none" stroke="url(#mlAstroSuitGrad)" stroke-width="10" stroke-linecap="round"/>
              <circle cx="-34" cy="25" r="5" fill="#CCFF00" stroke="#121417" stroke-width="1.5"/>
            </g>
            <g class="ml-arm-r">
              <path d="M22 -4 C40 -6 56 -12 72 -18" fill="none" stroke="url(#mlAstroSuitGrad)" stroke-width="10" stroke-linecap="round"/>
              <circle cx="74" cy="-19" r="5.5" fill="#CCFF00" stroke="#121417" stroke-width="1.5"/>
            </g>
            <!-- Legs & Lunar Boots -->
            <rect x="-17" y="28" width="13" height="28" rx="5" fill="url(#mlAstroSuitGrad)" stroke="#475569" stroke-width="1.4"/>
            <rect x="4" y="28" width="13" height="28" rx="5" fill="url(#mlAstroSuitGrad)" stroke="#475569" stroke-width="1.4"/>
            <rect x="-19" y="52" width="16" height="9" rx="4" fill="#1E293B" stroke="#CCFF00" stroke-width="1.4"/>
            <rect x="3" y="52" width="16" height="9" rx="4" fill="#1E293B" stroke="#CCFF00" stroke-width="1.4"/>
            <!-- Suit Torso & Helmet -->
            <rect x="-22" y="-12" width="44" height="44" rx="12" fill="url(#mlAstroSuitGrad)" stroke="#64748B" stroke-width="1.5"/>
            <rect x="-12" y="-1" width="24" height="16" rx="4" fill="#121417" stroke="#CCFF00" stroke-width="1.5"/>
            <circle cx="-5" cy="7" r="2.5" fill="#22C55E"/>
            <rect x="1" y="5" width="7" height="4" rx="1.5" fill="#CCFF00"/>
            <circle cx="0" cy="-30" r="22" fill="url(#mlAstroSuitGrad)" stroke="#CCFF00" stroke-width="2"/>
            <ellipse cx="0" cy="-30" rx="15" ry="12" fill="url(#mlAstroVisorGrad)" stroke="#94A3B8" stroke-width="1.2"/>
            <path d="M-9 -36 C-5 -39 3 -39 7 -36" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="2" stroke-linecap="round"/>
            <circle cx="8" cy="-33" r="1.5" fill="#CCFF00"/>
          </g>
        </g>

        ${egg === 'abduct' ? `
          <g transform="translate(248, 72)">
            <g class="ml-egg-ufo">
              <polygon class="ml-egg-beam" points="-18,12 18,12 58,218 -58,218" fill="url(#mlBeamGrad)"/>
              <path d="M-18 -3 C-18 -20,18 -20,18 -3 Z" fill="rgba(56,189,248,0.72)" stroke="#BAE6FD" stroke-width="1.4"/>
              <ellipse cx="0" cy="0" rx="38" ry="10.5" fill="#334155" stroke="#CCFF00" stroke-width="1.6"/>
              <circle cx="-22" cy="1.5" r="2.5" fill="#CCFF00"/>
              <circle cx="0" cy="3" r="2.8" fill="#38BDF8"/>
              <circle cx="22" cy="1.5" r="2.5" fill="#CCFF00"/>
            </g>
          </g>
        ` : ''}
      </g>
    </svg>`;
}

function triggerMaxAuraEasterEgg() {
  easterEggIdx = (easterEggIdx + 1) % MAX_AURA_EASTER_EGGS.length;
  const pick = MAX_AURA_EASTER_EGGS[easterEggIdx];
  easterEggMode = pick.id;
  landingReplayKey++;
  if (state && state.profile && state.profile.auraAudio) playAuraChime('complete');
  render();
  toast(pick.badge);
}

function openTomorrowCalendarDrawer() {
  tomorrowDrawerOpen = true;
  render();
  const drw = $('#tomorrowCalendarDrawer');
  if (drw) {
    drw.open = true;
    drw.scrollIntoView({ behavior: isReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }
}

function isReducedMotion() {
  if (state && state.profile && state.profile.reducedMotion) return true;
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function isQuietHoursNow() {
  const p = (state && state.profile) || {};
  const s = mins(p.quietStart || '22:00');
  const e = mins(p.quietEnd || '07:00');
  const n = nowMin();
  if (s === e) return false;
  if (s < e) return n >= s && n < e;
  return n >= s || n < e;
}

function ensureDailyState(k) {
  k = k || dkey();
  state.dailyState = state.dailyState || {};
  if (!state.dailyState[k] || typeof state.dailyState[k] !== 'object') {
    state.dailyState[k] = {
      lowCapacity: false,
      restDay: false,
      moonTargetPct: 100,
      highWaterPct: 0,
      dayClosed: false,
      closeType: '',
      tomorrowPlanned: false,
      cutoffDeferred: false,
      rewardedCount: 0,
      hiddenIds: []
    };
  }
  const ds = state.dailyState[k];
  if (!Array.isArray(ds.hiddenIds)) ds.hiddenIds = [];
  if (typeof ds.highWaterPct !== 'number') ds.highWaterPct = 0;
  if (typeof ds.moonTargetPct !== 'number') ds.moonTargetPct = 100;
  return ds;
}

function ensureTaskMeta(slotId, slot) {
  state.taskMeta = state.taskMeta || {};
  if (!state.taskMeta[slotId] || typeof state.taskMeta[slotId] !== 'object') {
    const isWb = !!(slot && (slot.id === 'morning' || slot.agent === 'spark'));
    const isRest = !!(slot && (slot.id === 'wind_down' || /rest|recovery|break|sleep/i.test(slot.title || '')));
    state.taskMeta[slotId] = {
      essential: false,
      untimed: false,
      isRest,
      isWellbeing: isWb,
      effortXp: 0,
      moveCount: 0,
      rolloverCount: 0,
      extendCount: 0,
      createdAt: 0,
      startedAt: 0,
      actualMins: 0,
      extraDur: 0,
      notes: ''
    };
  }
  return state.taskMeta[slotId];
}

function ensureTaskSubtasks(slot) {
  if (!slot) return [];
  const tm = ensureTaskMeta(slot.id, slot);
  if (!Array.isArray(tm.subtasks)) {
    const cleanTitle = String(slot.title || 'this task').replace(/^Deep Block \d+:\s*/i, '');
    const mainHint = slot.detail ? clip(slot.detail, 54) : `Complete core focus for "${clip(cleanTitle, 32)}"`;
    tm.subtasks = [
      { id: rid(), text: `2-min start: open & prep for "${clip(cleanTitle, 28)}"`, done: false },
      { id: rid(), text: mainHint, done: false },
      { id: rid(), text: 'Wrap up & take a quick breath', done: false }
    ];
  }
  return tm.subtasks;
}

function moonToggleSubtask(slotId, subId) {
  const k = dkey();
  const cs = getDailyClimbState(k);
  const slot = cs.tasks.find(t => t.id === slotId);
  if (!slot) return;
  const subs = ensureTaskSubtasks(slot);
  const sub = subs.find(x => x.id === subId);
  if (!sub) return;
  sub.done = !sub.done;
  save();
  if (sub.done && state.profile && state.profile.auraAudio) playAuraChime('complete');
  render();
}

function getTaskEffort(slot) {
  if (!slot) return 20;
  const tm = ensureTaskMeta(slot.id, slot);
  if (tm.effortXp && tm.effortXp > 0) return tm.effortXp;
  if (tm.isRest) return 20;
  if (tm.isWellbeing) return 15;
  const dur = +slot.dur || 30;
  if (dur <= 10) return 15;
  if (dur <= 25) return 25;
  if (dur <= 45) return 35;
  if (dur <= 75) return 45;
  return 55;
}

/* ---------- Two-Balance Progression, 6-Month XP Ledger & Anti-Abuse ---------- */
function pruneAndSyncLedger() {
  state.xpLedger = Array.isArray(state.xpLedger) ? state.xpLedger : [];
  const cutoff = Date.now() - 365 * 86400000;
  state.xpLedger = state.xpLedger.filter(e => e && e.earnedAt >= cutoff);
}

function getSpendableXp() {
  if (!state) return 0;
  const now = Date.now();
  return (state.xpLedger || []).reduce((sum, e) => {
    if (!e || e.expiresAt <= now) return sum;
    return sum + Math.max(0, +e.remaining || 0);
  }, 0);
}

function recordActiveDay(k) {
  k = k || dkey();
  state.metrics = state.metrics || {};
  const days = state.metrics.activeDays = Array.isArray(state.metrics.activeDays) ? state.metrics.activeDays : [];
  const prevLast = days.length ? days[days.length - 1] : null;
  if (days.indexOf(k) < 0) {
    days.push(k);
    days.sort();
  }
  return prevLast;
}

function getActiveWeeksCount() {
  const days = (state && state.metrics && state.metrics.activeDays) || [];
  const weeks = {};
  days.forEach(d => { weeks[wkey(parseYmd(d))] = true; });
  return Object.keys(weeks).length;
}

function getLifetimeLevelInfo() {
  const alt = Math.max(0, +(state && state.lifetimeAltitude) || 0);
  const wks = getActiveWeeksCount();
  let cur = LIFETIME_LEVELS[0];
  let next = LIFETIME_LEVELS[1] || null;
  for (let i = 0; i < LIFETIME_LEVELS.length; i++) {
    const lvl = LIFETIME_LEVELS[i];
    if (alt >= lvl.minAlt && wks >= lvl.minWeeks) {
      cur = lvl;
      next = LIFETIME_LEVELS[i + 1] || null;
    }
  }
  let pctToNext = 100;
  if (next) {
    const span = Math.max(1, next.minAlt - cur.minAlt);
    pctToNext = Math.max(0, Math.min(100, Math.round(((alt - cur.minAlt) / span) * 100)));
  }
  return { cur, next, alt, wks, pctToNext };
}

function awardXp(amount, label, opts) {
  opts = opts || {};
  const k = dkey();
  const ds = ensureDailyState(k);
  const now = Date.now();
  const baseAmt = Math.max(0, Math.round(+amount || 0));
  if (!baseAmt) return { altAdded: 0, xpAdded: 0, bonusNotes: [] };

  // Lifetime Altitude always increases and never drops
  state.lifetimeAltitude = Math.max(0, (+state.lifetimeAltitude || 0) + baseAmt);
  const bonusNotes = [];

  // Anti-abuse + Overwork protection on spendable XP
  let xpAmt = baseAmt;
  let blockReason = '';
  const dsTargetReached = ds.dayClosed || ds.highWaterPct >= 100;

  if (opts.onlyAltitude) {
    xpAmt = 0;
  } else if (dsTargetReached && !opts.allowAfterMoon) {
    xpAmt = 0;
    blockReason = 'Bonus Lifetime Altitude (daily target already complete)';
  } else if (opts.slotId) {
    const tm = ensureTaskMeta(opts.slotId);
    if (tm.createdAt && (now - tm.createdAt) < 30000) {
      xpAmt = Math.min(xpAmt, 5);
      state.metrics.trivialCompletions = (+state.metrics.trivialCompletions || 0) + 1;
      blockReason = 'Quick-added task capped (+5 XP)';
    } else {
      state.metrics.realCompletions = (+state.metrics.realCompletions || 0) + 1;
    }
    if ((ds.rewardedCount || 0) >= 12) {
      xpAmt = 0;
      blockReason = 'Daily reward cap reached — added to Lifetime Altitude';
    } else if (xpAmt > 0) {
      ds.rewardedCount = (ds.rewardedCount || 0) + 1;
    }
  }

  // Track active day + Comeback & Weekly Consistency bonuses
  const prevLast = recordActiveDay(k);
  if (prevLast && prevLast !== k) {
    const gapDays = Math.round((parseYmd(k) - parseYmd(prevLast)) / 86400000);
    const monthKey = k.slice(0, 7);
    state.comebackMonths = state.comebackMonths || {};
    if (gapDays >= 3 && !state.comebackMonths[monthKey]) {
      state.comebackMonths[monthKey] = true;
      const cb = 50;
      state.lifetimeAltitude += cb;
      state.xpLedger.push({
        id: rid(), amount: cb, remaining: cb,
        label: 'Welcome Back Bonus (3+ days away)',
        earnedAt: now, expiresAt: now + 180 * 86400000
      });
      bonusNotes.push('Comeback bonus +50 XP');
    }
  }

  const wk = wkey();
  state.weeklyBonusWeeks = state.weeklyBonusWeeks || {};
  const weekActiveCount = (state.metrics.activeDays || []).filter(d => wkey(parseYmd(d)) === wk).length;
  if (weekActiveCount >= 4 && !state.weeklyBonusWeeks[wk]) {
    state.weeklyBonusWeeks[wk] = true;
    const wb = 40;
    state.lifetimeAltitude += wb;
    state.xpLedger.push({
      id: rid(), amount: wb, remaining: wb,
      label: 'Weekly Consistency (4+ of 7 days)',
      earnedAt: now, expiresAt: now + 180 * 86400000
    });
    bonusNotes.push('Weekly rhythm +40 XP');
  }

  if (xpAmt > 0) {
    state.xpLedger = state.xpLedger || [];
    state.xpLedger.push({
      id: rid(),
      amount: xpAmt,
      remaining: xpAmt,
      label: label || 'Completed task',
      earnedAt: now,
      expiresAt: now + 180 * 86400000
    });
  }
  pruneAndSyncLedger();
  if (blockReason) bonusNotes.push(blockReason);
  return { altAdded: baseAmt, xpAdded: xpAmt, bonusNotes };
}

function spendXp(cost, itemLabel) {
  cost = Math.max(0, Math.round(+cost || 0));
  if (getSpendableXp() < cost) {
    toast('Not enough Spendable XP yet.');
    return false;
  }
  const now = Date.now();
  let need = cost;
  (state.xpLedger || []).forEach(entry => {
    if (need <= 0 || !entry || entry.expiresAt <= now || entry.remaining <= 0) return;
    const take = Math.min(entry.remaining, need);
    entry.remaining -= take;
    need -= take;
  });
  save();
  if (typeof updateTopbarChrome === 'function') updateTopbarChrome();
  toast('Unlocked "' + itemLabel + '" for ' + cost + ' XP! Lifetime Altitude unchanged.');
  return true;
}

/* ---------- Daily Climb State, Ground Fade & Non-Backward Progress ---------- */
function getDailyClimbState(targetDate) {
  const k = targetDate || dkey();
  const ds = ensureDailyState(k);
  const ck = (state.checks && state.checks[k]) || {};
  const missMap = (state.missed && state.missed[k]) || {};
  const inProgMap = (state.inProgress && state.inProgress[k]) || {};
  const rawList = buildDaySchedule(k);
  const hiddenSet = new Set(ds.hiddenIds || []);

  // Auto-seed default essential cap on first open if user hasn't flagged essentials
  const essentialCap = Math.min(5, Math.max(1, +(state.profile && state.profile.essentialCap) || 3));
  let existingEssentials = 0;
  rawList.forEach(s => {
    if (hiddenSet.has(s.id)) return;
    if (ensureTaskMeta(s.id, s).essential) existingEssentials++;
  });
  if (existingEssentials === 0) {
    let assigned = 0;
    rawList.forEach(s => {
      if (hiddenSet.has(s.id) || s.isAutoFill || s.isGapInsert) return;
      if (assigned < essentialCap) {
        ensureTaskMeta(s.id, s).essential = true;
        assigned++;
      }
    });
  }

  const tasks = rawList.filter(s => !hiddenSet.has(s.id)).map(s => {
    const tm = ensureTaskMeta(s.id, s);
    const effort = getTaskEffort(s);
    const isDone = !!ck[s.id];
    const isSkipped = !!missMap[s.id];
    const isStarted = !isDone && !isSkipped && !!inProgMap[s.id];
    return Object.assign({}, s, {
      dur: (+s.dur || 30) + (+tm.extraDur || 0),
      meta: tm,
      effort,
      isDone,
      isSkipped,
      isStarted,
      essential: !!tm.essential,
      untimed: !!tm.untimed,
      isRest: !!tm.isRest,
      isWellbeing: !!tm.isWellbeing
    });
  });

  const openTasks = tasks.filter(t => !t.isDone && !t.isSkipped);
  const doneTasks = tasks.filter(t => t.isDone);
  const totalCount = tasks.length;
  const doneCount = doneTasks.length;

  const totalEffort = tasks.reduce((a, t) => a + t.effort, 0);
  const earnedEffort = doneTasks.reduce((a, t) => a + t.effort, 0);
  const factor = ds.lowCapacity
    ? (ds.moonTargetPct < 100 ? ds.moonTargetPct / 100 : 0.55)
    : (ds.moonTargetPct / 100);
  const targetEffort = Math.max(15, Math.round(totalEffort * factor));

  const essentials = tasks.filter(t => t.essential && !t.isSkipped);
  const essentialsOpen = essentials.filter(t => !t.isDone);

  let rawPct = 0;
  if (ds.restDay) {
    rawPct = 100;
  } else if (totalCount === 0 || openTasks.length === 0) {
    rawPct = totalCount === 0 ? 0 : 100;
  } else {
    rawPct = Math.min(100, Math.round((earnedEffort / targetEffort) * 100));
    // Essential tasks gate 100% completion unless low-capacity mode is turned on
    if (!ds.lowCapacity && essentialsOpen.length > 0 && rawPct >= 100) {
      rawPct = 95;
    }
  }

  // Never move progress backward even if tasks are added, trimmed, or moved
  const displayPct = Math.max(ds.highWaterPct || 0, rawPct);
  if (displayPct !== ds.highWaterPct) {
    ds.highWaterPct = displayPct;
  }

  // Non-linear ground fade: gone around ~50-55% of climb
  const groundOpacity = Math.max(0, Math.pow(1 - Math.min(1, displayPct / 55), 2.2));
  const t = displayPct / 100;
  const avatarX = +(10 + (84 - 10) * t).toFixed(1);
  const avatarY = +(82 - (82 - 18) * Math.pow(t, 0.85) - Math.sin(Math.PI * t) * 8).toFixed(1);

  // Pick single next task: Started > Wellbeing > Earliest open (never shaming overdue)
  let currentTask = openTasks.find(t => t.isStarted) || openTasks.find(t => t.isWellbeing) || openTasks[0] || null;

  const moonReached = ds.restDay || displayPct >= 100 || (totalCount > 0 && openTasks.length === 0);

  return {
    k,
    ds,
    tasks,
    openTasks,
    doneTasks,
    totalCount,
    doneCount,
    totalEffort,
    targetEffort,
    earnedEffort,
    essentialsOpen,
    displayPct,
    groundOpacity,
    avatarX,
    avatarY,
    currentTask,
    moonReached
  };
}

function getPaceWarning(tasks) {
  const openMins = (tasks || []).filter(t => !t.isDone && !t.isSkipped && !t.untimed).reduce((a, t) => a + (+t.dur || 30), 0);
  const hist = (state && state.metrics && Array.isArray(state.metrics.estVsActual)) ? state.metrics.estVsActual : [];
  let usualDayMins = 360;
  if (hist.length >= 3) {
    const avgRatio = hist.reduce((a, x) => a + (x.actual / Math.max(10, x.est)), 0) / hist.length;
    if (avgRatio > 1.25 && openMins > 260) {
      return `Your tasks usually take ~${Math.round(avgRatio * 100)}% of estimates. Consider "Today feels different" to keep things comfortable.`;
    }
  }
  if (openMins > usualDayMins) {
    return `Heads up: ${Math.round(openMins / 60 * 10) / 10}h still queued today. Feel free to park or move flexible items—no penalty.`;
  }
  return '';
}

/* ---------- Celebration Overlay (2–3s, Skippable, Respects Reduced Motion) ---------- */
const ACK_TEMPLATES = [
  t => `You finished "${t}" — steady climb.`,
  t => `"${t}" is done. You moved closer to the moon.`,
  t => `Nice follow-through on "${t}".`,
  t => `Another calm step forward — "${t}" complete.`,
  t => `Showing up worked: "${t}" checked off.`
];

function showMoonCelebration(opts) {
  opts = opts || {};
  const root = $('#celebrationRoot');
  if (celebrationTimer) { clearTimeout(celebrationTimer); celebrationTimer = null; }
  const tmpl = ACK_TEMPLATES[Math.floor(Math.random() * ACK_TEMPLATES.length)];
  const msg = tmpl(clip(opts.title || 'your task', 46));
  const reduced = isReducedMotion();

  if (state.profile && state.profile.auraAudio) {
    playAuraChime('complete');
    speakAura(msg);
  }

  boostAnimActive = !reduced;
  render();

  if (!root) {
    if (opts.onDone) opts.onDone();
    return;
  }

  const finish = () => {
    if (celebrationTimer) { clearTimeout(celebrationTimer); celebrationTimer = null; }
    boostAnimActive = false;
    root.innerHTML = '';
    if (opts.onDone) opts.onDone();
  };

  root.innerHTML = `
    <div class="celebration-overlay${reduced ? ' is-reduced' : ''}" role="dialog" aria-label="Task Completed">
      <div class="celebration-card">
        <span class="celebration-pill mono">+${opts.altAdded || 0} Altitude${opts.xpAdded ? ' · +' + opts.xpAdded + ' XP' : ''}</span>
        <h2>${esc(msg)}</h2>
        ${opts.bonusNotes && opts.bonusNotes.length ? `<p class="hint small" style="color:#CCFF00">${esc(opts.bonusNotes.join(' · '))}</p>` : ''}
        <button class="moon-sec-btn" type="button" id="skipCelebBtn">Skip</button>
      </div>
    </div>`;

  const skipBtn = $('#skipCelebBtn');
  if (skipBtn) skipBtn.onclick = finish;
  celebrationTimer = setTimeout(finish, reduced ? 1600 : 2500);
}

/* ---------- Task Lifecycle Transitions (Zero Penalty) ---------- */
function moonStartTask(slotId) {
  const k = dkey();
  const cs = getDailyClimbState(k);
  const slot = cs.tasks.find(t => t.id === slotId);
  if (!slot) return;
  const tm = ensureTaskMeta(slotId, slot);
  const alreadyStarted = !!slot.isStarted;

  state.inProgress = state.inProgress || {};
  const map = state.inProgress[k] = state.inProgress[k] || {};

  if (!alreadyStarted) {
    Object.keys(map).forEach(old => delete map[old]);
    map[slotId] = { startedAt: Date.now(), durMins: slot.dur || 30 };
    if (!tm.startedAt) {
      tm.startedAt = Date.now();
      const bonus = tm.moveCount >= 2 ? 10 : 5;
      const lbl = tm.moveCount >= 2 ? `Started tough task: ${clip(slot.title, 34)}` : `Started: ${clip(slot.title, 36)}`;
      awardXp(bonus, lbl, { allowAfterMoon: true });
      toast(tm.moveCount >= 2 ? `Brave start! +${bonus} XP bonus for tackling this one.` : `Started! +${bonus} XP for taking the first step.`);
    }
    if (typeof startLockinTicker === 'function' && !slot.untimed) startLockinTicker();
  }
  selectedTaskId = slotId;
  save();
  if (typeof updateTopbarChrome === 'function') updateTopbarChrome();
  render();
  openTaskFocusModal(slotId);
}

function openTaskFocusModal(slotId) {
  const root = $('#modalRoot');
  if (!root) return;

  function paint() {
    const cs = getDailyClimbState(dkey());
    const slot = cs.tasks.find(t => t.id === slotId);
    if (!slot) { root.innerHTML = ''; return; }
    const tm = ensureTaskMeta(slotId, slot);
    const subs = ensureTaskSubtasks(slot);
    const doneSub = subs.filter(x => x.done).length;
    const subPct = subs.length ? Math.round((doneSub / subs.length) * 100) : 0;

    root.innerHTML = `
      <div class="modal-backdrop" id="focusModalBackdrop">
        <div class="modal" id="taskFocusModal" data-slot-id="${esc(slot.id)}" role="dialog" aria-modal="true" aria-label="Task Focus Experience">
          <div class="hd">
            <div class="row" style="gap:6px;align-items:center">
              <span class="tag indigo">${slot.essential ? 'Essential' : 'Flexible'}</span>
              ${slot.isDone ? '<span class="tag good">Completed</span>' : ''}
              <span class="tag">${slot.untimed ? 'Untimed' : fmtMin(slotMin(slot)) + ' · ' + (slot.dur || 30) + 'm'}</span>
              ${!slot.untimed ? `
                <details class="extend-plus-menu">
                  <summary class="extend-plus-btn" title="Extend time" aria-label="Extend time">+</summary>
                  <div class="more-menu-pop extend-pop">
                    <button class="more-menu-item" type="button" data-act="moon-extend" data-id="${slot.id}" data-mins="15">+15m</button>
                    <button class="more-menu-item" type="button" data-act="moon-extend" data-id="${slot.id}" data-mins="30">+30m</button>
                    <button class="more-menu-item" type="button" data-act="moon-extend" data-id="${slot.id}" data-mins="60">+1h</button>
                  </div>
                </details>
              ` : ''}
              <span class="mono small" style="color:#CCFF00;margin-left:4px">+${slot.effort} XP</span>
            </div>
            <button class="more-trigger" type="button" id="focusCloseBtn" aria-label="Minimize">✕</button>
          </div>

          <div>
            <h2 style="margin-bottom:4px">${esc(slot.title.replace(/^Deep Block \d+:\s*/i, ''))}</h2>
            ${slot.detail ? `<p class="hint small">${esc(slot.detail)}</p>` : ''}
            ${tm.notes ? `<p class="small" style="margin-top:6px;white-space:pre-wrap;color:var(--ink)">${esc(tm.notes)}</p>` : ''}
          </div>

          <div class="card soft">
            <div class="hd">
              <span class="lab" style="margin:0">Sub-Tasks (${doneSub} of ${subs.length})</span>
              <span class="mono small" style="color:#4ADE80">${subPct}%</span>
            </div>
            <div class="bar good"><i style="width:${subPct}%"></i></div>
            <ul class="subtask-list">
              ${subs.length ? subs.map(st => `
                <li class="subtask-row">
                  <label class="subtask-label">
                    <input type="checkbox" data-sub-chk="${esc(st.id)}" ${st.done ? 'checked' : ''}>
                    <span class="${st.done ? 'is-done' : ''}">${esc(st.text)}</span>
                  </label>
                  <button class="minus-btn" type="button" data-sub-del="${esc(st.id)}" title="Remove sub-task">−</button>
                </li>
              `).join('') : '<li class="hint small">No sub-tasks yet—add a tiny step below.</li>'}
            </ul>
            <form class="inline" id="subAddForm" style="margin-top:4px">
              <input type="text" id="subAddIn" placeholder="Add a small sub-task…" autocomplete="off" required>
              <button class="btn xs" type="submit">Add</button>
            </form>
          </div>

          <div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;width:100%">
            <div class="row" style="gap:6px;align-items:center;flex-wrap:wrap">
              ${slot.isDone ? `
                <button class="moon-sec-btn uncomplete-btn" type="button" data-id="${esc(slotId)}" id="focusUncompleteBtn">Mark Not Complete</button>
              ` : `
                <button class="complete-btn icon-complete-btn is-armed" type="button" data-id="${esc(slotId)}" id="focusCompleteBtn" title="Complete task" aria-label="Complete task">✓</button>
                <button class="moon-sec-btn icon-act-btn" type="button" id="focusNotNowBtn" title="Not now" aria-label="Not now">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>
                </button>
              `}
              <button class="moon-sec-btn" type="button" id="focusMinBtn">Minimize</button>
            </div>
            <button class="moon-sec-btn icon-act-btn edit-corner-btn" type="button" id="focusEditBtn" title="Edit task" aria-label="Edit task">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>
            </button>
          </div>
        </div>
      </div>`;

    $('#focusModalBackdrop').onclick = e => { if (e.target.id === 'focusModalBackdrop') { root.innerHTML = ''; render(); } };
    $('#focusCloseBtn').onclick = () => { root.innerHTML = ''; render(); };
    $('#focusMinBtn').onclick = () => { root.innerHTML = ''; render(); };
    const focusCompleteBtn = $('#focusCompleteBtn');
    if (focusCompleteBtn) focusCompleteBtn.onclick = () => { root.innerHTML = ''; moonCompleteTask(slotId); };
    const focusUncompleteBtn = $('#focusUncompleteBtn');
    if (focusUncompleteBtn) focusUncompleteBtn.onclick = () => { root.innerHTML = ''; moonUncompleteTask(slotId); };
    $('#focusEditBtn').onclick = () => { openEditTaskModal(slotId); };
    const focusNotNowBtn = $('#focusNotNowBtn');
    if (focusNotNowBtn) focusNotNowBtn.onclick = () => { openNotNowModal(slotId); };

    root.querySelectorAll('[data-sub-chk]').forEach(chk => {
      chk.onchange = () => {
        const sub = subs.find(x => x.id === chk.dataset.subChk);
        if (sub) {
          sub.done = chk.checked;
          save();
          if (sub.done && state.profile && state.profile.auraAudio) playAuraChime('complete');
          paint();
        }
      };
    });

    root.querySelectorAll('[data-sub-del]').forEach(btn => {
      btn.onclick = () => {
        tm.subtasks = subs.filter(x => x.id !== btn.dataset.subDel);
        save();
        paint();
      };
    });

    const addForm = $('#subAddForm');
    if (addForm) {
      addForm.onsubmit = e => {
        e.preventDefault();
        const v = $('#subAddIn').value.trim();
        if (!v) return;
        subs.push({ id: rid(), text: v, done: false });
        save();
        paint();
      };
    }
  }
  paint();
}

function openEditTaskModal(slotId) {
  const root = $('#modalRoot');
  const k = dkey();
  const cs = getDailyClimbState(k);
  const slot = cs.tasks.find(t => t.id === slotId);
  if (!root || !slot) return;
  const tm = ensureTaskMeta(slotId, slot);
  const subs = ensureTaskSubtasks(slot).map(x => Object.assign({}, x));

  function paint(draft) {
    draft = draft || {
      title: slot.title || '',
      detail: slot.detail || '',
      notes: tm.notes || '',
      time: minToHHMM(slotMin(slot)),
      dur: slot.dur || 30,
      essential: !!tm.essential,
      untimed: !!tm.untimed,
      isRest: !!tm.isRest
    };
    root.innerHTML = `
      <div class="modal-backdrop" id="editTaskBackdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-label="Edit Task Details">
          <div class="hd">
            <div><p class="eyebrow">Task Editor</p><h2>Edit Task Details</h2></div>
            <button class="more-trigger" type="button" data-act="close-modal">✕</button>
          </div>
          <form class="stack" id="editTaskForm" style="gap:10px">
            <div>
              <label class="lab" for="etTitle">Task Name</label>
              <input type="text" id="etTitle" value="${esc(draft.title)}" required>
            </div>
            <div>
              <label class="lab" for="etDetail">Summary / Context</label>
              <input type="text" id="etDetail" value="${esc(draft.detail)}" placeholder="Short context">
            </div>
            <div>
              <label class="lab" for="etNotes">Expanded Notes</label>
              <textarea id="etNotes" rows="2" placeholder="Links, steps, or notes for when you open Start…">${esc(draft.notes)}</textarea>
            </div>
            <div class="grid-2 equal" style="gap:10px">
              <div>
                <label class="lab" for="etTime">Start Time</label>
                <input type="time" id="etTime" value="${esc(draft.time)}">
              </div>
              <div>
                <label class="lab" for="etDur">Time Allotment (minutes)</label>
                <input type="number" id="etDur" min="5" max="360" value="${esc(draft.dur)}">
              </div>
            </div>
            <div class="row" style="gap:8px;flex-wrap:wrap">
              <label class="trigger-pill"><input type="checkbox" id="etEss" ${draft.essential ? 'checked' : ''}><span>Essential Today</span></label>
              <label class="trigger-pill"><input type="checkbox" id="etUntimed" ${draft.untimed ? 'checked' : ''}><span>Untimed</span></label>
              <label class="trigger-pill"><input type="checkbox" id="etRest" ${draft.isRest ? 'checked' : ''}><span>Rest Block</span></label>
            </div>
            <div class="card soft">
              <span class="lab">Sub-Tasks (${subs.length})</span>
              <ul class="subtask-list">
                ${subs.map((st, idx) => `
                  <li class="subtask-row">
                    <input type="text" data-et-sub="${idx}" value="${esc(st.text)}" style="min-height:32px;padding:4px 8px">
                    <button class="minus-btn" type="button" data-et-del="${idx}" title="Remove">−</button>
                  </li>
                `).join('')}
              </ul>
              <div class="inline" style="margin-top:4px">
                <input type="text" id="etNewSubIn" placeholder="Add sub-task…">
                <button class="moon-sec-btn" type="button" id="etAddSubBtn">+ Add</button>
              </div>
            </div>
            <div class="row" style="justify-content:flex-end;gap:8px">
              <button class="moon-sec-btn" type="button" data-act="close-modal">Cancel</button>
              <button class="btn" type="submit">Save Changes</button>
            </div>
          </form>
        </div>
      </div>`;

    const captureDraft = () => ({
      title: ($('#etTitle') && $('#etTitle').value) || '',
      detail: ($('#etDetail') && $('#etDetail').value) || '',
      notes: ($('#etNotes') && $('#etNotes').value) || '',
      time: ($('#etTime') && $('#etTime').value) || '09:00',
      dur: Math.max(5, +($('#etDur') && $('#etDur').value) || 30),
      essential: !!($('#etEss') && $('#etEss').checked),
      untimed: !!($('#etUntimed') && $('#etUntimed').checked),
      isRest: !!($('#etRest') && $('#etRest').checked)
    });

    root.querySelectorAll('[data-et-sub]').forEach(inp => {
      inp.oninput = () => {
        const idx = +inp.dataset.etSub;
        if (subs[idx]) subs[idx].text = inp.value;
      };
    });
    root.querySelectorAll('[data-et-del]').forEach(btn => {
      btn.onclick = () => {
        const d = captureDraft();
        subs.splice(+btn.dataset.etDel, 1);
        paint(d);
      };
    });
    $('#etAddSubBtn').onclick = () => {
      const d = captureDraft();
      const v = ($('#etNewSubIn') && $('#etNewSubIn').value.trim()) || '';
      if (v) subs.push({ id: rid(), text: v, done: false });
      paint(d);
    };
    $('#editTaskBackdrop').onclick = e => { if (e.target.id === 'editTaskBackdrop') root.innerHTML = ''; };
    $('#editTaskForm').onsubmit = e => {
      e.preventDefault();
      const d = captureDraft();
      const cleanTitle = d.title.trim();
      if (!cleanTitle) return;

      state.customSlots = state.customSlots || [];
      let rawSlot = state.customSlots.find(x => x.id === slotId);
      let targetId = slotId;

      if (!rawSlot) {
        const ds = ensureDailyState(k);
        if (ds.hiddenIds.indexOf(slotId) < 0) ds.hiddenIds.push(slotId);
        targetId = 'edit_' + rid();
        rawSlot = {
          id: targetId,
          t: minToHHMM(mins(d.time) - (state.shift || 0)),
          dur: d.dur,
          specificDate: k,
          isOneOff: true,
          title: cleanTitle,
          detail: d.detail.trim(),
          agent: slot.agent || 'anchor'
        };
        state.customSlots.push(rawSlot);
        if (state.inProgress && state.inProgress[k] && state.inProgress[k][slotId]) {
          state.inProgress[k][targetId] = state.inProgress[k][slotId];
          delete state.inProgress[k][slotId];
        }
        if (selectedTaskId === slotId) selectedTaskId = targetId;
      } else {
        rawSlot.title = cleanTitle;
        rawSlot.detail = d.detail.trim();
        rawSlot.t = minToHHMM(mins(d.time) - (state.shift || 0));
        rawSlot.dur = d.dur;
        if (state.postponed && state.postponed[k]) delete state.postponed[k][slotId];
      }

      const ntm = ensureTaskMeta(targetId, rawSlot);
      ntm.essential = d.essential;
      ntm.untimed = d.untimed;
      ntm.isRest = d.isRest;
      ntm.notes = d.notes.trim();
      ntm.extraDur = 0;
      ntm.subtasks = subs.filter(x => x && x.text && x.text.trim());

      state.customSlots.sort((a, b) => mins(a.t) - mins(b.t));
      save();
      root.innerHTML = '';
      render();
      toast('Task updated.');
    };
  }
  paint();
}

function moonCompleteTask(slotId) {
  const k = dkey();
  const csBefore = getDailyClimbState(k);
  const slot = csBefore.tasks.find(t => t.id === slotId);
  if (!slot) return;
  const tm = ensureTaskMeta(slotId, slot);

  state.checks = state.checks || {};
  const ck = state.checks[k] = state.checks[k] || {};
  if (ck[slotId]) return;
  ck[slotId] = true;
  tm.completedAt = Date.now();
  if (state.inProgress && state.inProgress[k]) delete state.inProgress[k][slotId];
  if (state.missed && state.missed[k]) delete state.missed[k][slotId];
  if (typeof stopLockinTicker === 'function') stopLockinTicker();

  // Track estimated vs actual duration
  if (tm.startedAt && !slot.untimed) {
    const act = Math.max(1, Math.round((Date.now() - tm.startedAt) / 60000));
    tm.actualMins = act;
    state.metrics = state.metrics || {};
    state.metrics.estVsActual = state.metrics.estVsActual || [];
    state.metrics.estVsActual.push({ est: +slot.dur || 30, actual: act });
    if (state.metrics.estVsActual.length > 40) state.metrics.estVsActual.shift();
  }

  let effort = getTaskEffort(slot);
  const inWindow = !slot.untimed && nowMin() <= (slotMin(slot) + (+slot.dur || 30));
  const extraBonus = [];
  if (inWindow) {
    effort += 10;
    extraBonus.push('On-time window +10 XP');
  }

  prevDisplayPct = csBefore.displayPct;
  const res = awardXp(effort, `Completed: ${clip(slot.title, 38)}`, { slotId });
  const bonusNotes = extraBonus.concat(res.bonusNotes || []);
  save();
  if (typeof updateTopbarChrome === 'function') updateTopbarChrome();

  getDailyClimbState(k);
  save();

  const finishFlow = () => {
    propelling = false;
    selectedTaskId = null;
    const latest = getDailyClimbState(k);
    if (latest.openTasks.length === 0) {
      easterEggMode = null;
      landingReplayKey++;
      if (state.profile && state.profile.auraAudio) playAuraChime('complete');
      render();
      return;
    }
    showMoonCelebration({
      title: slot.title,
      altAdded: res.altAdded,
      xpAdded: res.xpAdded,
      bonusNotes,
      onDone: () => {
        const curLatest = getDailyClimbState(k);
        if (curLatest.moonReached && !curLatest.ds.dayClosed) {
          if (!curLatest.ds.tomorrowPlanned) openPlanTomorrowModal(false);
          else openDayCompleteModal(false);
        } else {
          render();
        }
      }
    });
  };

  if (propelTimer) { clearTimeout(propelTimer); propelTimer = null; }
  if (isReducedMotion()) {
    finishFlow();
    return;
  }

  // Trigger visible rocket propulsion blast straight upward before celebration overlay
  selectedTaskId = slotId;
  propelling = true;
  if (state.profile && state.profile.auraAudio) playAuraChime('tap');
  render();
  propelTimer = setTimeout(() => {
    propelTimer = null;
    finishFlow();
  }, 950);
}

function moonUncompleteTask(slotId) {
  const k = dkey();
  const ds = ensureDailyState(k);
  if (!state.checks || !state.checks[k] || !state.checks[k][slotId]) return;
  const cs = getDailyClimbState(k);
  const slot = cs.tasks.find(t => t.id === slotId);
  const tm = ensureTaskMeta(slotId, slot);

  delete state.checks[k][slotId];
  tm.completedAt = 0;
  expandedDoneIds.delete(slotId);
  ds.dayClosed = false;
  ds.highWaterPct = 0;
  selectedTaskId = null;

  getDailyClimbState(k);
  save();
  if (typeof updateTopbarChrome === 'function') updateTopbarChrome();
  render();
  toast('Marked "' + clip((slot && slot.title) || 'Task', 32) + '" as not complete.');
}

function moonExtendTask(slotId, addMins) {
  const k = dkey();
  const cs = getDailyClimbState(k);
  const slot = cs.tasks.find(t => t.id === slotId);
  if (!slot) return;
  const tm = ensureTaskMeta(slotId, slot);
  tm.extendCount = (tm.extendCount || 0) + 1;

  if (tm.extendCount > 3) {
    openExtendLimitModal(slotId);
    return;
  }

  tm.extraDur = (tm.extraDur || 0) + (+addMins || 15);
  save();
  render();
  const openFocus = $('#taskFocusModal');
  if (openFocus && openFocus.dataset.slotId === slotId) openTaskFocusModal(slotId);
  toast(`Extended "${clip(slot.title, 32)}" by +${addMins}m — zero penalty.`);
}

function openExtendLimitModal(slotId) {
  const root = $('#modalRoot');
  const cs = getDailyClimbState(dkey());
  const slot = cs.tasks.find(t => t.id === slotId);
  if (!root || !slot) return;
  root.innerHTML = `
    <div class="modal-backdrop" id="extBackdrop">
      <div class="modal" role="dialog" aria-modal="true" aria-label="Adjust Task">
        <div class="hd">
          <div><p class="eyebrow">Gentle Check-In</p><h2>Extended 3 times</h2></div>
          <button class="more-trigger" type="button" data-act="close-modal">✕</button>
        </div>
        <p class="hint">Sometimes "${esc(slot.title)}" just needs to be smaller or moved to a better window. Zero penalty either way:</p>
        <div class="stack" style="gap:8px">
          <button class="btn" type="button" id="extSplitBtn">Break into smaller 2-minute steps</button>
          <button class="moon-sec-btn" type="button" id="extMoveBtn">Move to another time or day</button>
        </div>
      </div>
    </div>`;
  $('#extBackdrop').onclick = e => { if (e.target.id === 'extBackdrop') root.innerHTML = ''; };
  $('#extSplitBtn').onclick = () => { root.innerHTML = ''; splitTaskIntoSteps(slotId, 'too_big'); };
  $('#extMoveBtn').onclick = () => { root.innerHTML = ''; openNotNowModal(slotId); };
}

function splitTaskIntoSteps(slotId, reason) {
  const k = dkey();
  const cs = getDailyClimbState(k);
  const slot = cs.tasks.find(t => t.id === slotId);
  if (!slot) return;
  const ds = ensureDailyState(k);
  if (ds.hiddenIds.indexOf(slotId) < 0) ds.hiddenIds.push(slotId);
  if (state.inProgress && state.inProgress[k]) delete state.inProgress[k][slotId];

  const baseMin = slotMin(slot);
  const parts = [
    { suffix: '2-Min Opening Step (Just start)', dur: 10 },
    { suffix: 'Core Focus Chunk', dur: Math.max(15, Math.round((+slot.dur || 30) / 2)) }
  ];
  state.customSlots = state.customSlots || [];
  const createdIds = [];
  parts.forEach((pt, idx) => {
    const nid = 'split_' + rid();
    createdIds.push(nid);
    state.customSlots.push({
      id: nid,
      t: minToHHMM(baseMin - (state.shift || 0) + idx * 20),
      dur: pt.dur,
      specificDate: k,
      isOneOff: true,
      title: `${clip(slot.title, 28)} — ${pt.suffix}`,
      detail: `Broken down cleanly (${reason || 'smaller step'})`,
      agent: slot.agent || 'anchor'
    });
    ensureTaskMeta(nid).essential = idx === 0 && !!ensureTaskMeta(slotId).essential;
    ensureTaskMeta(nid).effortXp = idx === 0 ? 15 : 25;
  });
  state.customSlots.sort((a, b) => mins(a.t) - mins(b.t));
  state.metrics.reschedules = (+state.metrics.reschedules || 0) + 1;
  save();
  getDailyClimbState(k); // re-clamp highWaterPct so progress never drops
  save();
  render();
  toast('Split into 2 calmer steps — starting with the 2-minute opener.');
}

function openTooMuchModal(slotId) {
  const root = $('#modalRoot');
  const cs = getDailyClimbState(dkey());
  const slot = cs.tasks.find(t => t.id === slotId);
  if (!root || !slot) return;
  let why = 'too_big';
  root.innerHTML = `
    <div class="modal-backdrop" id="tmBackdrop">
      <div class="modal" role="dialog" aria-modal="true" aria-label="Task feels like too much">
        <div class="hd">
          <div><p class="eyebrow">No Penalty · Adjust Safely</p><h2>"${esc(clip(slot.title, 34))}" feels like too much</h2></div>
          <button class="more-trigger" type="button" data-act="close-modal">✕</button>
        </div>
        <div>
          <span class="lab">What feels off right now?</span>
          <div class="row" style="gap:6px" id="whyGroup">
            <button class="why-chip is-on" type="button" data-why="too_big">Too big</button>
            <button class="why-chip" type="button" data-why="wrong_time">Wrong time</button>
            <button class="why-chip" type="button" data-why="low_energy">Low energy</button>
          </div>
        </div>
        <div class="stack" style="gap:8px;margin-top:4px">
          <button class="btn" type="button" id="tmBreakBtn">Break into smaller steps</button>
          <button class="moon-sec-btn" type="button" id="tmMoveBtn">Move to another time or day</button>
          <button class="moon-sec-btn" type="button" id="tmLowCapBtn">Switch on "Today feels different" (Lighten day)</button>
        </div>
      </div>
    </div>`;
  $('#tmBackdrop').onclick = e => { if (e.target.id === 'tmBackdrop') root.innerHTML = ''; };
  root.querySelectorAll('[data-why]').forEach(b => {
    b.onclick = () => {
      why = b.dataset.why;
      root.querySelectorAll('[data-why]').forEach(x => x.classList.toggle('is-on', x === b));
    };
  });
  $('#tmBreakBtn').onclick = () => { root.innerHTML = ''; splitTaskIntoSteps(slotId, why); };
  $('#tmMoveBtn').onclick = () => { root.innerHTML = ''; openNotNowModal(slotId); };
  $('#tmLowCapBtn').onclick = () => { root.innerHTML = ''; openLowCapacityModal(); };
}

function executeNotNowChoice(slotId, choice) {
  const k = dkey();
  const cs = getDailyClimbState(k);
  const slot = cs.tasks.find(t => t.id === slotId);
  if (!slot) return;
  const tm = ensureTaskMeta(slotId, slot);
  tm.moveCount = (tm.moveCount || 0) + 1;
  state.metrics.reschedules = (+state.metrics.reschedules || 0) + 1;

  // Snapshot for 1-tap undo
  const snapshot = {
    checks: JSON.parse(JSON.stringify(state.checks)),
    postponed: JSON.parse(JSON.stringify(state.postponed)),
    deferred: JSON.parse(JSON.stringify(state.deferred)),
    dailyState: JSON.parse(JSON.stringify(state.dailyState)),
    customSlots: JSON.parse(JSON.stringify(state.customSlots)),
    parking: JSON.parse(JSON.stringify(state.parking)),
    taskMeta: JSON.parse(JSON.stringify(state.taskMeta))
  };

  let label = '';
  if (choice === 'later_today') {
    state.postponed = state.postponed || {};
    const pm = state.postponed[k] = state.postponed[k] || {};
    pm[slotId] = { shiftMins: ((pm[slotId] && pm[slotId].shiftMins) || 0) + 120 };
    if (state.inProgress && state.inProgress[k]) delete state.inProgress[k][slotId];
    label = `Moved "${clip(slot.title, 26)}" to later today`;
  } else if (choice === 'tomorrow' || choice === 'this_week' || choice === 'next_week') {
    const delta = choice === 'tomorrow' ? 1 : choice === 'this_week' ? 3 : 7;
    const ds = ensureDailyState(k);
    if (ds.hiddenIds.indexOf(slotId) < 0) ds.hiddenIds.push(slotId);
    if (state.inProgress && state.inProgress[k]) delete state.inProgress[k][slotId];
    const targetDay = addDaysYmd(k, delta);
    const nid = 'mv_' + rid();
    state.customSlots = state.customSlots || [];
    state.customSlots.push({
      id: nid,
      t: slot.t || '09:00',
      dur: slot.dur || 30,
      specificDate: targetDay,
      isOneOff: true,
      title: slot.title,
      detail: slot.detail || 'Moved cleanly',
      agent: slot.agent || 'anchor'
    });
    const ntm = ensureTaskMeta(nid, slot);
    ntm.moveCount = tm.moveCount;
    ntm.rolloverCount = (tm.rolloverCount || 0) + 1;
    state.customSlots.sort((a, b) => mins(a.t) - mins(b.t));
    label = `Moved "${clip(slot.title, 26)}" to ${delta === 1 ? 'tomorrow' : targetDay}`;
  } else if (choice === 'park') {
    const ds = ensureDailyState(k);
    if (ds.hiddenIds.indexOf(slotId) < 0) ds.hiddenIds.push(slotId);
    if (state.inProgress && state.inProgress[k]) delete state.inProgress[k][slotId];
    state.parking = state.parking || [];
    state.parking.push({ id: rid(), t: slot.title, d: k, ts: Date.now(), slotData: { dur: slot.dur || 30, agent: slot.agent || 'anchor', detail: slot.detail || '' } });
    label = `Parked "${clip(slot.title, 26)}" in Brain Dump`;
  }

  lastUndoAction = { label, snapshot };
  getDailyClimbState(k);
  save();
  if (typeof updateTopbarChrome === 'function') updateTopbarChrome();
  render();
}

function undoLastMove() {
  if (!lastUndoAction || !lastUndoAction.snapshot) return;
  const s = lastUndoAction.snapshot;
  state.checks = s.checks;
  state.postponed = s.postponed;
  state.deferred = s.deferred;
  state.dailyState = s.dailyState;
  state.customSlots = s.customSlots;
  state.parking = s.parking;
  state.taskMeta = s.taskMeta;
  lastUndoAction = null;
  save();
  if (typeof updateTopbarChrome === 'function') updateTopbarChrome();
  render();
  toast('Undone — calendar restored.');
}

function openNotNowModal(slotId) {
  const root = $('#modalRoot');
  const cs = getDailyClimbState(dkey());
  const slot = cs.tasks.find(t => t.id === slotId);
  if (!root || !slot) return;
  let why = 'too_big';
  let chosen = 'later_today';
  const k = dkey();
  const previews = {
    later_today: `Shifts to ${fmtMin(slotMin(slot) + 120)} today. Progress stays where it is.`,
    tomorrow: `Removes from today's climb and places cleanly on tomorrow (${addDaysYmd(k, 1)}).`,
    this_week: `Moves to later this week (${addDaysYmd(k, 3)}) so today breathes easier.`,
    next_week: `Moves to next week (${addDaysYmd(k, 7)}) — zero penalty.`,
    split: `Breaks "${clip(slot.title, 28)}" into a tiny 2-minute opening step + calm chunk.`,
    low_cap: `Opens "Today feels different" so you can lower today's moon target or take a Rest Day.`,
    park: `Moves off the calendar into your Parked / Brain Dump list (never deleted outright).`,
    skip_wb: `Skips today's wellbeing step with zero penalty.`
  };
  function paint() {
    const opts = [
      ['later_today', 'Later today (+2 hours)'],
      ['tomorrow', 'Tomorrow'],
      ['this_week', 'Later this week (+3 days)'],
      ['next_week', 'Next week (+7 days)'],
      ['split', 'Break into smaller steps'],
      ['low_cap', 'Lighten today ("Today feels different")'],
      ['park', 'Remove from calendar (Park in list)']
    ];
    if (slot.isWellbeing) opts.push(['skip_wb', 'Skip wellbeing today (no penalty)']);
    root.innerHTML = `
      <div class="modal-backdrop" id="nnBackdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-label="Adjust or reschedule without penalty">
          <div class="hd">
            <div><p class="eyebrow">Not Now · Zero Penalty</p><h2>Adjust "${esc(clip(slot.title, 32))}"</h2></div>
            <button class="more-trigger" type="button" data-act="close-modal">✕</button>
          </div>
          <div>
            <span class="lab">What's making it tough right now?</span>
            <div class="row" style="gap:6px">
              <button class="why-chip${why === 'too_big' ? ' is-on' : ''}" type="button" data-why="too_big" style="width:auto">Too big</button>
              <button class="why-chip${why === 'wrong_time' ? ' is-on' : ''}" type="button" data-why="wrong_time" style="width:auto">Wrong time</button>
              <button class="why-chip${why === 'low_energy' ? ' is-on' : ''}" type="button" data-why="low_energy" style="width:auto">Low energy</button>
            </div>
          </div>
          <div class="stack" style="gap:6px">
            ${opts.map(([val, lbl]) => `
              <button class="why-chip${chosen === val ? ' is-on' : ''}" type="button" data-nn="${val}">${lbl}</button>
            `).join('')}
          </div>
          <div class="card soft">
            <span class="lab">Preview</span>
            <p class="small">${esc(previews[chosen])}</p>
          </div>
          <div class="row" style="justify-content:flex-end;gap:8px">
            <button class="moon-sec-btn" type="button" data-act="close-modal">Cancel</button>
            <button class="btn" type="button" id="nnConfirmBtn">Apply Change</button>
          </div>
        </div>
      </div>`;
    $('#nnBackdrop').onclick = e => { if (e.target.id === 'nnBackdrop') root.innerHTML = ''; };
    root.querySelectorAll('[data-why]').forEach(b => {
      b.onclick = () => { why = b.dataset.why; paint(); };
    });
    root.querySelectorAll('[data-nn]').forEach(b => {
      b.onclick = () => { chosen = b.dataset.nn; paint(); };
    });
    $('#nnConfirmBtn').onclick = () => {
      root.innerHTML = '';
      if (chosen === 'split') splitTaskIntoSteps(slotId, why);
      else if (chosen === 'low_cap') openLowCapacityModal();
      else if (chosen === 'skip_wb') moonSkipWellbeing(slotId);
      else executeNotNowChoice(slotId, chosen);
    };
  }
  paint();
}

function moonSkipWellbeing(slotId) {
  const wk = wkey();
  state.wellbeingSkips = state.wellbeingSkips || {};
  const count = (state.wellbeingSkips[wk] || 0) + 1;
  state.wellbeingSkips[wk] = count;
  const k = dkey();
  state.missed = state.missed || {};
  state.missed[k] = state.missed[k] || {};
  state.missed[k][slotId] = true;
  state.metrics.skips = (+state.metrics.skips || 0) + 1;
  save();

  if (count >= 2) {
    const root = $('#modalRoot');
    if (root) {
      root.innerHTML = `
        <div class="modal-backdrop" id="wbBackdrop">
          <div class="modal" role="dialog" aria-modal="true" aria-label="Gentle Check-In">
            <div class="hd">
              <div><p class="eyebrow">Gentle Check-In</p><h2>Checking in on you</h2></div>
              <button class="more-trigger" type="button" data-act="close-modal">✕</button>
            </div>
            <p class="hint">You skipped a wellbeing step twice this week—totally okay, zero penalty. If things feel heavy right now, real human support is always available:</p>
            <div class="card soft" style="border-left:3px solid #CCFF00">
              <b>Free, Confidential Support (US)</b>
              <p class="hint small">Call or text <b>988</b> anytime for the Suicide &amp; Crisis Lifeline, or consider a Rest Day.</p>
              <div class="row" style="margin-top:6px">
                <a class="btn sm" href="tel:988">Call / Text 988</a>
                <a class="moon-sec-btn" href="https://988lifeline.org/" target="_blank" rel="noopener">988lifeline.org ↗</a>
              </div>
            </div>
            <div class="row" style="justify-content:flex-end">
              <button class="btn sm" type="button" id="wbRestBtn">Take a Rest Day</button>
              <button class="moon-sec-btn" type="button" data-act="close-modal">Back to Climb</button>
            </div>
          </div>
        </div>`;
      $('#wbBackdrop').onclick = e => { if (e.target.id === 'wbBackdrop') root.innerHTML = ''; };
      $('#wbRestBtn').onclick = () => { root.innerHTML = ''; activateRestDay(); };
    }
  } else {
    toast('Skipped wellbeing step today — zero penalty.');
  }
  render();
}

function activateRestDay() {
  const k = dkey();
  const ds = ensureDailyState(k);
  ds.restDay = true;
  ds.highWaterPct = 100;
  state.metrics.restDays = (+state.metrics.restDays || 0) + 1;
  recordActiveDay(k);
  awardXp(25, 'Intentional Rest Day', { allowAfterMoon: true });
  save();
  if (typeof updateTopbarChrome === 'function') updateTopbarChrome();
  openDayCompleteModal(false);
}

function openLowCapacityModal() {
  const root = $('#modalRoot');
  const k = dkey();
  const ds = ensureDailyState(k);
  const cs = getDailyClimbState(k);
  if (!root) return;

  const trimmedSet = new Set(ds.hiddenIds || []);
  let lowCap = true;
  let targetPct = ds.moonTargetPct < 100 ? ds.moonTargetPct : 55;

  function paint() {
    const allToday = buildDaySchedule(k);
    root.innerHTML = `
      <div class="modal-backdrop" id="lcBackdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-label="Today Feels Different">
          <div class="hd">
            <div><p class="eyebrow">Low-Capacity Mode · No Guilt</p><h2>Today feels different</h2></div>
            <button class="more-trigger" type="button" data-act="close-modal">✕</button>
          </div>
          <p class="hint small">Lower today's moon target and trim items off your agenda so today can still end in a clean win.</p>
          <div class="card soft">
            <div class="hd">
              <label class="lab" style="margin:0">Adjusted Moon Target</label>
              <b class="mono" style="color:#CCFF00" id="lcPctLbl">${targetPct}% of effort</b>
            </div>
            <input type="range" min="30" max="100" step="5" value="${targetPct}" id="lcRange">
          </div>
          <div>
            <span class="lab">Uncheck tasks to lighten today (moves to Parked, never lowers climb)</span>
            <ul class="list" style="max-height:34vh;overflow-y:auto">
              ${allToday.map(s => `
                <li>
                  <label class="chk" style="min-width:30px;min-height:30px">
                    <input type="checkbox" data-lc-keep="${esc(s.id)}" ${!trimmedSet.has(s.id) ? 'checked' : ''}>
                  </label>
                  <div><b>${esc(s.title)}</b><span class="hint small mono" style="margin-left:6px">${s.dur || 30}m</span></div>
                </li>
              `).join('')}
            </ul>
          </div>
          <div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
            <div class="row" style="gap:6px;flex-wrap:wrap">
              <button class="moon-sec-btn" type="button" id="lcRestBtn">😴 Take a Rest Day (Counts as Complete)</button>
              <button class="moon-sec-btn" type="button" id="lcFreshBtn">↺ Start Fresh (Reset to 0)</button>
            </div>
            <div class="row" style="gap:8px">
              <button class="moon-sec-btn" type="button" id="lcResetNormal">Reset Full Day</button>
              <button class="btn" type="button" id="lcApplyBtn">Save Light Plan</button>
            </div>
          </div>
        </div>
      </div>`;
    $('#lcBackdrop').onclick = e => { if (e.target.id === 'lcBackdrop') root.innerHTML = ''; };
    $('#lcRange').oninput = e => {
      targetPct = +e.target.value;
      $('#lcPctLbl').textContent = targetPct + '% of effort';
    };
    root.querySelectorAll('[data-lc-keep]').forEach(chk => {
      chk.onchange = () => {
        if (chk.checked) trimmedSet.delete(chk.dataset.lcKeep);
        else trimmedSet.add(chk.dataset.lcKeep);
      };
    });
    $('#lcRestBtn').onclick = () => { root.innerHTML = ''; activateRestDay(); };
    $('#lcFreshBtn').onclick = () => {
      root.innerHTML = '';
      resetDayCompletions(dkey());
      toast('Today reset to 0 tasks completed — Lifetime Altitude & XP kept.');
    };
    $('#lcResetNormal').onclick = () => {
      ds.lowCapacity = false;
      ds.moonTargetPct = 100;
      ds.hiddenIds = [];
      save();
      root.innerHTML = '';
      render();
      toast('Restored full daily target.');
    };
    $('#lcApplyBtn').onclick = () => {
      ds.lowCapacity = lowCap;
      ds.moonTargetPct = targetPct;
      ds.hiddenIds = Array.from(trimmedSet);
      state.metrics.lowCapDays = (+state.metrics.lowCapDays || 0) + 1;
      getDailyClimbState(k); // re-clamp highWaterPct upward only
      save();
      root.innerHTML = '';
      render();
      toast(`Lighter moon set (${targetPct}%) — you've got this.`);
    };
  }
  paint();
}

/* ---------- Planning Tomorrow (~2 Min Guided Flow) ---------- */
function openPlanTomorrowModal(isPartial) {
  const root = $('#modalRoot');
  const k = dkey();
  const tmrw = addDaysYmd(k, 1);
  const ds = ensureDailyState(k);
  const cs = getDailyClimbState(k);

  // Pre-fill rolled-over flexible tasks + recurring/tomorrow blocks + rest buffer
  const rollovers = cs.openTasks.filter(t => !t.essential).slice(0, 3);
  const modTasks = [];
  (state.enabledModules || []).slice(0, 2).forEach(mid => {
    const m = MODULE_CATALOG.find(x => x.id === mid);
    if (m && m.sampleTasks && m.sampleTasks[0]) modTasks.push(m.sampleTasks[0]);
  });

  if (!root) { openDayCompleteModal(isPartial); return; }

  const selectedRolls = new Set(rollovers.map(r => r.id));

  root.innerHTML = `
    <div class="modal-backdrop" id="ptBackdrop">
      <div class="modal" role="dialog" aria-modal="true" aria-label="Plan Tomorrow">
        <div class="hd">
          <div><p class="eyebrow">2-Minute Closing Loop</p><h2>Plan Tomorrow (${esc(tmrw)})</h2></div>
          <button class="more-trigger" type="button" data-act="close-modal">✕</button>
        </div>
        <p class="hint small">Carry forward flexible items calmly with built-in buffer and a real rest block.</p>
        ${rollovers.length ? `
          <div>
            <span class="lab">Flexible Rollovers</span>
            <ul class="list">
              ${rollovers.map(r => `
                <li>
                  <label class="chk" style="min-width:28px;min-height:28px"><input type="checkbox" data-pt-roll="${esc(r.id)}" checked></label>
                  <div><b>${esc(r.title)}</b> <span class="hint small mono">${r.dur || 30}m</span></div>
                </li>
              `).join('')}
            </ul>
          </div>
        ` : '<p class="hint small">No loose flexible items — tomorrow starts fresh from your routine + buffers.</p>'}
        ${modTasks.length ? `
          <div class="card soft">
            <span class="lab">Module Routine Suggestions</span>
            ${modTasks.map(mt => `<div class="small">• <b>${esc(mt.title)}</b> (${mt.dur}m)</div>`).join('')}
          </div>
        ` : ''}
        <div class="card soft">
          <label class="row" style="cursor:pointer"><input type="checkbox" id="ptIncludeRest" checked style="width:18px;height:18px;accent-color:#CCFF00"> <span>Include <b>Rest &amp; Recovery Block</b> (counts toward tomorrow's moon)</span></label>
        </div>
        <div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap">
          <button class="moon-sec-btn" type="button" id="ptLaterBtn">Plan it later (Light default)</button>
          <button class="btn" type="button" id="ptAcceptBtn">Accept Tomorrow's Plan →</button>
        </div>
      </div>
    </div>`;

  $('#ptBackdrop').onclick = e => { if (e.target.id === 'ptBackdrop') root.innerHTML = ''; };
  root.querySelectorAll('[data-pt-roll]').forEach(chk => {
    chk.onchange = () => {
      if (chk.checked) selectedRolls.add(chk.dataset.ptRoll);
      else selectedRolls.delete(chk.dataset.ptRoll);
    };
  });

  const finalizeDay = (acceptCustom) => {
    state.customSlots = state.customSlots || [];
    if (acceptCustom) {
      rollovers.forEach((r, idx) => {
        if (!selectedRolls.has(r.id)) return;
        const nid = 'ro_' + rid();
        state.customSlots.push({
          id: nid, t: r.t || '10:00', dur: r.dur || 30,
          specificDate: tmrw, isOneOff: true, title: r.title, detail: r.detail || 'Rolled forward', agent: r.agent || 'anchor'
        });
        ensureTaskMeta(nid).rolloverCount = (r.meta && r.meta.rolloverCount ? r.meta.rolloverCount : 0) + 1;
      });
    }
    if ($('#ptIncludeRest') && $('#ptIncludeRest').checked) {
      const ridRest = 'rest_' + rid();
      state.customSlots.push({
        id: ridRest, t: '14:30', dur: 20, specificDate: tmrw, isOneOff: true,
        title: 'Intentional Rest & Buffer Block', detail: 'Pause, breathe, zero screens.', agent: 'anchor'
      });
      ensureTaskMeta(ridRest).isRest = true;
    }
    state.customSlots.sort((a, b) => mins(a.t) - mins(b.t));
    ds.tomorrowPlanned = true;
    ds.dayClosed = true;
    ds.closeType = isPartial ? 'partial' : 'moon';
    save();
    root.innerHTML = '';
    openDayCompleteModal(isPartial);
  };

  $('#ptAcceptBtn').onclick = () => finalizeDay(true);
  $('#ptLaterBtn').onclick = () => finalizeDay(false);
}

/* ---------- Day Complete & Self-Chosen Indulgence Rewards ---------- */
function openDayCompleteModal(isPartial) {
  const root = $('#modalRoot');
  const k = dkey();
  const ds = ensureDailyState(k);
  const cs = getDailyClimbState(k);
  const lvl = getLifetimeLevelInfo();
  const rewards = state.customRewards && state.customRewards.length ? state.customRewards : DEFAULT_INDULGENCES;

  ds.dayClosed = true;
  ds.closeType = isPartial ? 'partial' : 'moon';
  save();

  const title = ds.restDay
    ? 'Rest Day Complete 🌙'
    : isPartial
      ? 'Reached the Clouds Today ☁️'
      : 'You Reached the Moon 🌙';
  const sub = ds.restDay
    ? 'Rest counts. You honored your capacity today.'
    : isPartial
      ? `You climbed ${cs.displayPct}% of the way today. Every step carried upward.`
      : 'Day complete—you officially have permission to stop working and enjoy your evening.';

  if (!root) return;
  root.innerHTML = `
    <div class="modal-backdrop" id="dcBackdrop">
      <div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="hd">
          <div><p class="eyebrow">${esc(lvl.cur.badge)} ${esc(lvl.cur.name)} · ${lvl.alt} Altitude</p><h2>${esc(title)}</h2></div>
          <button class="more-trigger" type="button" data-act="close-modal">✕</button>
        </div>
        <p class="hint">${esc(sub)}</p>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button class="btn sm" type="button" id="dcShareBtn">Share Milestone Card</button>
          <a class="moon-sec-btn" href="#rewards" id="dcHubLink">Open Rewards &amp; Marketplace →</a>
        </div>
        <div class="sec">
          <span class="lab">Choose Your Indulgence Reward (Guilt-Free)</span>
          <div class="rewards-grid" style="margin-top:8px">
            ${rewards.map(r => `
              <button class="reward-tile" type="button" data-pick-rew="${esc(r.id)}">
                <b>${esc(r.title)}</b>
                <span class="hint small">${esc(r.desc || '')}${r.timeBoxMins ? ' (' + r.timeBoxMins + 'm timer)' : ''}</span>
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    </div>`;

  $('#dcBackdrop').onclick = e => { if (e.target.id === 'dcBackdrop') { root.innerHTML = ''; render(); } };
  $('#dcShareBtn').onclick = () => openShareCardModal(title);
  $('#dcHubLink').onclick = () => { root.innerHTML = ''; };
  root.querySelectorAll('[data-pick-rew]').forEach(btn => {
    btn.onclick = () => {
      const r = rewards.find(x => x.id === btn.dataset.pickRew);
      if (!r) return;
      if (r.category === 'Marketplace') {
        root.innerHTML = '';
        location.hash = 'rewards';
        return;
      }
      if (r.timeBoxMins && r.timeBoxMins > 0) {
        openRewardTimerModal(r);
      } else {
        root.innerHTML = '';
        toast('Enjoy "' + r.title + '" guilt-free tonight!');
        render();
      }
    };
  });
}

function openRewardTimerModal(reward) {
  const root = $('#modalRoot');
  if (!root) return;
  if (rewardBoxTimer) clearInterval(rewardBoxTimer);
  let remMs = (+reward.timeBoxMins || 10) * 60000;
  const start = Date.now();
  const total = remMs;

  const paintTimer = () => {
    remMs = Math.max(0, total - (Date.now() - start));
    const el = $('#rewBoxClock');
    if (el) el.textContent = fmtClock(remMs);
    if (remMs <= 0) {
      clearInterval(rewardBoxTimer);
      rewardBoxTimer = null;
      const note = $('#rewWindNote');
      if (note) note.hidden = false;
      if (state.profile && state.profile.auraAudio) playAuraChime('complete');
    }
  };

  root.innerHTML = `
    <div class="modal-backdrop" id="rbBackdrop">
      <div class="modal" role="dialog" aria-modal="true" aria-label="Reward Break Timer">
        <div class="hd">
          <div><p class="eyebrow">Time-Boxed Indulgence</p><h2>${esc(reward.title)}</h2></div>
          <button class="more-trigger" type="button" id="rbCloseBtn">✕</button>
        </div>
        <p class="hint small">Enjoy this break guilt-free. A calm wind-down prompt appears when the box ends.</p>
        <div class="clock mono" id="rewBoxClock" style="text-align:center;color:#CCFF00">${fmtClock(remMs)}</div>
        <div class="card soft" id="rewWindNote" hidden style="border-left:3px solid #CCFF00">
          <b>Gentle exit prompt</b>
          <p class="hint small">Break complete! Close tabs, take a slow sip of water, and wind down well tonight.</p>
        </div>
        <div class="row" style="justify-content:flex-end">
          <button class="btn sm" type="button" id="rbDoneBtn">All Good — Close</button>
        </div>
      </div>
    </div>`;
  const close = () => {
    if (rewardBoxTimer) { clearInterval(rewardBoxTimer); rewardBoxTimer = null; }
    root.innerHTML = '';
    render();
  };
  $('#rbBackdrop').onclick = e => { if (e.target.id === 'rbBackdrop') close(); };
  $('#rbCloseBtn').onclick = close;
  $('#rbDoneBtn').onclick = close;
  rewardBoxTimer = setInterval(paintTimer, 1000);
}

/* ---------- Privacy-Safe Milestone Share Card ---------- */
function openShareCardModal(milestoneTitle) {
  const root = $('#modalRoot');
  const lvl = getLifetimeLevelInfo();
  const cs = getDailyClimbState(dkey());
  const headline = milestoneTitle || (cs.moonReached ? 'Reached the Moon today 🌙' : `Reached the Clouds (${cs.displayPct}%) ☁️`);
  const shareText = `LifeLockIn · ${headline} | ${lvl.cur.badge} ${lvl.cur.name} (${lvl.alt} Lifetime Altitude)`;
  if (!root) return;

  root.innerHTML = `
    <div class="modal-backdrop" id="scBackdrop">
      <div class="modal" role="dialog" aria-modal="true" aria-label="Milestone Share Card">
        <div class="hd">
          <div><p class="eyebrow">Privacy-Safe Share Card</p><h2>Share Your Milestone</h2></div>
          <button class="more-trigger" type="button" data-act="close-modal">✕</button>
        </div>
        <p class="hint small">Shows only your milestone &amp; level—never task names, health, money, or family details.</p>
        <div class="share-card-preview">
          <div class="eyebrow" style="color:#CCFF00">LifeLockIn · The Adaptive Path</div>
          <h2 style="margin:6px 0">${esc(headline)}</h2>
          <div class="mono small">${esc(lvl.cur.badge)} ${esc(lvl.cur.name)} · ${lvl.alt} Lifetime Altitude</div>
        </div>
        <div class="row" style="justify-content:flex-end;gap:8px;flex-wrap:wrap">
          <button class="moon-sec-btn" type="button" id="scCopyBtn">Copy Milestone</button>
          <button class="btn" type="button" id="scDlBtn">Download PNG</button>
        </div>
      </div>
    </div>`;
  $('#scBackdrop').onclick = e => { if (e.target.id === 'scBackdrop') root.innerHTML = ''; };
  $('#scCopyBtn').onclick = () => copyText(shareText, 'Privacy-safe milestone copied!');
  $('#scDlBtn').onclick = () => {
    const cv = document.createElement('canvas');
    cv.width = 900; cv.height = 480;
    const cx = cv.getContext('2d');
    cx.fillStyle = '#121417'; cx.fillRect(0, 0, 900, 480);
    cx.strokeStyle = '#CCFF00'; cx.lineWidth = 6; cx.strokeRect(20, 20, 860, 440);
    cx.fillStyle = '#CCFF00'; cx.font = 'bold 22px monospace';
    cx.fillText('LIFELOCKIN · MILESTONE', 56, 86);
    cx.fillStyle = '#FFFFFF'; cx.font = 'bold 42px sans-serif';
    cx.fillText(headline.replace(/[^\x20-\x7E]/g, ''), 56, 210);
    cx.fillStyle = '#A1A9B5'; cx.font = '26px monospace';
    cx.fillText(`${lvl.cur.name} · ${lvl.alt} Lifetime Altitude`, 56, 285);
    const a = document.createElement('a');
    a.href = cv.toDataURL('image/png');
    a.download = 'lifelockin-milestone-' + dkey() + '.png';
    a.click();
    toast('Downloaded privacy-safe milestone card!');
  };
}

/* ---------- Add Task / Untimed / Rest Block Modal ---------- */
function openAddTaskModal(targetDate) {
  const root = $('#modalRoot');
  const k = targetDate || dkey();
  const isTmrw = !!(targetDate && targetDate !== dkey());
  if (!root) return;
  root.innerHTML = `
    <div class="modal-backdrop" id="atBackdrop">
      <div class="modal" role="dialog" aria-modal="true" aria-label="Add Task or Rest Block">
        <div class="hd">
          <div><p class="eyebrow">Intentional Planning</p><h2>Add Task or Rest Block${isTmrw ? ' (' + esc(k) + ')' : ''}</h2></div>
          <button class="more-trigger" type="button" data-act="close-modal">✕</button>
        </div>
        <form class="stack" id="addTaskForm" style="gap:10px">
          <div>
            <label class="lab" for="atTitle">Task Name</label>
            <input type="text" id="atTitle" placeholder="e.g. Answer 2 emails or 15m quiet rest" required>
          </div>
          <div class="grid-2 equal" style="gap:10px">
            <div>
              <label class="lab" for="atTime">Time (Optional if untimed)</label>
              <input type="time" id="atTime" value="11:00">
            </div>
            <div>
              <label class="lab" for="atDur">Effort / Duration</label>
              <select id="atDur">
                <option value="10">10m · Quick (+15 XP)</option>
                <option value="25">25m · Short (+25 XP)</option>
                <option value="45" selected>45m · Medium (+35 XP)</option>
                <option value="75">75m · Deep (+45 XP)</option>
              </select>
            </div>
          </div>
          <div class="row" style="gap:10px;flex-wrap:wrap">
            <label class="trigger-pill"><input type="checkbox" id="atEss"><span>${isTmrw ? 'Essential Tomorrow' : 'Essential Today'}</span></label>
            <label class="trigger-pill"><input type="checkbox" id="atUntimed"><span>Keep Untimed</span></label>
            <label class="trigger-pill"><input type="checkbox" id="atRest"><span>Rest Block (Counts!)</span></label>
            <label class="trigger-pill"><input type="checkbox" id="atBuffer" checked><span>+10m Buffer after</span></label>
          </div>
          <div class="row" style="justify-content:flex-end;gap:8px">
            <button class="moon-sec-btn" type="button" data-act="close-modal">Cancel</button>
            <button class="btn" type="submit">${isTmrw ? 'Add to Tomorrow' : 'Add to Today'}</button>
          </div>
        </form>
      </div>
    </div>`;
  $('#atBackdrop').onclick = e => { if (e.target.id === 'atBackdrop') root.innerHTML = ''; };
  $('#addTaskForm').onsubmit = e => {
    e.preventDefault();
    const title = $('#atTitle').value.trim();
    if (!title) return;
    const tVal = $('#atTime').value || '12:00';
    const dur = +$('#atDur').value || 30;
    const untimed = $('#atUntimed').checked;
    const isRest = $('#atRest').checked;
    const essential = $('#atEss').checked;
    const nid = 'task_' + rid();

    state.customSlots = state.customSlots || [];
    state.customSlots.push({
      id: nid,
      t: untimed ? '23:30' : minToHHMM(mins(tVal) - (state.shift || 0)),
      dur,
      specificDate: k,
      isOneOff: true,
      title,
      detail: isRest ? 'Intentional rest block' : untimed ? 'Untimed task — do whenever energy fits' : (isTmrw ? 'Planned for tomorrow' : 'Added to today\'s climb'),
      agent: 'anchor'
    });
    const tm = ensureTaskMeta(nid);
    tm.essential = essential;
    tm.untimed = untimed;
    tm.isRest = isRest;
    tm.createdAt = Date.now();

    if ($('#atBuffer').checked && !untimed) {
      const bid = 'buf_' + rid();
      state.customSlots.push({
        id: bid,
        t: minToHHMM(mins(tVal) - (state.shift || 0) + dur),
        dur: 10,
        specificDate: k,
        isOneOff: true,
        title: 'Transition Buffer (Sip water / reset)',
        detail: 'Quiet buffer between blocks',
        agent: 'anchor'
      });
      ensureTaskMeta(bid).isRest = true;
    }
    state.customSlots.sort((a, b) => mins(a.t) - mins(b.t));
    save();
    root.innerHTML = '';
    render();
    toast('Added "' + title + (isTmrw ? '" to tomorrow.' : '" to today.'));
  };
}

/* ---------- Views: Moon Climb Home, Rewards Hub & Lightweight Modules ---------- */
function viewMoonHome() {
  const k = dkey();
  const cs = getDailyClimbState(k);
  const prof = state.profile || {};
  const cur = cs.currentTask;
  const paceWarn = getPaceWarning(cs.tasks);
  const cutoffReached = nowMin() >= mins(prof.cutoffTime || '22:00') && !cs.ds.dayClosed && !cs.ds.cutoffDeferred && !cs.moonReached;
  const lvl = getLifetimeLevelInfo();
  const avSrc = getAvatarSrc();
  const owned = state.marketplaceOwned || [];
  const hasCosmic = owned.indexOf('mp_cosmic') >= 0;
  const hasGolden = owned.indexOf('mp_golden') >= 0;
  const tm = cur ? ensureTaskMeta(cur.id, cur) : null;
  const showMovedPrompt = tm && (tm.moveCount >= 3 || tm.rolloverCount >= 2);
  const isArmed = !!(cur && (selectedTaskId === cur.id || cur.isStarted || propelling));
  const moonScale = (0.86 + (cs.displayPct / 100) * 0.24).toFixed(3);
  const doneOrdered = cs.doneTasks.slice().reverse().sort((a, b) => {
    const at = (a.meta && a.meta.completedAt) || 0;
    const bt = (b.meta && b.meta.completedAt) || 0;
    return bt - at;
  });
  const latestDone = doneOrdered[0] || null;
  const earlierDone = doneOrdered.slice(1);
  const renderDoneNode = t => {
    const isExp = expandedDoneIds.has(t.id);
    return `
      <div class="traj-node">
        <button class="traj-bubble${isExp ? ' is-open' : ''}" type="button" data-act="moon-toggle-done" data-id="${esc(t.id)}" aria-expanded="${isExp}" title="${esc(t.title)}">✓</button>
        ${isExp ? `
          <div class="traj-done-detail">
            <b>${esc(t.title)}</b>
            <span class="hint small mono">${t.untimed ? 'Anytime' : fmtMin(slotMin(t))} · +${t.effort} XP</span>
            <div class="traj-done-actions">
              <button class="moon-sec-btn sm" type="button" data-act="moon-open-done" data-id="${esc(t.id)}">Open</button>
              <button class="moon-sec-btn sm uncomplete-btn" type="button" data-act="moon-uncomplete" data-id="${esc(t.id)}">Mark Not Complete</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  };
  const curSubs = cur ? ensureTaskSubtasks(cur) : [];
  const curSubDone = curSubs.filter(x => x.done).length;
  const curSubPct = curSubs.length ? Math.round((curSubDone / curSubs.length) * 100) : 0;
  const cleanCurTitle = cur ? String(cur.title || '').replace(/^Deep Block \d+:\s*/i, '').replace(/\s*\(Edited\)$/i, '').trim() : '';
  const ascentAtm = getAscentAtmosphere(cs.displayPct);
  const allTasksComplete = !cur && (cs.doneCount > 0 || cs.ds.restDay);
  const tmrwKey = addDaysYmd(k, 1);
  const tmrwCs = getDailyClimbState(tmrwKey);
  const activeEggMeta = easterEggMode ? MAX_AURA_EASTER_EGGS.find(x => x.id === easterEggMode) : null;

  const completeActionBtns = `
    <div class="row" style="gap:8px;flex-wrap:wrap">
      <button class="btn" type="button" data-act="moon-open-marketplace">Reward Marketplace</button>
      <button class="moon-sec-btn" type="button" data-act="moon-open-indulgences">Indulge Yourself</button>
      <button class="moon-sec-btn" type="button" data-act="moon-plan-tmrw">Plan Tomorrow</button>
    </div>
  `;

  const completedOrbsHtml = `
    <div class="traj-completed-zone">
      <div class="traj-spine-done" style="--done-ratio:${cs.displayPct}" aria-hidden="true"></div>
      ${latestDone ? renderDoneNode(latestDone) : ''}
      ${earlierDone.length ? `
        <div class="traj-node traj-expand-node">
          <button class="traj-bubble traj-expand-orb${doneOrbsExpanded ? ' is-open' : ''}" type="button" data-act="moon-toggle-done-stack" aria-expanded="${doneOrbsExpanded}" title="${doneOrbsExpanded ? 'Hide earlier completed tasks' : `Show ${earlierDone.length} earlier completed task${earlierDone.length === 1 ? '' : 's'}`}" aria-label="${doneOrbsExpanded ? 'Hide earlier completed tasks' : `Show ${earlierDone.length} earlier completed task${earlierDone.length === 1 ? '' : 's'}`}">
            <svg class="traj-arrow-svg" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
          </button>
          <span class="traj-expand-count mono" aria-hidden="true">${doneOrbsExpanded ? 'Hide' : `+${earlierDone.length}`}</span>
        </div>
        ${doneOrbsExpanded ? earlierDone.map(renderDoneNode).join('') : ''}
      ` : ''}
    </div>
  `;

  return `
    <div class="moon-home-shell">
      ${cutoffReached ? `
        <div class="cutoff-banner" role="region" aria-label="End of day cutoff check">
          <div>
            <b>Daily cutoff reached (${esc(prof.cutoffTime || '22:00')})</b>
            <p class="hint small">Wrap up calmly—remaining flexible items will roll forward with zero penalty.</p>
          </div>
          <div class="row" style="gap:6px">
            <button class="btn sm" type="button" data-act="moon-cutoff-done">I'm done</button>
            <button class="moon-sec-btn" type="button" data-act="moon-cutoff-keep">Keep going</button>
          </div>
        </div>
      ` : ''}

      ${lastUndoAction ? `
        <div class="undo-banner" role="status">
          <span class="small">${esc(lastUndoAction.label)}</span>
          <button class="moon-sec-btn" type="button" data-act="moon-undo">Undo</button>
        </div>
      ` : ''}

      ${allTasksComplete ? `
        <section class="moon-scene is-vertical is-landed" aria-label="Max Aura Moon Landing Finale">
          <div class="moon-landing-stage">
            <div class="moon-landing-canvas" data-act="moon-easter-egg" role="button" tabindex="0" title="Tap Max Aura for a secret animation!" aria-label="Max Aura lunar graphic — click for a surprise animation">
              ${renderMoonLandingAnimationSvg(cs.ds.restDay, easterEggMode)}
            </div>
            <button class="moon-sec-btn sm landing-replay-btn" type="button" data-act="moon-replay-landing" title="Replay landing animation">↻ Replay</button>
            ${activeEggMeta ? `<span class="landing-egg-pill mono">${esc(activeEggMeta.badge)}</span>` : ''}
          </div>

          <div class="moon-task-card landing-complete-card">
            <h1 class="moon-task-title">${cs.ds.restDay ? 'Rest Day Complete 🌙' : 'All Scheduled Tasks Complete 🌙'}</h1>
            <p class="hint small">${cs.ds.restDay ? 'Rest counts as a real climb day.' : 'You landed on the Moon and reached Max Aura. Ready to lock tomorrow cleanly and open your rewards.'}</p>
            ${completeActionBtns}
          </div>

          ${completedOrbsHtml}

          <div class="moon-progress-meta">
            <span class="mono small" style="color:#CCFF00">${cs.doneCount} of ${cs.totalCount} tasks · 100% · Max Aura Landed</span>
            <span class="mono small hint">${esc(lvl.cur.badge)} ${esc(lvl.cur.name)}${cs.ds.lowCapacity ? ' · Light Day' : ''}</span>
          </div>
        </section>
      ` : `
      <section class="moon-scene is-vertical${boostAnimActive ? ' is-boosting' : ''}" aria-label="Daily Moon Climb">
        ${renderAscentBackdrop(cs.displayPct)}
        <div class="vertical-moon-zone${hasGolden ? ' is-golden' : ''}" style="--moon-scale:${moonScale}" aria-hidden="true">
          ${renderRealisticMoonSvg(cs.displayPct)}
          <span class="moon-tag mono">Max Aura · ${cs.displayPct}%</span>
        </div>

        <div class="traj-gap-upper" style="--rem-ratio:${100 - cs.displayPct}" aria-hidden="true">
          <div class="traj-spine-upcoming${hasCosmic ? ' is-cosmic' : ''}"></div>
        </div>

        ${cur ? `
          <div class="moon-task-card${isArmed ? ' is-selected' : ''}">
            <div class="moon-card-top">
              <div class="row" style="gap:6px;align-items:center;flex-wrap:wrap">
                <span class="tag indigo">${cur.essential ? 'Essential' : 'Flexible'}</span>
                <span class="tag">${cur.untimed ? 'Untimed' : fmtMin(slotMin(cur)) + ' · ' + (cur.dur || 30) + 'm'}</span>
                ${!cur.untimed ? `
                  <details class="extend-plus-menu">
                    <summary class="extend-plus-btn" title="Extend task time" aria-label="Extend task time">+</summary>
                    <div class="more-menu-pop extend-pop">
                      <button class="more-menu-item" type="button" data-act="moon-extend" data-id="${cur.id}" data-mins="15">+15m</button>
                      <button class="more-menu-item" type="button" data-act="moon-extend" data-id="${cur.id}" data-mins="30">+30m</button>
                      <button class="more-menu-item" type="button" data-act="moon-extend" data-id="${cur.id}" data-mins="60">+1h</button>
                    </div>
                  </details>
                ` : ''}
                ${cur.isStarted ? '<span class="tag good">Started</span>' : ''}
                ${curSubs.length ? `<span class="tag mono sub-pct-tag">${curSubPct}%</span><span class="tag mono">${curSubDone}/${curSubs.length} tasks</span>` : ''}
                ${cur.isRest ? '<span class="tag">Rest Block</span>' : ''}
              </div>
              <span class="mono small" style="color:#CCFF00">+${cur.effort} XP</span>
            </div>

            <div class="moon-task-select-area" data-act="moon-select-task" data-id="${cur.id}" role="button" tabindex="0" title="Tap to select task">
              <h1 class="moon-task-title">${esc(cleanCurTitle)}</h1>
            </div>

            ${curSubs.length ? `
              <ul class="card-subtask-list" aria-label="Task steps">
                ${curSubs.map(st => `
                  <li class="card-subtask-item${st.done ? ' is-done' : ''}">
                    <button class="sub-radio-btn${st.done ? ' is-checked' : ''}" type="button" role="radio" aria-checked="${st.done ? 'true' : 'false'}" data-act="moon-toggle-sub" data-id="${cur.id}" data-sub-id="${esc(st.id)}" aria-label="${esc(st.text)}">
                      <span class="sub-radio-dot"></span>
                    </button>
                    <span class="card-subtask-text" data-act="moon-toggle-sub" data-id="${cur.id}" data-sub-id="${esc(st.id)}">${esc(st.text)}</span>
                  </li>
                `).join('')}
              </ul>
            ` : ''}

            ${showMovedPrompt ? `
              <div class="moved-nudge">
                <span class="small">Moved ${Math.max(tm.moveCount || 0, tm.rolloverCount || 0)}× — want to shrink or park it?</span>
                <div class="row" style="gap:4px">
                  <button class="moon-sec-btn" type="button" data-act="moon-split-2m" data-id="${cur.id}">2-Min Start</button>
                  <button class="moon-sec-btn" type="button" data-act="moon-park" data-id="${cur.id}">Park</button>
                </div>
              </div>
            ` : ''}

            <div class="moon-actions">
              <button class="complete-btn icon-complete-btn${isArmed ? ' is-armed' : ''}" type="button" data-act="moon-complete" data-id="${cur.id}" title="Complete task" aria-label="Complete task">✓</button>
              <button class="moon-sec-btn go-act-btn" type="button" data-act="moon-start" data-id="${cur.id}">GO</button>
              <button class="moon-sec-btn icon-act-btn" type="button" data-act="moon-notnow" data-id="${cur.id}" title="Not now" aria-label="Not now">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>
              </button>
              <button class="moon-sec-btn icon-act-btn edit-corner-btn" type="button" data-act="moon-edit" data-id="${cur.id}" title="Edit task" aria-label="Edit task">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>
              </button>
            </div>
          </div>
        ` : `
          <div class="moon-task-card">
            <h1 class="moon-task-title">${cs.ds.restDay ? 'Rest Day Complete 🌙' : 'All Scheduled Tasks Complete 🌙'}</h1>
            <p class="hint small">${cs.ds.restDay ? 'Rest counts as a real climb day.' : 'Ready to lock tomorrow cleanly and open your rewards.'}</p>
            ${completeActionBtns}
          </div>
        `}

        <div class="vertical-astro-zone" aria-hidden="true">
          <div class="astro-rig${propelling ? ' is-propelling' : ''}">
            ${renderAstronautSvg(propelling)}
          </div>
        </div>

        ${completedOrbsHtml}

        <div class="moon-progress-meta">
          <span class="mono small" style="color:#CCFF00">${cs.doneCount} of ${cs.totalCount} tasks · ${cs.displayPct}% to Moon · ${esc(ascentAtm.label)}</span>
          <span class="mono small hint">${esc(lvl.cur.badge)} ${esc(lvl.cur.name)}${cs.ds.lowCapacity ? ' · Light Day' : ''}</span>
        </div>
      </section>
      `}

      <div class="moon-controls-strip">
        <button class="moon-sec-btn" type="button" data-act="moon-lowcap">🌧 Today feels different</button>
        <button class="moon-sec-btn" type="button" data-act="moon-add-task">+ Add Task / Rest</button>
        <a class="moon-sec-btn" href="#rewards">🎁 Rewards</a>
        <a class="moon-sec-btn support-pill" href="tel:988" title="Crisis Support Lifeline">988 Support</a>
      </div>

      <details class="moon-calendar-drawer">
        <summary>
          <span>Today's Calendar (${cs.doneCount}/${cs.totalCount})</span>
          <span class="hint small mono">${cs.essentialsOpen.length} essential open · Tap to expand</span>
        </summary>
        <div class="topic-drawer-body">
          ${paceWarn ? `<div class="card soft"><p class="hint small">${esc(paceWarn)}</p></div>` : ''}
          <ol class="tl">
            ${cs.tasks.map(t => `
              <li class="${t.isDone ? 'done' : t.isStarted ? 'cur' : ''}">
                <span class="t">${t.untimed ? 'Anytime' : fmtMin(slotMin(t)).replace(' am', 'a').replace(' pm', 'p')}<br><small class="hint">${t.dur || 30}m</small></span>
                <div>
                  <div class="ttl">
                    <span>${esc(t.title)}</span>
                    <span class="tag ${t.essential ? 'indigo' : ''}">${t.essential ? 'Essential' : 'Flexible'}</span>
                    ${t.isRest ? '<span class="tag">Rest</span>' : ''}
                  </div>
                </div>
                <div class="tl-ctrl">
                  ${!t.isDone ? `<button class="btn xs" type="button" data-act="moon-complete" data-id="${t.id}">✓</button>` : `
                    <div class="row" style="gap:4px">
                      <button class="moon-sec-btn sm" type="button" data-act="moon-open-done" data-id="${esc(t.id)}">Open</button>
                      <button class="moon-sec-btn sm uncomplete-btn" type="button" data-act="moon-uncomplete" data-id="${esc(t.id)}" title="Mark not complete" aria-label="Mark not complete">↺</button>
                    </div>
                  `}
                </div>
              </li>
            `).join('')}
          </ol>
        </div>
      </details>

      <details class="moon-calendar-drawer" id="tomorrowCalendarDrawer"${tomorrowDrawerOpen ? ' open' : ''}>
        <summary>
          <span>Tomorrow's Calendar (${tmrwCs.totalCount} planned)</span>
          <span class="hint small mono">${esc(tmrwKey)} · Tap to expand</span>
        </summary>
        <div class="topic-drawer-body">
          <div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px">
            <span class="hint small">${tmrwCs.tasks.filter(t => t.essential).length} essential · ${tmrwCs.totalCount} planned for ${esc(tmrwKey)}</span>
            <div class="row" style="gap:6px;flex-wrap:wrap">
              <button class="moon-sec-btn sm" type="button" data-act="moon-add-task-tmrw">+ Add Task</button>
              <button class="moon-sec-btn sm" type="button" data-act="moon-plan-tmrw-modal">Guided Planner</button>
            </div>
          </div>
          <ol class="tl">
            ${tmrwCs.tasks.length ? tmrwCs.tasks.map(t => `
              <li>
                <span class="t">${t.untimed ? 'Anytime' : fmtMin(slotMin(t)).replace(' am', 'a').replace(' pm', 'p')}<br><small class="hint">${t.dur || 30}m</small></span>
                <div>
                  <div class="ttl">
                    <span>${esc(t.title)}</span>
                    <span class="tag ${t.essential ? 'indigo' : ''}">${t.essential ? 'Essential' : 'Flexible'}</span>
                    ${t.isRest ? '<span class="tag">Rest</span>' : ''}
                  </div>
                </div>
                <div class="tl-ctrl">
                  <button class="moon-sec-btn sm" type="button" data-act="toggle-essential" data-id="${esc(t.id)}" title="Toggle Essential / Flexible">${t.essential ? '★' : '☆'}</button>
                </div>
              </li>
            `).join('') : '<li class="hint small">Tomorrow is wide open — tap "+ Add Task" or "Guided Planner" above.</li>'}
          </ol>
        </div>
      </details>
    </div>`;
}

function viewRewardsHub() {
  const lvl = getLifetimeLevelInfo();
  const spendXpVal = getSpendableXp();
  const rewards = state.customRewards && state.customRewards.length ? state.customRewards : DEFAULT_INDULGENCES;
  const owned = state.marketplaceOwned || [];
  const ledger = (state.xpLedger || []).slice().reverse();
  const now = Date.now();
  const optIn = !!(state.profile && state.profile.leaderboardOptIn);

  const tabs = [
    ['indulgences', 'Indulgences'],
    ['marketplace', 'XP Marketplace'],
    ['ledger', '6-Month XP Ledger'],
    ['levels', 'Lifetime Levels']
  ];

  let bodyHtml = '';
  if (moonTab === 'indulgences') {
    bodyHtml = `
      <section class="card">
        <div class="hd">
          <div><h3>Your Self-Chosen Rewards</h3><p class="hint small">Guilt-free rewards you unlock after reaching the Moon or wrapping up your day.</p></div>
          <button class="btn sm" type="button" data-act="moon-share-card">Share Milestone Card</button>
        </div>
        <div class="rewards-grid">
          ${rewards.map(r => `
            <div class="card soft">
              <div class="hd">
                <b>${esc(r.title)}</b>
                <span class="tag">${r.timeBoxMins ? r.timeBoxMins + 'm box' : esc(r.category || 'Reward')}</span>
              </div>
              <p class="hint small">${esc(r.desc || '')}</p>
              <button class="btn sm" type="button" data-act="rew-launch" data-id="${esc(r.id)}">Enjoy Now</button>
            </div>
          `).join('')}
        </div>
      </section>`;
  } else if (moonTab === 'marketplace') {
    bodyHtml = `
      <section class="card">
        <div class="hd">
          <div><h3>XP Marketplace</h3><p class="hint small">Spending XP never reduces your Lifetime Altitude (${lvl.alt} Alt).</p></div>
          <span class="tag indigo">${spendXpVal} XP Available</span>
        </div>
        <div class="rewards-grid">
          ${MARKETPLACE_ITEMS.map(it => {
            const isOwned = owned.indexOf(it.id) >= 0;
            return `
              <div class="card soft">
                <div class="hd"><b>${esc(it.name)}</b><span class="tag">${it.cost} XP</span></div>
                <p class="hint small">${esc(it.desc)}</p>
                ${isOwned
                  ? '<span class="tag good">Unlocked ✓</span>'
                  : `<button class="btn sm" type="button" data-act="mp-buy" data-id="${esc(it.id)}" ${spendXpVal < it.cost ? 'disabled' : ''}>Unlock (${it.cost} XP)</button>`}
              </div>`;
          }).join('')}
        </div>
      </section>`;
  } else if (moonTab === 'ledger') {
    bodyHtml = `
      <section class="card">
        <div class="hd">
          <div><h3>XP Ledger (6-Month Expiration)</h3><p class="hint small">Every XP entry tracks amount earned, date, label, and 6-month expiry.</p></div>
          <span class="tag">${spendXpVal} XP Unexpired</span>
        </div>
        ${ledger.length ? `
          <div style="overflow-x:auto">
            <table class="tbl">
              <thead><tr><th>Earned</th><th>Remaining</th><th>Label</th><th>Date</th><th>Expires</th></tr></thead>
              <tbody>
                ${ledger.map(e => {
                  const exp = e.expiresAt <= now;
                  return `<tr style="${exp ? 'opacity:0.45' : ''}">
                    <td class="mono">+${e.amount}</td>
                    <td class="mono"><b>${exp ? '0' : e.remaining}</b></td>
                    <td>${esc(e.label)}</td>
                    <td class="mono small">${new Date(e.earnedAt).toLocaleDateString()}</td>
                    <td class="mono small">${new Date(e.expiresAt).toLocaleDateString()}${exp ? ' (Expired)' : ''}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : '<p class="hint small">Complete your first task to start logging XP entries.</p>'}
      </section>`;
  } else {
    const userRow = { name: (state.profile && state.profile.name ? state.profile.name.split(' (')[0] : 'You') + ' (You)', level: lvl.cur.name, weeks: lvl.wks, alt: lvl.alt, isYou: true };
    const board = SIMULATED_LEADERBOARD.concat([userRow]).sort((a, b) => b.alt - a.alt);
    bodyHtml = `
      <section class="card">
        <div class="hd">
          <div>
            <h3>Lifetime Levels (${lvl.cur.badge} ${esc(lvl.cur.name)})</h3>
            <p class="hint small">${lvl.alt} Lifetime Altitude · ${lvl.wks} active week${lvl.wks === 1 ? '' : 's'}${lvl.next ? ' · Next: ' + lvl.next.name + ' (' + lvl.next.minAlt + ' Alt, ' + lvl.next.minWeeks + 'w)' : ' · Max Aura!'}</p>
          </div>
          <button class="btn sm" type="button" data-act="moon-share-card">Share Card</button>
        </div>
        <div class="bar good"><i style="width:${lvl.pctToNext}%"></i></div>
        <div class="stack" style="gap:6px">
          ${LIFETIME_LEVELS.map(l => {
            const reached = lvl.alt >= l.minAlt && lvl.wks >= l.minWeeks;
            return `<div class="card soft" style="padding:10px 12px;${l.id === lvl.cur.id ? 'border-color:#CCFF00!important' : ''}">
              <div class="hd">
                <span><b>${l.badge} ${esc(l.name)}</b> <span class="hint small">(${l.minAlt} Alt${l.minWeeks ? ' · ' + l.minWeeks + 'w' : ''})</span></span>
                <span class="tag ${reached ? 'good' : ''}">${reached ? 'Unlocked ✓' : esc(l.reward)}</span>
              </div>
            </div>`;
          }).join('')}
        </div>
        <div class="sec">
          <div class="hd">
            <div><b>Community Leaderboard (Opt-In · Simulated Preview)</b><p class="hint small">Private by default. Only shows milestones &amp; altitude—no task details.</p></div>
            <label class="trigger-pill"><input type="checkbox" data-field="prof-bool" data-k="leaderboardOptIn" ${optIn ? 'checked' : ''}><span>${optIn ? 'Opted In' : 'Private'}</span></label>
          </div>
          ${optIn ? `
            <table class="tbl" style="margin-top:8px">
              <thead><tr><th>#</th><th>Climber</th><th>Level</th><th>Weeks</th><th>Altitude</th></tr></thead>
              <tbody>
                ${board.map((r, i) => `<tr style="${r.isYou ? 'color:#CCFF00;font-weight:700' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td>${esc(r.level)}</td><td class="mono">${r.weeks}w</td><td class="mono">${r.alt}</td></tr>`).join('')}
              </tbody>
            </table>
          ` : ''}
        </div>
      </section>`;
  }

  return `
    <header class="page-head">
      <div><p class="eyebrow">Two-Balance Progression</p><h1>Rewards, XP &amp; Lifetime Climb</h1></div>
      <div class="row" style="gap:8px">
        <span class="bal-pill alt">🌙 ${lvl.alt} Alt</span>
        <span class="bal-pill xp">⚡ ${spendXpVal} XP</span>
      </div>
    </header>
    <div class="subtabs">
      ${tabs.map(([id, lbl]) => `<button type="button" aria-pressed="${moonTab === id}" data-act="moon-tab" data-tab="${id}">${lbl}</button>`).join('')}
    </div>
    ${bodyHtml}`;
}

function viewGenericModule(modId) {
  const mod = MODULE_CATALOG.find(m => m.id === modId) || { id: modId, label: modId, desc: 'Module tasks', sampleTasks: [] };
  state.moduleItems = state.moduleItems || {};
  const list = state.moduleItems[modId] = Array.isArray(state.moduleItems[modId])
    ? state.moduleItems[modId]
    : (mod.sampleTasks || []).map(x => ({ id: rid(), title: x.title, dur: x.dur || 20 }));

  return `
    <header class="page-head">
      <div><p class="eyebrow">Enabled Module</p><h1>${esc(mod.label)}</h1></div>
      <a class="moon-sec-btn" href="#prefs">Manage Modules in Settings</a>
    </header>
    <p class="lede">${esc(mod.desc)}</p>
    <section class="card">
      <h3>Module Tasks (${list.length})</h3>
      <ul class="list">
        ${list.map(it => `
          <li>
            <div><b>${esc(it.title)}</b> <span class="hint small mono">${it.dur || 20}m</span></div>
            <div class="row" style="gap:6px">
              <button class="btn xs" type="button" data-act="mod-to-cal" data-mod="${esc(modId)}" data-id="${esc(it.id)}">+ Today's Calendar</button>
              <button class="minus-btn" type="button" data-act="mod-del" data-mod="${esc(modId)}" data-id="${esc(it.id)}">−</button>
            </div>
          </li>
        `).join('')}
      </ul>
      <form class="inline" data-form="mod-add" data-mod="${esc(modId)}" style="margin-top:8px">
        <input type="text" placeholder="Add a task to ${esc(mod.label)}…" required>
        <button class="btn sm" type="submit">Add</button>
      </form>
    </section>`;
}

/* ---------- Automatic Daily Task Reset & Midnight Rollover ---------- */
function resetDayCompletions(targetDate, opts) {
  opts = opts || {};
  const k = targetDate || dkey();

  // Clear daily completion and transient per-day execution state (never touches Lifetime Altitude or XP)
  state.checks = state.checks || {}; state.checks[k] = {};
  state.inProgress = state.inProgress || {}; state.inProgress[k] = {};
  state.postponed = state.postponed || {}; state.postponed[k] = {};
  state.missed = state.missed || {}; state.missed[k] = {};
  state.deferred = state.deferred || {}; state.deferred[k] = {};
  state.microSteps = state.microSteps || {}; state.microSteps[k] = {};
  state.workoutDone = state.workoutDone || {}; state.workoutDone[k] = {};
  state.morningDone = state.morningDone || {}; state.morningDone[k] = {};
  state.dailyState = state.dailyState || {};
  state.dailyState[k] = {
    lowCapacity: false,
    restDay: false,
    moonTargetPct: 100,
    highWaterPct: 0,
    dayClosed: false,
    closeType: '',
    tomorrowPlanned: false,
    cutoffDeferred: false,
    rewardedCount: 0,
    hiddenIds: []
  };

  if (state.taskMeta && typeof state.taskMeta === 'object') {
    Object.keys(state.taskMeta).forEach(id => {
      const tm = state.taskMeta[id];
      if (tm && typeof tm === 'object') {
        tm.startedAt = 0;
        tm.extendCount = 0;
        tm.actualMins = 0;
        tm.extraDur = 0;
      }
    });
  }

  if (state.tradeRules) state.tradeRules.checklist = [false, false, false];
  state.tasks = (state.tasks || []).filter(t => !t.done);
  expandedDoneIds.clear();
  doneOrbsExpanded = false;
  easterEggMode = null;
  easterEggIdx = -1;
  tomorrowDrawerOpen = false;
  selectedTaskId = null;
  propelling = false;
  lastUndoAction = null;
  if (typeof stopLockinTicker === 'function') stopLockinTicker();

  // Quietly carry unfinished one-off flexible items from previous day forward, starting today at 0 done
  if (opts.rollForwardFrom && opts.rollForwardFrom < k && Array.isArray(state.customSlots)) {
    const prevCk = (state.checks && state.checks[opts.rollForwardFrom]) || {};
    const prevMiss = (state.missed && state.missed[opts.rollForwardFrom]) || {};
    state.customSlots.forEach(s => {
      if (s && s.specificDate === opts.rollForwardFrom && !prevCk[s.id] && !prevMiss[s.id]) {
        const tm = ensureTaskMeta(s.id, s);
        if (!tm.essential) {
          s.specificDate = k;
          tm.rolloverCount = (tm.rolloverCount || 0) + 1;
        }
      }
    });
    state.customSlots.sort((a, b) => mins(a.t) - mins(b.t));
  }

  selectedDateStr = k;
  selectedDayIdx = parseYmd(k).getDay();
  state.lastClimbDate = k;
  save();
  if (typeof updateTopbarChrome === 'function') updateTopbarChrome();
  if (opts.render !== false && typeof render === 'function') render();
}

function checkNewDayRollover(opts) {
  opts = opts || {};
  if (!currentUser || !state) return false;
  const today = dkey();
  if (!state.lastClimbDate) {
    state.lastClimbDate = today;
    save();
    return false;
  }
  if (state.lastClimbDate !== today) {
    const prevDay = state.lastClimbDate;
    resetDayCompletions(today, {
      rollForwardFrom: prevDay,
      render: !opts.silentRender
    });
    if (!opts.silentToast) {
      toast('New day — fresh climb starting at 0 tasks completed.');
    }
    return true;
  }
  return false;
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkNewDayRollover();
});
window.addEventListener('focus', () => { checkNewDayRollover(); });

/* ---------- Override Watcher to Respect Quiet Hours & Window Closing Nudge ---------- */
function startAuraWatcher() {
  if (auraWatcherTimer) clearInterval(auraWatcherTimer);
  auraWatcherTimer = setInterval(() => {
    if (checkNewDayRollover()) return;
    if (!currentUser || !state.profile || !state.profile.auraReminders) return;
    if (isQuietHoursNow()) return;
    const k = dkey(), n = slotNow(), nowM = nowMin();

    // Closing reminder 10–15 minutes before active block closes
    if (n.cur && !n.before && !(state.checks[k] && state.checks[k][n.cur.id])) {
      const endM = slotMin(n.cur) + (+n.cur.dur || 30);
      const left = endM - nowM;
      const pingKey = 'close_' + k + ':' + n.cur.id;
      if (left >= 10 && left <= 15 && !auraPingLog.upcoming[pingKey]) {
        auraPingLog.upcoming[pingKey] = true;
        const phrases = [
          `"${clip(n.cur.title, 28)}" wraps up in ${left}m — need +15m or ready to finish?`,
          `${left} minutes left on "${clip(n.cur.title, 28)}" — finish calmly or extend.`
        ];
        notifyUser('Gentle Window Check', phrases[Math.floor(Math.random() * phrases.length)]);
      }
    }
  }, 30000);
}
