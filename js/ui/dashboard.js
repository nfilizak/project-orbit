/**
 * dashboard.js — Görev kontrol merkezi / ana kontrol paneli (#/panel)
 *
 * Oyuncunun ana ekranı. Gösterilenler:
 *  - Oyuncu kartı: ad, unvan, seviye, XP çubuğu, kredi
 *  - Aktif görev: sıradaki kampanya görevi ve ödülleri
 *  - Altı ana bölüm: kilitli / açık durumlarıyla
 *  - Kampanya zaman çizelgesi: 10 görevin durumu
 *  - Merkez durumu: teknoloji, hangar, mod bilgileri
 *  - Araştırma merkezi haritası: binalara tıklayarak bölümlere gidilir
 *
 * Bu ekran hiçbir hesap yapmaz; değerleri core/ ve systems/
 * modüllerinden alır. Durum değişince (state:changed) kendini yeniden çizer.
 */

import { bus } from "../core/event-bus.js";
import { getState } from "../core/game-state.js";
import { hasActiveCareer } from "../core/actions.js";
import { levelProgress, rankForLevel } from "../core/progression.js";
import {
  sortMissions,
  getActiveMission,
  getMissionStatus,
  getCampaignProgress,
  getMissionById,
  MISSION_STAGES,
} from "../systems/missions.js";
import { isSectionUnlocked } from "../systems/sections.js";
import { buildCenterModel } from "../systems/center.js";
import { renderCenterMap, attachMapInteractions } from "./components/center-map.js";
import { navigate } from "../navigation.js";
import { escapeHtml, formatNumber, formatPercent, formatStoryDate, formatUtcTime } from "./components/dom.js";
import { ICONS } from "./components/icons.js";

const MISSION_TYPE_LABELS = {
  hikaye: "Hikâye görevi",
  teknik: "Teknik görev",
  test: "Test görevi",
  ileri: "İleri mühendislik",
};

const STATUS_LABELS = {
  completed: "Tamamlandı",
  active: "Aktif",
  available: "Açık",
  locked: "Kilitli",
};

const pad2 = (n) => String(n).padStart(2, "0");

function initials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toLocaleUpperCase("tr-TR"))
    .join("");
}

/** Kariyere özel, değişmeyen kimlik numarası (ad + başlangıç zamanından türetilir). */
function researcherId(state) {
  let hash = 0;
  for (const char of `${state.player.name}|${state.createdAt}`) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  return `ORB-42-${String(hash % 10000).padStart(4, "0")}`;
}

function playerCard(state, data) {
  const { player, research } = state;
  const progress = levelProgress(player.level, player.xp);
  return `
    <article class="panel player-card">
      <div class="panel-title"><span>Araştırmacı kimliği</span><span class="mono">${researcherId(state)}</span></div>
      <div class="player-head">
        <div class="avatar" aria-hidden="true">${escapeHtml(initials(player.name))}</div>
        <div>
          <h2 class="player-name">${escapeHtml(player.name)}</h2>
          <div class="muted">${rankForLevel(player.level)}</div>
        </div>
      </div>
      <div class="level-row">
        <span>Seviye <strong>${player.level}</strong></span>
        <span class="mono">${progress.xp} / ${progress.needed} XP</span>
      </div>
      <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${progress.needed}" aria-valuenow="${progress.xp}" aria-label="Seviye ilerlemesi">
        <div class="bar-fill" style="width:${Math.round(progress.ratio * 100)}%"></div>
      </div>
      <dl class="stat-grid">
        <div><dt>Kredi</dt><dd class="mono">${formatNumber(player.credits)}</dd></div>
        <div><dt>Teknoloji</dt><dd class="mono">${research.unlocked.length} / ${data.technologies.technologies.length}</dd></div>
      </dl>
    </article>`;
}

