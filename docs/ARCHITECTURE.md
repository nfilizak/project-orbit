# PROJECT ORBIT — Mimari

Bu belge kodun nasıl düzenlendiğini ve neden böyle düzenlendiğini anlatır.

## Temel kural

**Oyun mantığı ekranı bilmez.** Hesaplar (fizik, kütle, puan) ve oyun durumu, ekrana çizim yapan koddan tamamen ayrıdır. Bu sayede:

- Hesaplar ekran açmadan test edilebilir (bkz. `#/sistem` ekranı).
- 2D çizim ileride Three.js ile 3D'ye çevrildiğinde oyun mantığı değişmez.
- Unity'ye geçilirse JSON verileri, formüller ve kurallar aynen taşınabilir.

## Katmanlar

```
data/ (JSON)  →  core/ + systems/ (saf mantık)  →  event bus  →  ui/ + render/ (ekran)
```

| Katman | Klasör | Görevi | DOM'a dokunur mu? |
|---|---|---|---|
| Veri | `data/` | Görevler, parçalar, teknolojiler | Hayır |
| Çekirdek | `js/core/` | Oyun durumu, kayıt, olay yolu, ilerleme, veri yükleme | Hayır |
| Sistemler | `js/systems/` | Fizik formülleri, tasarım hesapları, simülasyon, görev puanlama | Hayır |
| Arayüz | `js/ui/` | Ekranlar, butonlar, paneller | Evet |
| Çizici | `js/render/` | Uzay aracı ve sahne çizimi | Evet |

## Modüller

