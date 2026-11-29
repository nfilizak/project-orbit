/**
 * missions-list.js — Görevler bölümü (#/bolum/missions)
 *
 * Kampanyadaki 10 görevin listesi: durum (tamamlandı / aktif / açık /
 * kilitli), en iyi puan ve yıldızlar, oynanabilir olup olmadığı.
 * Yarıda kalmış bir görev varsa en üstte "devam et" kartı çıkar.
 */

import { getState } from "../core/game-state.js";
import { hasActiveCareer } from "../core/actions.js";
import { sortMissions, getActiveMission, getMissionStatus, getCampaignProgress, getMissionById, MISSION_STAGES } from "../systems/missions.js";
import { navigate } from "../navigation.js";
import { escapeHtml, formatNumber, formatPercent } from "./components/dom.js";
import { ICONS } from "./components/icons.js";

const pad2 = (n) => String(n).padStart(2, "0");
const STATUS = {
  completed: ["status-ok", "Tamamlandı"],
  active: ["status-ok", "Sıradaki görev"],
  available: ["status-ok", "Açık"],
  locked: ["status-fail", "Kilitli"],
};
const TYPE_LABELS = { hikaye: "Hikâye", teknik: "Teknik", test: "Test", ileri: "İleri mühendislik" };

function missionCard(mission, state, activeId, missions) {
  const status = getMissionStatus(mission, state.missions.completed, activeId);
  const record = state.missions.completed[mission.id];
  const [statusClass, statusLabel] = STATUS[status];
  const playable = Boolean(mission.contentFile);
  const prereq = mission.prerequisites?.[0] ? getMissionById(missions, mission.prerequisites[0]) : null;

  const availability = playable
    ? `<span class="badge badge-ok">Oynanabilir</span>`
    : `<span class="badge">Aşama ${mission.contentPhase}${phaseSuffix(mission.contentPhase)} hazır</span>`;
  const footer = status === "locked"
    ? `<span class="muted mission-lock">${ICONS.lock} "${escapeHtml(prereq?.title ?? "")}" görevinden sonra açılır</span>`
    : `<a class="btn ${status === "active" ? "btn-primary" : ""}" href="#/gorev/${mission.id}">${record ? "Brifing ve tekrar oyna" : "Brifinge git"} ${ICONS.arrowRight}</a>`;
  const score = record
    ? `<span class="stars">${"★".repeat(record.stars)}${"☆".repeat(3 - record.stars)}</span><span class="mono">${record.score}</span>`
    : "";

  return `
    <li class="mission-item is-${status}">
      <div class="mission-num mono">${pad2(mission.order)}</div>
      <div class="mission-main">
        <div class="mission-tags">
          <span class="status ${statusClass}">${statusLabel}</span>
          <span class="badge">${TYPE_LABELS[mission.type] ?? mission.type}</span>
          ${availability}
        </div>
        <h3>${escapeHtml(mission.title)} <span class="muted" lang="en">· ${escapeHtml(mission.codeName)}</span></h3>
        <p>${escapeHtml(mission.summary)}</p>
        <div class="mission-foot">
          ${footer}
          <span class="mission-score">${score}</span>
        </div>
      </div>
    </li>`;
}

/** Türkçe bulunma eki (sayılar için): 3'te, 6'da, 7'de, 10'da */
function phaseSuffix(n) {
  const lastDigit = n % 10;
  if (lastDigit === 0) return n % 100 === 0 ? "'de" : { 10: "'da", 20: "'de", 30: "'da", 40: "'ta", 50: "'de", 60: "'ta", 70: "'te", 80: "'de", 90: "'da" }[n % 100];
  return { 1: "'de", 2: "'de", 3: "'te", 4: "'te", 5: "'te", 6: "'da", 7: "'de", 8: "'de", 9: "'da" }[lastDigit];
}

export function createMissionsListScreen() {
  return {
    title: "Görevler",

    render(container, context) {
      if (!hasActiveCareer()) {
        navigate("/");
        return;
      }
      const state = getState();
      const missions = context.data.missions.missions;
      const active = getActiveMission(missions, state.missions.completed);
      const progress = getCampaignProgress(missions, state.missions.completed);
      const inProgress = state.missions.inProgress;
      const resumeMission = inProgress ? getMissionById(missions, inProgress.missionId) : null;
      const stageTitle = MISSION_STAGES.find((s) => s.id === inProgress?.stageId)?.title ?? "";

      const resume = resumeMission
        ? `<article class="panel resume-card">
             <div>
               <p class="eyebrow">Yarıda kalan görev</p>
               <h2>${escapeHtml(resumeMission.title)}</h2>
               <p class="muted">Kaldığın aşama: ${stageTitle}</p>
             </div>
             <a class="btn btn-primary" href="#/gorev/${resumeMission.id}">Devam et ${ICONS.arrowRight}</a>
           </article>`
        : "";

      container.innerHTML = `
        <section class="missions-screen">
          <header class="dashboard-header">
            <div>
              <p class="eyebrow">Görev Kontrol Merkezi</p>
              <h1>Görevler</h1>
            </div>
            <a class="btn btn-ghost" href="#/panel">${ICONS.arrowLeft} Kontrol paneli</a>
          </header>
          ${resume}
          <article class="panel">
            <div class="panel-title"><span>Kampanya</span><span class="mono">${progress.completed} / ${progress.total} · ${formatPercent(progress.ratio)} · ${formatNumber(state.player.credits)} kredi</span></div>
            <div class="bar bar-thin"><div class="bar-fill" style="width:${Math.round(progress.ratio * 100)}%"></div></div>
            <ol class="mission-items">
              ${sortMissions(missions).map((m) => missionCard(m, state, active?.id, missions)).join("")}
            </ol>
          </article>
        </section>`;
    },
  };
}
