# PROJECT ORBIT

**Uzay Mühendisliği ve Keşif Simülatörü** · *Tasarla. Mühendislik yap. Keşfet.*

Lise öğrencileri (9–12. sınıflar) için tarayıcıda çalışan bir uzay mühendisliği simülasyon oyunu. Oyuncu, 2042 yılında uluslararası bir uzay araştırma merkezine kabul edilen genç bir araştırmacıdır. Devre kurar, uzay aracı tasarlar, simülasyon çalıştırır ve görevleri tamamlar.

> Oyundaki fizik ve mühendislik değerleri lise seviyesinde sadeleştirilmiş **eğitim modelleridir**; gerçek mühendislik hesaplarının yerine geçmez.

## Oyna

**https://nfilizak.github.io/project-orbit/**

## Durum

| Aşama | Konu | Durum |
|---|---|---|
| 1 | Mimari ve proje klasörleri | Tamamlandı |
| 2 | Ana menü ve kontrol paneli | Tamamlandı |
| 3 | Araştırma merkezi navigasyonu | Tamamlandı |
| 4 | Oyuncu profili ve ilerleme | Tamamlandı |
| 5 | Görev sistemi (ilk görev oynanabilir) | Tamamlandı |
| 6 | Elektronik laboratuvarı (+ görev 2) | Tamamlandı |
| 7 | Uzay aracı tasarım ekranı (+ görev 3) | Tamamlandı |
| 8 | Fizik ve mühendislik simülasyonları | Sırada |
| 9 | Hangar ve serbest mod (Sandbox) | — |
| 10 | Uzay görevleri ve keşif | — |
| 11 | Ses, animasyon, görsel iyileştirme | — |
| 12 | Test ve optimizasyon | — |

İlk sürüm (MVP) hedefi: Aşama 1–7 ve görev 1–5'in oynanabilir olması.

## Geliştirirken bilgisayarda çalıştırma

Tarayıcılar, `index.html` çift tıklanarak açıldığında JSON dosyalarını okumaz. GitHub Pages'te bu sorun yoktur. Bilgisayarda denemek için klasörde basit bir sunucu başlatın:

```bash
cd project-orbit
python3 -m http.server 8000
```

Ardından tarayıcıda `http://localhost:8000` adresini açın. (Durdurmak için terminalde `Ctrl+C`.)

## GitHub Pages'te yayınlama

1. GitHub'da `project-orbit` adlı bir depo oluşturun ve bu klasörü yükleyin.
2. Depoda **Settings → Pages** bölümüne gidin.
3. **Source:** `Deploy from a branch`, **Branch:** `main`, klasör: `/ (root)` seçip kaydedin.
4. Birkaç dakika içinde oyun `https://nfilizak.github.io/project-orbit/` adresinde yayında olur.

Her `main` dalına gönderimde (push) site kendiliğinden güncellenir.

## Klasör yapısı

```
project-orbit/
├── index.html            Tek HTML sayfası (giriş)
├── css/                  Stil dosyaları (tema main.css içinde)
├── js/
│   ├── app.js            Başlatıcı
│   ├── navigation.js     Ekranlar arası geçiş (#/adres)
│   ├── core/             Durum, kayıt, olay yolu, ilerleme, veri yükleme
│   ├── systems/          Fizik, mühendislik, simülasyon, görev mantığı
│   ├── core/actions.js   Oyun eylemleri (yeni kariyer, görev tamamlama)
│   ├── ui/               Ekranlar (ana menü, kontrol paneli, bölümler)
│   └── render/           Çiziciler (2D şimdi, 3D ileride)
├── data/                 Görevler, parçalar, teknolojiler (JSON)
├── assets/               Görseller ve ikonlar
└── docs/                 Mimari belgeleri
```

Ayrıntılar: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Teknolojiler

HTML5, CSS3, JavaScript (ES modülleri), JSON. Harici kütüphane veya sunucu gerekmez. İlerleme tarayıcının yerel kaydında (localStorage) saklanır.
