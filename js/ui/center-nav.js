/**
 * center-nav.js — Kalıcı merkez gezinme çubuğu
 *
 * Üst barın hemen altında duran yatay menü: Kontrol paneli, Harita ve
 * altı bölüm. Oyuncu hangi ekranda olursa olsun bir tıkla başka bir
 * bölüme geçebilir. Kilitli bölümler kilit ikonuyla görünür.
 *
 * Bu bir "ekran" değil; sayfada sürekli durur. Ekran değiştikçe
 * (navigation:changed) ve durum değiştikçe (state:changed) kendini
 * yeniden çizer. Ana menüde ve geliştirici ekranında gizlenir.
 */

import { bus } from "../core/event-bus.js";
import { getState } from "../core/game-state.js";
import { hasActiveCareer } from "../core/actions.js";
import { isSectionUnlocked } from "../systems/sections.js";
import { currentPath } from "../navigation.js";
import { ICONS } from "./components/icons.js";

const HIDDEN_ON = new Set(["/", "/sistem"]);

function linkHtml({ href, label, icon, active, locked, title }) {
  const classes = ["nav-link", active ? "is-current" : "", locked ? "is-locked" : ""].join(" ");
  const aria = active ? 'aria-current="page"' : "";
  if (locked) {
    return `<span class="${classes}" title="${title}" aria-disabled="true">${ICONS.lock}<span>${label}</span></span>`;
  }
  return `<a class="${classes}" href="${href}" ${aria}>${icon ?? ""}<span>${label}</span></a>`;
}

export function initCenterNav(navElement, context) {
  function draw() {
    const path = currentPath();
    if (HIDDEN_ON.has(path) || !hasActiveCareer()) {
      navElement.hidden = true;
      navElement.innerHTML = "";
      return;
    }
    const state = getState();
    const sectionLinks = context.data.sections.sections.map((section) => {
      const href = `#/bolum/${section.id}`;
      const locked = !isSectionUnlocked(section, state.missions.completed, state.settings.mode);
      return linkHtml({
        href,
        label: section.title,
        icon: ICONS[section.icon],
        active: path === href.slice(1) || (section.id === "laboratories" && path.startsWith("/lab/")),
        locked,
        title: "Bu bölüm henüz kilitli",
      });
    });

    navElement.hidden = false;
    navElement.innerHTML = `
      <div class="center-nav-inner">
        ${linkHtml({ href: "#/panel", label: "Kontrol paneli", icon: ICONS.dashboard, active: path === "/panel" })}
        ${linkHtml({ href: "#/merkez", label: "Harita", icon: ICONS.map, active: path === "/merkez" })}
        <span class="nav-divider" aria-hidden="true"></span>
        ${sectionLinks.join("")}
        <span class="nav-spacer" aria-hidden="true"></span>
        ${linkHtml({ href: "#/profil", label: "Profil", icon: ICONS.user, active: path === "/profil" })}
      </div>`;
  }

  bus.on("navigation:changed", draw);
  bus.on("state:changed", draw);
  draw();
}
