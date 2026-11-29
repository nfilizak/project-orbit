/**
 * profile.js — Araştırmacı profili (#/profil)
 *
 * Gösterilenler:
 *  - Kimlik kartı: ad (değiştirilebilir), kimlik no, unvan, seviye, katılım tarihi
 *  - İstatistikler: görev, ortalama ve en yüksek puan, yıldız, kredi, teknoloji, rozet
 *  - Unvan basamakları: hangi unvanlara ulaşıldı, sıradaki için kaç seviye kaldı
 *  - Görev geçmişi: tamamlanan görevler, puan, yıldız, tarih
 *  - Başarı rozetleri: kazanılanlar ve ilerleme çubuklarıyla kazanılmayanlar
 *  - Kariyeri sıfırlama (onaylı)
 */

import { bus } from "../core/event-bus.js";
import { getState } from "../core/game-state.js";
import { hasActiveCareer, renamePlayer, resetCareer, validatePlayerName, PLAYER_NAME_MAX } from "../core/actions.js";
import { RANKS, levelProgress, rankForLevel, nextRank, computePlayerStats } from "../core/progression.js";
import { sortMissions } from "../systems/missions.js";
import { isAchievementEarned, achievementProgress } from "../systems/achievements.js";
import { navigate } from "../navigation.js";
import { escapeHtml, formatNumber, formatShortDate } from "./components/dom.js";
import { ICONS } from "./components/icons.js";
import { initials, researcherId } from "./components/identity.js";

const pad2 = (n) => String(n).padStart(2, "0");
const starsText = (n) => "★".repeat(n) + "☆".repeat(3 - n);

function identityCard(state, editing) {
  const { player } = state;
  const progress = levelProgress(player.level, player.xp);
  const nameBlock = editing
    ? `<form class="rename-form" novalidate>
         <label for="rename-input" class="sr-only">Yeni ad</label>
         <input id="rename-input" type="text" maxlength="${PLAYER_NAME_MAX}" value="${escapeHtml(player.name)}" autocomplete="off">
         <div class="form-buttons">
           <button type="submit" class="btn btn-primary">Kaydet</button>
           <button type="button" class="btn" data-action="cancel-rename">Vazgeç</button>
         </div>
         <p class="form-error" id="rename-error" role="alert"></p>
       </form>`
    : `<h2 class="player-name">${escapeHtml(player.name)}</h2>
       <div class="muted">${rankForLevel(player.level)}</div>
       <button class="link-button" data-action="rename">Adı değiştir</button>`;

  return `
    <article class="panel id-card">
      <div class="panel-title"><span>Araştırmacı kimliği</span><span class="mono">${researcherId(state)}</span></div>
      <div class="player-head">
        <div class="avatar avatar-large" aria-hidden="true">${escapeHtml(initials(player.name))}</div>
        <div class="id-name">${nameBlock}</div>
      </div>
      <div class="level-row"><span>Seviye <strong>${player.level}</strong></span><span class="mono">${progress.xp} / ${progress.needed} XP</span></div>
      <div class="bar"><div class="bar-fill" style="width:${Math.round(progress.ratio * 100)}%"></div></div>
      <dl class="id-meta">
        <div><dt>Kurum</dt><dd>Uluslararası Uzay Araştırma Merkezi</dd></div>
        <div><dt>Uzmanlık</dt><dd>${player.specialization ? escapeHtml(player.specialization) : '<span class="muted">İlk görevde seçilecek</span>'}</dd></div>
        <div><dt>Katılım</dt><dd>${formatShortDate(state.createdAt)}</dd></div>
      </dl>
    </article>`;
}

