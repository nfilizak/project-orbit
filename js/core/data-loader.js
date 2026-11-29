/**
 * data-loader.js — JSON veri dosyalarını yükler
 *
 * Görevler, parçalar ve teknolojiler kodda değil data/ klasöründeki
 * JSON dosyalarında durur. Yeni bir görev eklemek için kod yazmak
 * gerekmez; ilgili JSON dosyasına kayıt eklemek yeterlidir.
 *
 * Not: Tarayıcılar, sayfa çift tıklanarak (file://) açıldığında güvenlik
 * nedeniyle JSON okumaya izin vermez. Oyun GitHub Pages'te veya yerel
 * bir sunucuda (README'ye bakın) çalıştırılmalıdır.
 */

// Göreli yollar: GitHub Pages alt adresinde de doğru çalışır.
const DATA_FILES = {
  missions: "./data/missions.json",
  components: "./data/components.json",
  technologies: "./data/technologies.json",
  sections: "./data/sections.json",
  centerMap: "./data/center-map.json",
  achievements: "./data/achievements.json",
  labs: "./data/labs.json",
};

export class DataLoadError extends Error {}

async function fetchJSON(path) {
  const response = await fetch(path, { cache: "no-cache" });
  if (!response.ok) {
    throw new DataLoadError(`${path} yüklenemedi (HTTP ${response.status}).`);
  }
  try {
    return await response.json();
  } catch {
    throw new DataLoadError(`${path} geçerli bir JSON değil. Virgül veya tırnak hatası olabilir.`);
  }
}

/** Bir görevin içerik dosyasını yükler (ör. ./data/missions/m01.json). */
export async function loadMissionContent(path) {
  return fetchJSON(path);
}

/** Tüm veri dosyalarını paralel olarak yükler. */
export async function loadGameData() {
  if (window.location.protocol === "file:") {
    throw new DataLoadError(
      "Oyun dosyadan (file://) açılmış. Lütfen GitHub Pages adresini veya yerel sunucuyu kullanın."
    );
  }
  const entries = await Promise.all(
    Object.entries(DATA_FILES).map(async ([name, path]) => [name, await fetchJSON(path)])
  );
  return Object.freeze(Object.fromEntries(entries));
}
