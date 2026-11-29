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
| `js/systems/tasks.js` | Alıştırma türlerinin kontrolü ve puanlaması; Türkçe sayı okuma ("7,67", "400.000") |
| `js/systems/mission-runner.js` | Görev akışı (aşamalar), görev raporu ve içerik dosyası doğrulama |
| `js/systems/circuit.js` | Doğru akım devre çözücü: Ohm kanunu, seri/paralel, LED (sabit gerilim düşümü), anahtar, kısa devre, güç |
| `js/systems/spacecraft.js` | CubeSat yerleşimi, kütle merkezi, hacim, enerji, maliyet; görev kuralı kontrolleri ve tasarım puanı |
| `js/systems/center.js` | Harita modeli: binaların açık/kilitli durumu ve aktif görevin binası (`data/center-map.json`) |
| `js/render/renderer-2d.js` | Canvas çizici; 3D çizici aynı arayüzü uygulayacak |
| `js/ui/main-menu.js` | Ana menü ve yeni kariyer formu (`#/`) |
| `js/ui/dashboard.js` | Görev kontrol merkezi (`#/panel`) |
| `js/ui/section-preview.js` | Henüz geliştirilmemiş bölümlerin bilgi ekranı (`#/bolum/:id`) |
| `js/ui/center-screen.js` | Tam ekran merkez haritası ve bina ayrıntı paneli (`#/merkez`) |
| `js/ui/missions-list.js` | Görev listesi ve yarıda kalan görev kartı (`#/bolum/missions`) |
| `js/ui/mission-screen.js` | Görev ekranı: brifing, aşamalar, rapor (`#/gorev/:id`) |
| `js/ui/tasks/task-views.js` | Alıştırma ekranları: sıralama, sayısal, tablodan satır seçme, çoktan seçmeli |
| `js/ui/labs-overview.js` | Laboratuvar Kompleksi (`#/bolum/laboratories`, `data/labs.json`) |
| `js/ui/electronics-lab.js` | Serbest elektronik laboratuvarı (`#/lab/elektronik`) |
| `js/ui/designer-screen.js` | Serbest uzay aracı tasarımı ve hangara kaydetme (`#/bolum/engineering`) |
| `js/ui/components/circuit-board.js` | Devre tahtası: SVG şema, akım animasyonu, eleman kartları |
| `js/ui/components/spacecraft-designer.js` | Tasarım bileşeni: parça kataloğu, yan görünüm çizimi, iç yığın, ölçümler, kontroller |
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
| `#/bolum/missions` | Görev listesi |
| `#/gorev/m01` … | Görev ekranı |
| `#/bolum/laboratories` | Laboratuvar Kompleksi |
| `#/lab/elektronik` | Elektronik laboratuvarı |
| `#/bolum/engineering` | Uzay aracı tasarımı ve hangar |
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

## Yeni görev nasıl eklenir?

Görevler kod yazmadan, JSON dosyalarıyla eklenir.

1. `data/missions/` klasörüne yeni bir içerik dosyası ekle (örnek: `m01.json`).
2. `data/missions.json` içinde ilgili görevin kaydına `"contentFile": "./data/missions/m02.json"` satırını ekle.
3. Tarayıcıda `#/sistem` sayfasını aç. "Görev içerik dosyaları" kontrolü, dosyadaki hataları (eksik alan, geçersiz cevap indeksi, puan kaynağı olmayan alıştırma) listeler.

İçerik dosyasının bölümleri:

| Alan | Açıklama |
|---|---|
| `speaker` | Görevi anlatan karakter (ad, görev) |
| `briefing` | Brifing mesajı (paragraflar) ve görev hedefleri |
| `stages.design` / `simulation` / `diagnostics` / `optimization` | Her aşamanın giriş metni (`intro`) ve alıştırmaları (`tasks`). Olmayan aşama atlanır. |
| `scoring.weights` | Kriter ağırlıkları (teknik, enerji, maliyet, tasarım, gereksinimler); toplamları 1 olmalı. 0 olan kriter bu görevde değerlendirilmez. |
| `scoring.sources` | Her kriterin puanını hangi alıştırmaların belirlediği |
| `debrief` | Görev sonunda direktörün değerlendirmesi |

Alıştırma türleri:

| Tür | Gerekli alanlar | Puanlama |
|---|---|---|
| `order` | `items` (doğru sırada), `initialOrder` (karışık başlangıç) | Her yanlış kontrol −20 |
| `numeric` | `questions[]`: `prompt`, `answer`, `unit`, `tolerance` | İlk denemede tam, ikinci denemede yarım puan |
| `select-row` | `columns`, `rows`, `faultyIndex` | Her yanlış seçim −35 |
| `choice` | `options`, `correctIndex` (veya `"graded": false`) | İlk deneme 100, ikinci 50 |
| `circuit` | `voltage`, `elements` (`locked`: kaldırılamaz), `resistorOptions`, `goal` (mA aralıkları) | İdeal aralık 100, kabul aralığı 85; her başarısız test −20 |
| `design` | `bodyId`, `allowedParts`, `constraints` (kütle, kütle merkezi, bütçe, gerekli kategoriler), `initialStack` | Birden çok kritere puan verir; kaynaklarda `"görev-id.kriter"` yazılır |

Her alıştırmaya isteğe bağlı olarak `hint` (ipucu, −15 puan) ve `explanation` (çözüldükten sonra gösterilen açıklama) eklenebilir.

## Eğitim modelleri (sadeleştirmeler)

| Konu | Oyundaki model | Gerçekte |
|---|---|---|
| LED | Sabit ileri gerilim düşümü (kırmızı 2,0 V, yeşil 2,2 V, mavi 3,0 V), en fazla 20 mA | Gerilim akıma göre biraz değişir |
| Pil | İç direnç yok; kısa devrede 0,1 Ω kablo direnci varsayılır | Pilin iç direnci akımı sınırlar ve gerilimi düşürür |
| CubeSat yerleşimi | İç parçalar alttan üste dizilir; kütle merkezi yalnızca dikey eksende hesaplanır | Üç eksende hesaplanır, parçalar farklı konumlara bağlanabilir |
| Kütle sınırı | Görev kuralı: 1U başına 1,33 kg | Standartlar sürüme göre farklı sınırlar verir |
| Enerji | Güneşte anlık üretim / tüketim karşılaştırması | Yörünge boyunca güneş ve gölge süreleri hesaba katılır (Aşama 8) |
