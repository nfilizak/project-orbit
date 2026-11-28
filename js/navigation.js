/**
 * navigation.js — Ekranlar arası geçiş (yönlendirici)
 *
 * Adres çubuğundaki "#" sonrası kısma göre hangi ekranın gösterileceğine
 * karar verir. Örnek: .../project-orbit/#/sistem  → sistem kontrol ekranı.
 *
 * Neden "#" (hash) kullanıyoruz? GitHub Pages sadece statik dosya sunar.
 * "#/panel" gibi adresler sunucuya gitmez, tarayıcıda kalır; böylece sayfa
 * yenilendiğinde "404 bulunamadı" hatası oluşmaz.
 *
 * Her ekran bir nesnedir:
 *   { title: "Başlık", render(container, context) { ... }, destroy() { ... } }
 */

import { bus } from "./core/event-bus.js";

const routes = new Map();
let container = null;
let context = null;
let activeScreen = null;
let defaultRoute = "/";

/** Bir adresi bir ekrana bağlar. */
export function registerRoute(path, screenFactory) {
  routes.set(path, screenFactory);
}

/** Belirtilen ekrana gider. */
export function navigate(path) {
  if (window.location.hash === `#${path}`) {
    renderCurrentRoute(); // aynı adrese tekrar basıldıysa yeniden çiz
  } else {
    window.location.hash = path;
  }
}

function currentPath() {
  const hash = window.location.hash.replace(/^#/, "");
  return hash || defaultRoute;
}

function renderCurrentRoute() {
  const path = currentPath();
  const factory = routes.get(path) ?? routes.get(defaultRoute);
  if (!factory) {
    container.innerHTML = `<p class="loading">Ekran bulunamadı: ${path}</p>`;
    return;
  }

  activeScreen?.destroy?.();
  container.innerHTML = "";
  activeScreen = factory();
  document.title = `${activeScreen.title ?? "PROJECT ORBIT"} — PROJECT ORBIT`;
  activeScreen.render(container, context);
  bus.emit("navigation:changed", { path });
}

/**
 * Yönlendiriciyi başlatır.
 * @param {HTMLElement} rootElement  ekranların çizileceği kutu
 * @param {object} appContext  ekranlara verilecek ortak bilgiler (veri, durum vb.)
 * @param {string} fallbackRoute  adres boş veya bilinmiyorsa açılacak ekran
 */
export function startRouter(rootElement, appContext, fallbackRoute) {
  container = rootElement;
  context = appContext;
  defaultRoute = fallbackRoute;
  window.addEventListener("hashchange", renderCurrentRoute);
  renderCurrentRoute();
}