function activeMissionCard(state, data) {
  const missions = data.missions.missions;
  const mission = getActiveMission(missions, state.missions.completed);

  if (!mission) {
    return `
      <article class="panel mission-card">
        <div class="panel-title"><span>Aktif görev</span></div>
        <h2>Kampanya tamamlandı</h2>
        <p class="muted">Tüm görevleri bitirdin. Serbest mod ve keşif görevleri sonraki aşamalarda açılacak.</p>
      </article>`;
  }

  const topics = mission.scienceTopics.map((topic) => `<li class="chip">${escapeHtml(topic)}</li>`).join("");
  const stages = MISSION_STAGES.map((stage, index) => `<li><span class="mono">${index + 1}</span>${stage.title}</li>`).join("");
  return `
    <article class="panel mission-card">
      <div class="panel-title">
        <span>Aktif görev · ${pad2(mission.order)} / ${pad2(missions.length)}</span>
        <span class="status status-ok">${MISSION_TYPE_LABELS[mission.type] ?? mission.type}</span>
      </div>
      <p class="eyebrow" lang="en">${escapeHtml(mission.codeName)}</p>
      <h2 class="mission-title">${escapeHtml(mission.title)}</h2>
      <p>${escapeHtml(mission.summary)}</p>
      <ul class="chip-list" aria-label="Bilim konuları">${topics}</ul>
      <ol class="stage-strip" aria-label="Görev aşamaları">${stages}</ol>
      <div class="mission-footer">
        <span class="muted">Ödül: <strong class="mono">+${mission.rewards.xp} XP</strong> · <strong class="mono">+${formatNumber(mission.rewards.credits)} kredi</strong></span>
        <button class="btn btn-primary" data-action="open-mission">Görev brifingine git ${ICONS.arrowRight}</button>
      </div>
    </article>`;
}

function sectionTiles(state, data) {
  const missions = data.missions.missions;
  return data.sections.sections
    .map((section) => {
      const unlocked = isSectionUnlocked(section, state.missions.completed, state.settings.mode);
      const requirement = section.unlockAfter ? getMissionById(missions, section.unlockAfter) : null;
      const footer = unlocked
        ? `<span class="tile-phase">Aşama ${section.phase}</span>`
        : `<span class="tile-lock">${ICONS.lock} "${escapeHtml(requirement?.title ?? "")}" görevinden sonra</span>`;
      const tag = unlocked ? "a" : "div";
      const attrs = unlocked ? `href="#/bolum/${section.id}"` : `aria-disabled="true"`;
      return `
        <${tag} class="tile ${unlocked ? "" : "tile-locked"}" ${attrs}>
          <div class="tile-icon">${ICONS[section.icon] ?? ""}</div>
          <div class="tile-body">
            <h3>${section.title}</h3>
            <p class="tile-code" lang="en">${section.codeName}</p>
            <p class="tile-desc">${section.description}</p>
          </div>
          ${footer}
        </${tag}>`;
    })
    .join("");
}

function campaignTimeline(state, data) {
  const missions = data.missions.missions;
  const completed = state.missions.completed;
  const active = getActiveMission(missions, completed);
  const progress = getCampaignProgress(missions, completed);

  const rows = sortMissions(missions)
    .map((mission) => {
      const status = getMissionStatus(mission, completed, active?.id);
      const marker = status === "completed" ? ICONS.check : status === "locked" ? ICONS.lock : `<span class="mono">${pad2(mission.order)}</span>`;
      const stars = status === "completed" ? `<span class="stars" aria-label="${completed[mission.id].stars} yıldız">${"★".repeat(completed[mission.id].stars)}${"☆".repeat(3 - completed[mission.id].stars)}</span>` : "";
      return `
        <li class="timeline-item is-${status}">
          <span class="timeline-marker">${marker}</span>
          <span class="timeline-title">${escapeHtml(mission.title)} <span class="muted" lang="en">· ${escapeHtml(mission.codeName)}</span></span>
          ${stars || `<span class="timeline-status">${STATUS_LABELS[status]}</span>`}
        </li>`;
    })
    .join("");

  return `
    <article class="panel">
      <div class="panel-title"><span>Kampanya</span><span class="mono">${progress.completed} / ${progress.total} · ${formatPercent(progress.ratio)}</span></div>
      <div class="bar bar-thin"><div class="bar-fill" style="width:${Math.round(progress.ratio * 100)}%"></div></div>
      <ol class="timeline">${rows}</ol>
    </article>`;
}

