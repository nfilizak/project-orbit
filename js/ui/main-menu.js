/**
 * main-menu.js — Ana menü ekranı (#/)
 *
 * Oyunun açılış ekranı. Oyuncu buradan:
 *  - kayıtlı kariyerine devam eder,
 *  - yeni bir kariyer başlatır (adını girerek),
 *  - ileride serbest moda (Sandbox, Aşama 9) geçer.
 */

import { getState } from "../core/game-state.js";
import {
  hasActiveCareer,
  startNewCareer,
  validatePlayerName,
  PLAYER_NAME_MAX,
} from "../core/actions.js";
import { rankForLevel } from "../core/progression.js";
import { navigate } from "../navigation.js";
import { escapeHtml } from "./components/dom.js";
import { ICONS } from "./components/icons.js";

function menuView() {
  const state = getState();
  const career = hasActiveCareer();
  const careerLine = career
    ? `<p class="menu-career">Kayıtlı kariyer: <strong>${escapeHtml(state.player.name)}</strong> · Seviye ${state.player.level} · ${rankForLevel(state.player.level)}</p>`
    : "";

  return `
    <div class="menu-actions">
      ${careerLine}
      ${career ? `<button class="btn btn-primary btn-large" data-action="continue">Kariyere devam et ${ICONS.arrowRight}</button>` : ""}
      <button class="btn ${career ? "" : "btn-primary"} btn-large" data-action="new">Yeni kariyer başlat</button>
      <button class="btn btn-large" disabled title="Aşama 9'da açılacak">
        Serbest mod (Sandbox) <span class="badge">Yakında</span>
      </button>
    </div>`;
}

function newCareerView() {
  const career = hasActiveCareer();
  return `
    <form class="menu-form" novalidate>
      <h2>Kabul formu</h2>
      <p class="muted">Uluslararası Uzay Araştırma Merkezi seni genç araştırmacı programına kabul etti. Kimlik kartın için adını yaz.</p>
      <label for="player-name">Araştırmacı adı</label>
      <input id="player-name" name="playerName" type="text" autocomplete="off" maxlength="${PLAYER_NAME_MAX}" placeholder="Ör. Ayşe Yılmaz" required>
      <p class="form-error" id="name-error" role="alert"></p>
      ${career ? `<p class="form-warning">Dikkat: Yeni kariyer başlatırsan mevcut ilerlemen silinir.</p>` : ""}
      <div class="form-buttons">
        <button type="submit" class="btn btn-primary">Kariyere başla</button>
        <button type="button" class="btn" data-action="back">Vazgeç</button>
      </div>
    </form>`;
}

export function createMainMenuScreen() {
  let root = null;

  function showView(view) {
    const slot = root.querySelector("#menu-slot");
    slot.innerHTML = view === "new" ? newCareerView() : menuView();
    if (view === "new") {
      const input = slot.querySelector("#player-name");
      const error = slot.querySelector("#name-error");
      input.focus();
      input.addEventListener("input", () => (error.textContent = ""));
    }
  }

  function handleClick(event) {
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (action === "continue") navigate("/panel");
    if (action === "new") showView("new");
    if (action === "back") showView("menu");
  }

  function handleSubmit(event) {
    event.preventDefault();
    const input = root.querySelector("#player-name");
    const error = validatePlayerName(input.value);
    if (error) {
      root.querySelector("#name-error").textContent = error;
      input.focus();
      return;
    }
    startNewCareer(input.value);
    navigate("/panel");
  }

  return {
    title: "Ana Menü",

    render(container, context) {
      root = container;
      container.innerHTML = `
        <section class="menu">
          <div class="menu-hero">
            <div class="orbit-visual" aria-hidden="true">
              <div class="orbit-planet"></div>
              <div class="orbit-ring"><div class="orbit-satellite"></div></div>
              <div class="orbit-ring orbit-ring-outer"><div class="orbit-satellite orbit-satellite-small"></div></div>
            </div>
            <div class="menu-titles">
              <p class="eyebrow">Uzay Mühendisliği ve Keşif Simülatörü</p>
              <h1 class="menu-title">PROJECT ORBIT</h1>
              <p class="menu-slogan">Tasarla. Mühendislik yap. Keşfet.</p>
              <p class="menu-story">Yıl 2042. Uluslararası Uzay Araştırma Merkezi'ne genç bir araştırmacı olarak kabul edildin.
              Devreler kuracak, uzay aracı tasarlayacak, simülasyonlar çalıştıracak ve ilk görevine hazırlanacaksın.</p>
            </div>
          </div>
          <div class="menu-panel panel">
            <div id="menu-slot"></div>
          </div>
          <footer class="menu-footer">
            <span class="mono">v${context.version}</span>
            <a href="#/sistem">Sistem kontrolü</a>
          </footer>
        </section>`;

      container.addEventListener("click", handleClick);
      container.addEventListener("submit", handleSubmit);
      showView("menu");
    },

    destroy() {
      root?.removeEventListener("click", handleClick);
      root?.removeEventListener("submit", handleSubmit);
    },
  };
}