| Dosya | Görev |
|---|---|
| `js/app.js` | Verileri yükler, durumu başlatır, ekranları kaydeder |
| `js/navigation.js` | `#/adres` biçiminde ekran geçişi; `#/bolum/:id` gibi parametreli adresler (GitHub Pages'te 404 oluşmaz) |
| `js/core/actions.js` | Oyun eylemleri: yeni kariyer, görev tamamlama ve ödüller. Arayüz durumu bu fonksiyonlarla değiştirir |
| `js/core/event-bus.js` | Modüller arası haberleşme (yayınla / dinle) |
| `js/core/storage.js` | localStorage kaydı; kullanılamazsa geçici bellek |
| `js/core/game-state.js` | Oyunun tek doğru kaynağı; sürümlü kayıt formatı |
| `js/core/progression.js` | XP, seviye, unvan ve oyuncu istatistikleri |
| `js/core/data-loader.js` | JSON dosyalarını yükler, anlaşılır hata verir |
| `js/systems/physics.js` | Eğitim amaçlı formüller (Ohm, Newton, sürükleme, roket denklemi, yörünge, ısı) |
| `js/systems/engineering.js` | Tasarım özeti: kütle, kütle merkezi, enerji dengesi, maliyet |
| `js/systems/simulation.js` | Sabit zaman adımlı simülasyon çalıştırıcısı |
| `js/systems/missions.js` | Görev aşamaları, kilit durumu, aktif görev seçimi, 5 kriterli puanlama |
| `js/systems/sections.js` | Altı ana bölümün kilit mantığı (`data/sections.json`) |
| `js/systems/achievements.js` | Başarı rozetlerinin koşul kontrolü ve ilerleme hesabı (`data/achievements.json`) |
| `js/systems/center.js` | Harita modeli: binaların açık/kilitli durumu ve aktif görevin binası (`data/center-map.json`) |
| `js/render/renderer-2d.js` | Canvas çizici; 3D çizici aynı arayüzü uygulayacak |
| `js/ui/main-menu.js` | Ana menü ve yeni kariyer formu (`#/`) |
| `js/ui/dashboard.js` | Görev kontrol merkezi (`#/panel`) |
| `js/ui/section-preview.js` | Henüz geliştirilmemiş bölümlerin bilgi ekranı (`#/bolum/:id`) |
| `js/ui/center-screen.js` | Tam ekran merkez haritası ve bina ayrıntı paneli (`#/merkez`) |
| `js/ui/profile.js` | Araştırmacı profili: kimlik, istatistik, unvanlar, rozetler, görev geçmişi (`#/profil`) |
| `js/ui/components/toast.js` | Bildirimler: görev tamamlandı, seviye atlandı, yeni rozet |
| `js/ui/components/identity.js` | Baş harfler ve araştırmacı kimlik numarası |
| `js/ui/center-nav.js` | Oyun içi ekranlarda sürekli görünen bölüm gezinme çubuğu |
| `js/ui/components/center-map.js` | SVG kampüs haritası çizimi; fare ve klavye (Tab + Enter) etkileşimi |
| `js/ui/components/` | Ortak yardımcılar (`dom.js`) ve SVG ikonlar (`icons.js`) |
| `js/ui/system-check.js` | Geliştirici kontrol ve test ekranı (`#/sistem`) |

## Ekran adresleri

| Adres | Ekran |
|---|---|
| `#/` | Ana menü |
| `#/panel` | Görev kontrol merkezi (kariyer yoksa ana menüye yönlendirir) |
| `#/merkez` | Tam ekran araştırma merkezi haritası |
| `#/profil` | Araştırmacı profili |
| `#/bolum/missions` … `#/bolum/exploration` | Bölüm ekranları |
| `#/sistem` | Geliştirici kontrolleri |

## Bölümler arası ilişki

- **Research** yeni teknolojileri açar → teknolojiler yeni **parçaları** açar (`components.json` → `unlockedBy`).
- Parçalar **Laboratories**'te test edilir, **Engineering**'de tasarıma eklenir.
- Tasarımlar **Hangar**'da saklanır (`state.hangar.spacecraft`).
- Bölümler kademeli açılır: her bölümün `unlockAfter` görevi tamamlanınca kilidi kalkar (serbest modda hepsi açık).
- **Missions** ve **Exploration** Hangar'daki araçlarla oynanır; sonuçlar XP, kredi ve yeni teknoloji kazandırır.

## Durum değiştirme kuralı

Arayüz durumu doğrudan değiştirmez:

```js
update((draft) => { draft.player.xp += 10; }, "neden");
```

`update()` değişikliği uygular, kaydeder ve `state:changed` olayını yayınlar. Ekranlar bu olayı dinleyip kendini günceller.

## Kayıt formatı ve sürümler

Kayıtta `schemaVersion` alanı bulunur. Yeni bir alan eklendiğinde (ör. Aşama 4'teki `achievements`) eski kayıtlar varsayılan değerlerle otomatik tamamlanır; sürüm numarasını artırmak yalnızca mevcut bir alanın anlamı değiştiğinde gerekir. Format değiştiğinde `game-state.js` içindeki `migrate()` fonksiyonu eski kayıtları yeni formata çevirir; oyuncuların ilerlemesi kaybolmaz.

## 3D'ye hazırlık

- Tasarımdaki her parçanın konumu `{ x, y, z }` olarak saklanır; 2D ekran `z`'yi kullanmaz.
- Çizici yalnızca düz veri biçiminde bir **sahne tanımı** alır. `renderer-3d.js` aynı `mount / render / destroy` fonksiyonlarını Three.js ile uygulayacak.
- Simülasyon sayı üretir, çizmez.
- Merkez haritası da aynı yaklaşımı kullanır: `buildCenterModel()` bina konumlarını ve durumlarını düz veri olarak verir; SVG çizimi ayrı bir bileşendedir. 3D kampüs aynı modelden çizilebilir.

## GitHub Pages notları

- Tüm yollar göreli (`./css/...`, `./data/...`); site alt adreste (`/project-orbit/`) çalışır.
- `.nojekyll` dosyası, GitHub'ın dosyaları Jekyll ile işlemesini engeller.
- Ekran adresleri `#` ile yazılır, böylece sayfa yenilemede 404 hatası oluşmaz.
