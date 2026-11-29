/**
 * mission-screen.js — Görev ekranı (#/gorev/:id)
 *
 * Bir görevin baştan sona oynandığı ekran. Üç görünümü var:
 *   1) Brifing   — direktörün mesajı, hedefler, ödüller, "Göreve başla"
 *   2) Aşamalar  — Tasarım → Simülasyon → Arıza Tespiti → Optimizasyon
 *                  (her aşamada içerik dosyasındaki alıştırmalar)
 *   3) Rapor     — 5 kriterli puan, yıldızlar, ödüller, değerlendirme
 *
 * Görev yarıda bırakılırsa ilerleme kaydedilir; ekrana dönünce kalınan
 * yerden devam edilir. İçeriği henüz hazırlanmamış görevlerde sadece
 * brifing bilgisi gösterilir.
 */

import { getState } from "../core/game-state.js";
import {
  hasActiveCareer, startMission, saveTaskResult, setMissionStage, finishMission,
} from "../core/actions.js";
import { loadMissionContent } from "../core/data-loader.js";
import { MISSION_STAGES, getMissionById, isMissionUnlocked, sortMissions } from "../systems/missions.js";
import { getPlayableStages, getStageTasks, isStageComplete, nextStageId } from "../systems/mission-runner.js";
import { navigate } from "../navigation.js";
import { renderTask } from "./tasks/task-views.js";
import { escapeHtml, formatNumber } from "./components/dom.js";
import { ICONS } from "./components/icons.js";
import { initials } from "./components/identity.js";

const contentCache = new Map();
const pad2 = (n) => String(n).padStart(2, "0");
const stageTitle = (id) => MISSION_STAGES.find((s) => s.id === id)?.title ?? id;
const starsText = (n) => "★".repeat(n) + "☆".repeat(3 - n);

async function getContent(mission) {
  if (!mission.contentFile) return null;
  if (!contentCache.has(mission.id)) contentCache.set(mission.id, await loadMissionContent(mission.contentFile));
  return contentCache.get(mission.id);
}

// ---------- Parçalar ----------

function stepper(currentId, doneIds) {
  return `
    <ol class="mission-stepper" aria-label="Görev aşamaları">
      ${MISSION_STAGES.map((stage, i) => {
        const done = doneIds.includes(stage.id);
        const current = stage.id === currentId;
        return `
          <li class="step ${done ? "is-done" : ""} ${current ? "is-current" : ""}" ${current ? 'aria-current="step"' : ""}>
            <span class="step-dot">${done ? ICONS.check : i + 1}</span>
            <span class="step-title">${stage.title}</span>
          </li>`;
      }).join("")}
    </ol>`;
}

function header(mission, total, showExit) {
  return `
    <header class="mission-header">
      <div>
        <p class="eyebrow">Görev ${pad2(mission.order)} / ${pad2(total)} · <span lang="en">${escapeHtml(mission.codeName)}</span></p>
        <h1>${escapeHtml(mission.title)}</h1>
      </div>
      ${showExit
        ? `<button class="btn btn-ghost" data-action="exit">Görevden çık (kaydedilir)</button>`
        : `<a class="btn btn-ghost" href="#/bolum/missions">${ICONS.arrowLeft} Görev listesi</a>`}
    </header>`;
}

function speakerBlock(content) {
  if (!content?.speaker) return "";
  return `
    <div class="speaker">
      <div class="avatar" aria-hidden="true">${escapeHtml(initials(content.speaker.name))}</div>
      <div>
        <div class="speaker-name">${escapeHtml(content.speaker.name)}</div>
        <div class="muted">${escapeHtml(content.speaker.role)}</div>
      </div>
    </div>`;
}

