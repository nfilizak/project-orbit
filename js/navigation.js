/**
 * navigation.js — Ekranlar arası geçiş (yönlendirici)
 *
 * Adres çubuğundaki "#" sonrası kısma göre hangi ekranın gösterileceğine
 * karar verir. Örnekler:
 *   .../project-orbit/#/          → ana menü
 *   .../project-orbit/#/panel     → kontrol paneli
 *   .../project-orbit/#/bolum/hangar → "hangar" parametresiyle bölüm ekranı
 *
 * Neden "#" (hash) kullanıyoruz? GitHub Pages sadece statik dosya sunar.
 * "#/panel" gibi adresler sunucuya gitmez, tarayıcıda kalır; böylece sayfa
 * yenilendiğinde "404 bulunamadı" hatası oluşmaz.
 *
 * Her ekran bir nesnedir:
 *   { title: "Başlık", render(container, context) { ... }, destroy() { ... } }
 * Ekran üreten fonksiyona adresteki parametreler verilir: factory({ id: "hangar" }).
 */

import { bus } from "./core/event-bus.js";

/** @type {Array<{ pattern: string, regex: RegExp, keys: string[], factory: Function }>} */
const routes = [];
let container = null;
let context = null;
let activeScreen = null;
let fallbackRoute = "/";

/** "/bolum/:id" gibi bir kalıbı düzenli ifadeye çevirir. */
function compilePattern(pattern) {
  const keys = [];
  const source = pattern
    .split("/")
    .map((segment) => {
      if (segment.startsWith(":")) {
        keys.push(segment.slice(1));
        return "([^/]+)";
      }
      return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("/");
  return { regex: new RegExp(`^${source}$`), keys };
}

/** Bir adres kalıbını bir ekrana bağlar. */
export function registerRoute(pattern, screenFactory) {
  routes.push({ pattern, ...compilePattern(pattern), factory: screenFactory });
}

/** Belirtilen ekrana gider. */
export function navigate(path) {
  if (window.location.hash === `#${path}`) {
    renderCurrentRoute(); // aynı adrese tekrar gidildiyse yeniden çiz
  } else {
    window.location.hash = path;
  }
}

export function currentPath() {
  const hash = window.location.hash.replace(/^#/, "");
  return hash || "/";
}

function matchRoute(path) {
  for (const route of routes) {
    const match = route.regex.exec(path);
    if (match) {
      const params = Object.fromEntries(
        route.keys.map((key, index) => [key, decodeURIComponent(match[index + 1])])
      );
      return { route, params };
    }
  }
  return null;
}

function renderCurrentRoute() {
  const path = currentPath();
  const found = matchRoute(path) ?? matchRoute(fallbackRoute);
  if (!found) {
    container.innerHTML = `<p class="loading">Ekran bulunamadı.</p>`;
    return;
  }

  activeScreen?.destroy?.();
  container.innerHTML = "";
  activeScreen = found.route.factory(found.params);
  document.title = activeScreen.title ? `${activeScreen.title} — PROJECT ORBIT` : "PROJECT ORBIT";
  activeScreen.render(container, context);
  window.scrollTo(0, 0);
  bus.emit("navigation:changed", { path, pattern: found.route.pattern, params: found.params });
}

/**
 * Yönlendiriciyi başlatır.
 * @param {HTMLElement} rootElement  ekranların çizileceği kutu
 * @param {object} appContext  ekranlara verilecek ortak bilgiler (veri, sürüm vb.)
 * @param {string} defaultRoute  adres bilinmiyorsa açılacak ekran
 */
export function startRouter(rootElement, appContext, defaultRoute = "/") {
  container = rootElement;
  context = appContext;
  fallbackRoute = defaultRoute;
  window.addEventListener("hashchange", renderCurrentRoute);
  renderCurrentRoute();
}
