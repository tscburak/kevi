# Kevi arayüzü

Kevi, Beads işlerini planlamak için yerel çalışan ayrı bir arayüzdür. Beads CLI'ını, veri şemasını veya veritabanını değiştirmez. Issue ve bağımlılıkları mevcut `bd serve` HTTP API'sinden okur. Yol haritası penceresi ve planlanan tarihler gibi ek planlama verileri issue içindeki `metadata.kevi` nesnesinde tutulur.

Arayüz Kanban Board ve liste görünümü sunar. Kartları açık, sürüyor ve tamamlandı sütunları arasında sürükleyebilirsin; bloke işler bağımlılıkları çözülene kadar taşınamaz. Issue başlığı, açıklaması, tasarım notları, kabul kriterleri, notlar, atama, durum, etiketler, son tarih, tahmin ve P0 ile P4 arasındaki öncelik düzenlenebilir. Bağımlılık ekleme/kaldırma ile issue kapatma/yeniden açma da desteklenir. Değişiklikler Beads API'sine sürüm kontrolüyle gönderilir.

## Gereksinimler

- Node.js 20 veya daha yeni.
- Beads CLI: `npm install -g @beads/bd`.
- Dolt: `winget install DoltHub.Dolt` (veya Dolt'u PATH'e ekle).
- Server-mode bir Beads çalışma alanı. `bd serve` varsayılan embedded Dolt ile çalışmaz; yeni bir klasörde `bd init --shared-server` veya `bd init --server` kullan.

## Tek komutla çalıştır

Kevi'yi npm'den global kur:

```powershell
npm install -g @tscburak/kevi
```

Depodan yerel kurulum için:

```powershell
npm install -g .\kevi-ui
```

Ardından server-mode Beads çalışma alanında tek komut yeterli:

```powershell
kevi
```

Depoyu global kurulum yapmadan denemek için kök klasörden `.\kevi` komutunu kullanabilirsin.

`kevi` proje klasöründe `bd serve` başlatır, Kevi UI'ı açar ve Ctrl+C ile ikisini de kapatır. UI varsayılandır; `kevi --ui` aynı şeyi açıkça seçer. API sunucusu başladıktan sonra Kevi `http://127.0.0.1:4173` adresinde çalışır.

UI olmadan Beads CLI kullan:

```powershell
kevi --no-ui ready
kevi --no-ui create "Bir iş"
```

Kevi varsayılan API'yi kendisi başlatır. Zaten çalışan veya uzaktaki bir `bd serve` kullanmak için `KEVI_BEADS_URL` tanımlayıp `kevi --ui` çalıştır. Uzak API HTTPS kullanmalı.

Arayüzü yerel Beads bağlantısı olmadan denemek için:

```powershell
cd kevi-ui
npm run start:server
```

Ardından `http://127.0.0.1:4173/?sample=1` adresini aç. Örnek verideki Board sürükleme denemeleri yalnızca tarayıcı oturumunda kalır; sunucuya yazılmaz. Port doluysa `$env:KEVI_PORT = "4174"` ile değiştir.

Bearer token gerekiyorsa `KEVI_BEADS_TOKEN_FILE` ile token dosyasını belirt; ilk token Kevi'ye aktarılır. `KEVI_BD_BIN` ile Beads CLI yolunu, `KEVI_PORT` ile Kevi portunu değiştirebilirsin. `kevi --ui --no-browser` tarayıcı açmadan başlatır. Token sunucu tarafında kalır ve tarayıcıya gönderilmez.

Kevi'yi geliştirme modunda doğrudan çalıştırmak için `cd kevi-ui` ardından `npm start` kullan.

## npm paketi

Paket adı `@tscburak/kevi`, komut adı `kevi`. Yayınlamadan önce paket içeriğini denetle:

```powershell
cd kevi-ui
npm test
npm pack --dry-run
```

Yayınlamak için npm hesabına giriş yapıp paketi gönder:

```powershell
npm login
npm publish --access=public
```

`prepublishOnly` testleri çalıştırır. Paket yayınlandıktan sonra `npm install -g @tscburak/kevi` yeterli olur ve `kevi` komutu PATH'e gelir.

## Mevcut sınırlar

- Gantt görünümü `metadata.kevi.plan.start` ve `metadata.kevi.plan.end` alanlarını kullanır; bunlar Beads `due_at` tarihinden ayrıdır.
- RICE değerleri ve yol haritası pencereleri tavsiye niteliğinde metadata'dır. Beads önceliği P0 ile P4 aralığında kalır.
- `bd serve` üzerinden yapılan yazmalar CLI hook'larını çalıştırmaz. Çalışma alanı hook'lara bağlıysa Kevi'den issue düzenlemeden önce bunu dikkate al.
- Bu erken sürüm ayrı bir uygulamadır. `bd` komutu eklemez ve Beads ikilisine asset gömmez.