function briefingView(mission, content, state, missions) {
  const progress = state.missions.inProgress;
  const resumable = progress?.missionId === mission.id;
  const otherInProgress = progress && !resumable ? getMissionById(missions, progress.missionId) : null;
  const record = state.missions.completed[mission.id];

  const message = content
    ? content.briefing.message.map((p) => `<p>${escapeHtml(p)}</p>`).join("")
    : `<p>${escapeHtml(mission.summary)}</p>`;
  const objectives = content
    ? `<h3 class="section-heading">Görev hedefleri</h3>
       <ul class="objective-list">${content.briefing.objectives.map((o) => `<li>${ICONS.missions}<span>${escapeHtml(o)}</span></li>`).join("")}</ul>`
    : "";

  let actions;
  if (!content) {
    actions = `<p class="preview-status"><span class="status status-warn">Hazırlanıyor</span> Bu görevin oynanışı Aşama ${mission.contentPhase ?? "?"} ile eklenecek.</p>`;
  } else if (resumable) {
    actions = `
      <div class="form-buttons">
        <button class="btn btn-primary" data-action="resume">Kaldığın yerden devam et (${stageTitle(progress.stageId)}) ${ICONS.arrowRight}</button>
        <button class="btn" data-action="restart">Baştan başla</button>
      </div>`;
  } else {
    const warn = otherInProgress
      ? `<p class="form-warning">Devam eden başka bir görevin var: "${escapeHtml(otherInProgress.title)}". Bu göreve başlarsan onun ilerlemesi silinir.</p>`
      : "";
    actions = `${warn}
      <div class="form-buttons">
        <button class="btn btn-primary" data-action="start">${record ? "Tekrar oyna" : "Göreve başla"} ${ICONS.arrowRight}</button>
        ${record && state.missions.lastReport?.missionId === mission.id ? `<button class="btn" data-action="show-report">Son raporu gör</button>` : ""}
      </div>`;
  }

  const recordLine = record
    ? `<p class="mission-record"><span class="stars">${starsText(record.stars)}</span> En iyi puan: <strong class="mono">${record.score}</strong> · Görev tamamlandı</p>`
    : "";

  return `
    <div class="mission-layout">
      <article class="panel briefing-panel">
        <div class="panel-title"><span>Görev brifingi</span></div>
        ${speakerBlock(content)}
        <div class="briefing-message">${message}</div>
        ${objectives}
        ${recordLine}
        ${actions}
      </article>
      <aside class="panel mission-side">
        <div class="panel-title"><span>Görev bilgileri</span></div>
        <dl class="mission-facts">
          <div><dt>Görev türü</dt><dd>${escapeHtml({ hikaye: "Hikâye görevi", teknik: "Teknik görev", test: "Test görevi", ileri: "İleri mühendislik" }[mission.type] ?? mission.type)}</dd></div>
          <div><dt>Ödül</dt><dd class="mono">+${mission.rewards.xp} XP · +${formatNumber(mission.rewards.credits)} kredi</dd></div>
        </dl>
        <h3 class="section-heading">Bilim konuları</h3>
        <ul class="chip-list">${mission.scienceTopics.map((t) => `<li class="chip">${escapeHtml(t)}</li>`).join("")}</ul>
        <p class="edu-note">Görevlerde tek doğru tasarım yoktur. Puan; teknik başarı, verimlilik, maliyet, tasarım kalitesi ve gereksinimlere göre hesaplanır.</p>
      </aside>
    </div>`;
}

function stageView(content, stageId) {
  const stage = content.stages[stageId];
  return `
    <article class="panel stage-panel">
      <div class="panel-title"><span>${stageTitle(stageId)} aşaması</span></div>
      ${speakerBlock(content)}
      <p class="stage-intro">${escapeHtml(stage.intro ?? "")}</p>
      <div class="stage-tasks">
        ${getStageTasks(content, stageId).map((task) => `<div class="task-slot" data-slot="${escapeHtml(task.id)}"></div>`).join("")}
      </div>
      <div class="stage-next" hidden></div>
    </article>`;
}

function reportView(mission, content, report, missions, state) {
  const sorted = sortMissions(missions);
  const next = sorted.find((m) => m.order === mission.order + 1);
  const nextUnlocked = next && isMissionUnlocked(next, state.missions.completed);
  const rows = report.criteria.map((c) => `
    <tr>
      <td>${c.title}</td>
      <td class="num mono">%${Math.round(c.weight * 100)}</td>
      <td class="report-bar-cell"><div class="bar"><div class="bar-fill" style="width:${c.score}%"></div></div></td>
      <td class="num mono">${c.score}</td>
    </tr>`).join("");
  const rewards = report.firstTime
    ? `<p class="report-rewards">${ICONS.star}<span>Kazandın: <strong class="mono">+${mission.rewards.xp} XP</strong> · <strong class="mono">+${formatNumber(mission.rewards.credits)} kredi</strong></span></p>`
    : `<p class="muted">Bu görevin ödülü daha önce alındı. En yüksek puanın kayıtlı.</p>`;

  return `
    <div class="mission-layout">
      <article class="panel report-panel">
        <div class="panel-title"><span>Görev raporu</span><span class="status status-ok">Tamamlandı</span></div>
        <div class="report-score">
          <div class="report-total mono">${report.total}<span>/100</span></div>
          <div class="report-stars stars" aria-label="${report.stars} yıldız">${starsText(report.stars)}</div>
        </div>
        <div class="table-wrap"><table class="data-table report-table">
          <thead><tr><th>Kriter</th><th class="num">Ağırlık</th><th>Başarı</th><th class="num">Puan</th></tr></thead>
          <tbody>${rows}</tbody>
        </table></div>
        ${rewards}
        <div class="form-buttons">
          ${nextUnlocked ? `<a class="btn btn-primary" href="#/gorev/${next.id}">Sıradaki görev: ${escapeHtml(next.title)} ${ICONS.arrowRight}</a>` : ""}
          <a class="btn" href="#/panel">Kontrol paneli</a>
          <button class="btn btn-ghost" data-action="start">Tekrar oyna</button>
        </div>
      </article>
      <aside class="panel mission-side">
        <div class="panel-title"><span>Değerlendirme</span></div>
        ${speakerBlock(content)}
        ${(content?.debrief ?? []).map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
      </aside>
    </div>`;
}

// ---------- Ekran ----------