function statsPanel(state, data) {
  const stats = computePlayerStats(state);
  const totalMissions = data.missions.missions.length;
  const earned = Object.keys(state.achievements.unlocked).length;
  const items = [
    ["Tamamlanan görev", `${stats.completedCount} / ${totalMissions}`],
    ["Ortalama puan", stats.completedCount ? `${stats.averageScore}` : "—"],
    ["En yüksek puan", stats.completedCount ? `${stats.bestScore}` : "—"],
    ["Toplam yıldız", `${stats.totalStars} / ${totalMissions * 3}`],
    ["Kredi", formatNumber(state.player.credits)],
    ["Teknoloji", `${state.research.unlocked.length} / ${data.technologies.technologies.length}`],
    ["Rozet", `${earned} / ${data.achievements.achievements.length}`],
    ["Üç yıldızlı görev", `${stats.threeStarCount}`],
  ];
  return `
    <article class="panel">
      <div class="panel-title"><span>İstatistikler</span></div>
      <dl class="stat-grid stat-grid-4">
        ${items.map(([label, value]) => `<div><dt>${label}</dt><dd class="mono">${value}</dd></div>`).join("")}
      </dl>
    </article>`;
}

function rankLadder(state) {
  const level = state.player.level;
  const current = rankForLevel(level);
  const next = nextRank(level);
  const steps = RANKS.map((rank) => {
    const reached = level >= rank.minLevel;
    const isCurrent = rank.title === current;
    return `
      <li class="rank-step ${reached ? "is-reached" : ""} ${isCurrent ? "is-current" : ""}">
        <span class="rank-dot">${reached ? ICONS.check : ""}</span>
        <span class="rank-title">${rank.title}</span>
        <span class="rank-level mono">Seviye ${rank.minLevel}+</span>
      </li>`;
  }).join("");
  const nextText = next
    ? `Sıradaki unvan: <strong>${next.title}</strong> · seviye ${next.minLevel} (${next.minLevel - level} seviye kaldı)`
    : "En yüksek unvana ulaştın.";
  return `
    <article class="panel">
      <div class="panel-title"><span>Unvan basamakları</span></div>
      <ol class="rank-ladder">${steps}</ol>
      <p class="muted rank-next">${nextText}</p>
    </article>`;
}

function missionHistory(state, data) {
  const completed = state.missions.completed;
  const rows = sortMissions(data.missions.missions)
    .filter((m) => completed[m.id])
    .map((m) => {
      const record = completed[m.id];
      return `
        <tr>
          <td class="mono">${pad2(m.order)}</td>
          <td>${escapeHtml(m.title)} <span class="muted" lang="en">· ${escapeHtml(m.codeName)}</span></td>
          <td class="mono num">${record.score}</td>
          <td class="stars">${starsText(record.stars)}</td>
          <td class="muted">${formatShortDate(record.completedAt)}</td>
        </tr>`;
    })
    .join("");
  const body = rows
    ? `<div class="table-wrap"><table class="data-table">
         <thead><tr><th>#</th><th>Görev</th><th class="num">Puan</th><th>Yıldız</th><th>Tarih</th></tr></thead>
         <tbody>${rows}</tbody>
       </table></div>`
    : `<p class="muted">Henüz tamamlanan görev yok. İlk görevin kontrol panelinde seni bekliyor.</p>`;
  return `
    <article class="panel">
      <div class="panel-title"><span>Görev geçmişi</span></div>
      ${body}
    </article>`;
}

