/**
 * toast.js — Bildirimler
 *
 * Ekranın sağ altında beliren kısa bildirim kartları: görev tamamlandı,
 * seviye atlandı, yeni rozet kazanıldı. Birkaç saniye sonra kendiliğinden
 * kaybolur; fare üzerindeyken bekler, × ile kapatılabilir.
 *
 * Olay yolunu dinler; oyun mantığı bildirimlerden habersizdir.
 */

import { bus } from "../../core/event-bus.js";
import { escapeHtml, formatNumber } from "./dom.js";
import { ICONS } from "./icons.js";

const DURATION_MS = 6000;
let stack = null;

/** Bir bildirim gösterir. kind: "mission" | "level" | "achievement" | "info" */
export function showToast({ title, body = "", kind = "info", icon = "check" }) {
  if (!stack) return;
  const toast = document.createElement("div");
  toast.className = `toast toast-${kind}`;
  toast.setAttribute("role", "status");
  toast.innerHTML = `
    <div class="toast-icon">${ICONS[icon] ?? ICONS.check}</div>
    <div class="toast-text">
      <div class="toast-title">${escapeHtml(title)}</div>
      ${body ? `<div class="toast-body">${body}</div>` : ""}
    </div>
    <button class="toast-close" aria-label="Bildirimi kapat">×</button>`;

  let timer = null;
  const remove = () => {
    clearTimeout(timer);
    toast.classList.add("is-leaving");
    setTimeout(() => toast.remove(), 250);
  };
  const startTimer = () => (timer = setTimeout(remove, DURATION_MS));

  toast.querySelector(".toast-close").addEventListener("click", remove);
  toast.addEventListener("mouseenter", () => clearTimeout(timer));
  toast.addEventListener("mouseleave", startTimer);
  stack.appendChild(toast);
  startTimer();

  // En fazla 4 bildirim aynı anda
  while (stack.children.length > 4) stack.firstElementChild.remove();
}

export function initToasts(stackElement) {
  stack = stackElement;

  bus.on("mission:completed", ({ mission, stars, firstTime, rewards }) => {
    const starText = "★".repeat(stars) + "☆".repeat(3 - stars);
    const rewardText = firstTime && rewards
      ? ` · +${rewards.xp} XP, +${formatNumber(rewards.credits)} kredi`
      : " · Ödül daha önce alındı";
    showToast({
      kind: "mission",
      icon: "missions",
      title: `Görev tamamlandı: ${mission.title}`,
      body: `<span class="toast-stars">${starText}</span>${rewardText}`,
    });
  });

  bus.on("player:levelup", ({ level, rank }) => {
    showToast({
      kind: "level",
      icon: "star",
      title: `Seviye ${level}!`,
      body: `Unvanın: <strong>${escapeHtml(rank)}</strong>`,
    });
  });

  bus.on("achievement:unlocked", ({ achievement }) => {
    showToast({
      kind: "achievement",
      icon: achievement.icon,
      title: `Yeni rozet: ${achievement.title}`,
      body: escapeHtml(achievement.description),
    });
  });
}