function centerStatus(state, data) {
  const modeLabel = state.settings.mode === "sandbox" ? "Serbest mod" : "Kampanya modu";
  return `
    <article class="panel">
      <div class="panel-title"><span>Merkez durumu</span><span class="status status-ok">Çevrim içi</span></div>
      <dl class="telemetry">
        <div><dt>Görev tarihi</dt><dd>${formatStoryDate()}</dd></div>
        <div><dt>Merkez saati</dt><dd class="mono" id="utc-clock">${formatUtcTime()}</dd></div>
        <div><dt>Oyun modu</dt><dd>${modeLabel}</dd></div>
        <div><dt>Hangardaki araçlar</dt><dd class="mono">${state.hangar.spacecraft.length}</dd></div>
        <div><dt>Açık teknolojiler</dt><dd class="mono">${state.research.unlocked.length} / ${data.technologies.technologies.length}</dd></div>
        <div><dt>Parça kataloğu</dt><dd class="mono">${data.components.components.length} parça</dd></div>
      </dl>
    </article>`;
}

const MAP_HINT = "Bir binanın üzerine gel ya da Tab tuşuyla seç. Açık binalara tıklayınca o bölüme gidersin.";

function mapPanel(model) {
  return `
    <article class="panel map-panel">
      <div class="panel-title">
        <span>Araştırma merkezi</span>
        <a class="panel-link" href="#/merkez">Tam harita ${ICONS.arrowRight}</a>
      </div>
      <div class="center-map" id="dash-map">${renderCenterMap(model)}</div>
      <p class="map-info" id="map-info" aria-live="polite">${MAP_HINT}</p>
    </article>`;
}

function buildingInfo(building) {
  const section = building.section;
  if (!building.unlocked) {
    return `<strong>${escapeHtml(building.name)}</strong> · ${section.title} · <span class="info-locked">Kilitli: "${escapeHtml(building.requirementTitle ?? "")}" görevinden sonra açılır</span>`;
  }
  return `<strong>${escapeHtml(building.name)}</strong> · ${section.title} · ${section.description}`;
}

export function createDashboardScreen() {
  let root = null;
  let clockTimer = null;
  let unsubscribe = null;
  let appContext = null;
  let detachMap = null;

  function draw() {
    const state = getState();
    const data = appContext.data;
    const model = buildCenterModel(data, state);
    root.innerHTML = `
      <section class="dashboard">
        <header class="dashboard-header">
          <div>
            <p class="eyebrow">Uluslararası Uzay Araştırma Merkezi</p>
            <h1>Görev Kontrol Merkezi</h1>
          </div>
          <a class="btn btn-ghost" href="#/">Ana menü</a>
        </header>
        <div class="dash-grid dash-top">
          ${playerCard(state, data)}
          ${activeMissionCard(state, data)}
        </div>
        ${mapPanel(model)}
        <h2 class="section-heading">Merkez bölümleri</h2>
        <div class="tile-grid">${sectionTiles(state, data)}</div>
        <div class="dash-grid dash-bottom">
          ${campaignTimeline(state, data)}
          <div>${centerStatus(state, data)}</div>
        </div>
      </section>`;

    detachMap?.();
    const info = root.querySelector("#map-info");
    detachMap = attachMapInteractions(root.querySelector("#dash-map"), model, {
      onHover: (building) => {
        info.innerHTML = building ? buildingInfo(building) : MAP_HINT;
      },
      onActivate: (building) => {
        if (building.unlocked) navigate(`/bolum/${building.sectionId}`);
        else info.innerHTML = buildingInfo(building);
      },
    });
  }

  function handleClick(event) {
    if (event.target.closest('[data-action="open-mission"]')) navigate("/bolum/missions");
  }

  return {
    title: "Kontrol Paneli",

    render(container, context) {
      // Kariyer yoksa (ör. adres elle yazıldıysa) ana menüye dön.
      if (!hasActiveCareer()) {
        navigate("/");
        return;
      }
      root = container;
      appContext = context;
      draw();
      container.addEventListener("click", handleClick);
      unsubscribe = bus.on("state:changed", draw);
      clockTimer = setInterval(() => {
        const clock = root.querySelector("#utc-clock");
        if (clock) clock.textContent = formatUtcTime();
      }, 1000);
    },

    destroy() {
      clearInterval(clockTimer);
      detachMap?.();
      unsubscribe?.();
      root?.removeEventListener("click", handleClick);
    },
  };
}