function achievementsPanel(state, data) {
  const list = data.achievements.achievements;
  const unlocked = state.achievements.unlocked;
  const stats = computePlayerStats(state);
  const cards = list.map((a) => {
    const date = unlocked[a.id];
    const earned = Boolean(date) || isAchievementEarned(a, state, stats);
    let footer = "";
    if (earned) {
      footer = `<span class="ach-date">${ICONS.check} ${date ? formatShortDate(date) : "Kazanıldı"}</span>`;
    } else {
      const p = achievementProgress(a, state, stats);
      footer = p
        ? `<div class="bar bar-thin"><div class="bar-fill" style="width:${Math.round((p.current / p.target) * 100)}%"></div></div>
           <span class="ach-progress mono">${formatNumber(p.current)} / ${formatNumber(p.target)}</span>`
        : `<span class="ach-progress">${ICONS.lock} Kilitli</span>`;
    }
    return `
      <li class="ach-card ${earned ? "is-earned" : ""}">
        <div class="ach-icon">${ICONS[a.icon] ?? ICONS.star}</div>
        <div class="ach-body">
          <h3>${escapeHtml(a.title)}</h3>
          <p>${escapeHtml(a.description)}</p>
          ${footer}
        </div>
      </li>`;
  }).join("");
  const count = Object.keys(unlocked).length;
  return `
    <article class="panel">
      <div class="panel-title"><span>Başarı rozetleri</span><span class="mono">${count} / ${list.length}</span></div>
      <ul class="ach-grid">${cards}</ul>
    </article>`;
}

function dangerZone(confirming) {
  return `
    <article class="panel danger-zone">
      <div class="panel-title"><span>Kariyer</span></div>
      ${confirming
        ? `<p class="form-warning">Emin misin? Tüm görevler, seviye, kredi ve rozetler silinecek. Bu işlem geri alınamaz.</p>
           <div class="form-buttons">
             <button class="btn btn-danger" data-action="reset-yes">Evet, kariyeri sıfırla</button>
             <button class="btn" data-action="reset-no">Vazgeç</button>
           </div>`
        : `<p class="muted">Baştan başlamak istersen kariyerini sıfırlayabilirsin.</p>
           <button class="btn" data-action="reset">Kariyeri sıfırla</button>`}
    </article>`;
}

export function createProfileScreen() {
  let root = null;
  let context = null;
  let editing = false;
  let confirming = false;
  let unsubscribe = null;

  function draw() {
    const state = getState();
    const data = context.data;
    root.innerHTML = `
      <section class="profile">
        <header class="dashboard-header">
          <div>
            <p class="eyebrow">Uluslararası Uzay Araştırma Merkezi</p>
            <h1>Araştırmacı profili</h1>
          </div>
          <a class="btn btn-ghost" href="#/panel">${ICONS.arrowLeft} Kontrol paneli</a>
        </header>
        <div class="dash-grid profile-top">
          ${identityCard(state, editing)}
          <div>${statsPanel(state, data)}${rankLadder(state)}</div>
        </div>
        <div class="profile-stack">
          ${achievementsPanel(state, data)}
          ${missionHistory(state, data)}
          ${dangerZone(confirming)}
        </div>
      </section>`;
    if (editing) {
      const input = root.querySelector("#rename-input");
      input.focus();
      input.select();
      input.addEventListener("input", () => (root.querySelector("#rename-error").textContent = ""));
    }
  }

  function handleClick(event) {
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (!action) return;
    if (action === "rename") { editing = true; draw(); }
    if (action === "cancel-rename") { editing = false; draw(); }
    if (action === "reset") { confirming = true; draw(); }
    if (action === "reset-no") { confirming = false; draw(); }
    if (action === "reset-yes") { resetCareer(); navigate("/"); }
  }

  function handleSubmit(event) {
    event.preventDefault();
    const input = root.querySelector("#rename-input");
    const error = validatePlayerName(input.value);
    if (error) {
      root.querySelector("#rename-error").textContent = error;
      input.focus();
      return;
    }
    editing = false;
    renamePlayer(input.value); // state:changed → draw()
  }

  return {
    title: "Profil",

    render(container, appContext) {
      if (!hasActiveCareer()) {
        navigate("/");
        return;
      }
      root = container;
      context = appContext;
      draw();
      container.addEventListener("click", handleClick);
      container.addEventListener("submit", handleSubmit);
      unsubscribe = bus.on("state:changed", () => {
        if (hasActiveCareer()) draw();
      });
    },

    destroy() {
      unsubscribe?.();
      root?.removeEventListener("click", handleClick);
      root?.removeEventListener("submit", handleSubmit);
    },
  };
}