export function createMissionScreen({ id }) {
  let root = null;
  let context = null;
  let mission = null;
  let content = null;
  let showReport = false;
  let taskViews = [];
  let disposed = false;

  function clearTasks() {
    taskViews.forEach((v) => v.destroy());
    taskViews = [];
  }

  function currentView() {
    const state = getState();
    const progress = state.missions.inProgress;
    if (showReport && state.missions.lastReport?.missionId === id) return { kind: "report" };
    if (content && progress?.missionId === id && progress.stageId !== "complete") return { kind: "stage", stageId: progress.stageId };
    return { kind: "briefing" };
  }

  function draw() {
    clearTasks();
    const state = getState();
    const missions = context.data.missions.missions;
    const view = currentView();
    const playable = content ? getPlayableStages(content) : [];

    let doneIds = [];
    let currentId = "briefing";
    if (view.kind === "stage") {
      currentId = view.stageId;
      doneIds = ["briefing", ...playable.slice(0, playable.indexOf(view.stageId))];
    } else if (view.kind === "report") {
      currentId = "complete";
      doneIds = MISSION_STAGES.map((s) => s.id);
    }

    let body = "";
    if (view.kind === "briefing") body = briefingView(mission, content, state, missions);
    if (view.kind === "stage") body = stageView(content, view.stageId);
    if (view.kind === "report") body = reportView(mission, content, state.missions.lastReport, missions, state);

    root.innerHTML = `
      <section class="mission-screen">
        ${header(mission, missions.length, view.kind === "stage")}
        ${stepper(currentId, doneIds)}
        ${body}
      </section>`;

    if (view.kind === "stage") mountStage(view.stageId);
  }

  function mountStage(stageId) {
    const progress = getState().missions.inProgress;
    for (const task of getStageTasks(content, stageId)) {
      const slot = root.querySelector(`[data-slot="${CSS.escape(task.id)}"]`);
      const view = renderTask(slot, task, {
        context,
        saved: progress.results[task.id] ?? null,
        onDone: (result) => {
          saveTaskResult(task, result);
          updateNextButton(stageId);
        },
      });
      taskViews.push(view);
    }
    updateNextButton(stageId);
  }

  function updateNextButton(stageId) {
    const results = getState().missions.inProgress?.results ?? {};
    const box = root.querySelector(".stage-next");
    if (!box || !isStageComplete(content, stageId, results)) return;
    const next = nextStageId(content, stageId);
    box.innerHTML = next === "complete"
      ? `<button class="btn btn-primary btn-large" data-action="finish">Görevi bitir ve raporu gör ${ICONS.arrowRight}</button>`
      : `<button class="btn btn-primary btn-large" data-action="next" data-next="${next}">Sonraki aşama: ${stageTitle(next)} ${ICONS.arrowRight}</button>`;
    box.hidden = false;
    if (!box.dataset.shown) {
      box.dataset.shown = "1";
      box.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function handleClick(event) {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    const playable = getPlayableStages(content ?? { stages: {} });
    if (action === "start" || action === "restart") {
      showReport = false;
      startMission(id, playable[0]);
      draw();
      window.scrollTo(0, 0);
    }
    if (action === "resume") draw();
    if (action === "show-report") { showReport = true; draw(); }
    if (action === "next") {
      setMissionStage(button.dataset.next);
      draw();
      window.scrollTo(0, 0);
    }
    if (action === "finish") {
      finishMission(content);
      showReport = true;
      draw();
      window.scrollTo(0, 0);
    }
    if (action === "exit") navigate("/bolum/missions");
  }

  return {
    title: "Görev",

    async render(container, appContext) {
      if (!hasActiveCareer()) {
        navigate("/");
        return;
      }
      root = container;
      context = appContext;
      const missions = context.data.missions.missions;
      mission = getMissionById(missions, id);

      if (!mission) {
        container.innerHTML = `<section class="panel"><h1>Görev bulunamadı</h1><a class="btn" href="#/bolum/missions">Görev listesi</a></section>`;
        return;
      }
      document.title = `${mission.title} — PROJECT ORBIT`;

      const state = getState();
      if (!isMissionUnlocked(mission, state.missions.completed)) {
        const prereq = getMissionById(missions, mission.prerequisites[0]);
        container.innerHTML = `
          <section class="mission-screen">
            ${header(mission, missions.length, false)}
            <article class="panel"><p class="preview-status"><span class="status status-fail">Kilitli</span> Bu görevi açmak için önce "${escapeHtml(prereq?.title ?? "")}" görevini tamamla.</p></article>
          </section>`;
        return;
      }

      container.innerHTML = `<p class="loading">Görev dosyası yükleniyor…</p>`;
      try {
        content = await getContent(mission);
      } catch (error) {
        container.innerHTML = `<section class="panel"><h1>Görev yüklenemedi</h1><p>${escapeHtml(error.message)}</p></section>`;
        return;
      }
      if (disposed) return;
      container.addEventListener("click", handleClick);
      draw();
    },

    destroy() {
      disposed = true;
      clearTasks();
      root?.removeEventListener("click", handleClick);
    },
  };
}

