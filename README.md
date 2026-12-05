# LivePage Audit

[Türkçe](#türkçe) · [English](#english)

![LivePage Audit dashboard / LivePage Audit paneli](./public/screenshot.png)

## Türkçe

LivePage Audit, web sayfalarını mobil ve masaüstünde performans, erişilebilirlik, temel SEO, görsel taşma ve kırık iç bağlantılar açısından denetler. Yerel CLI, ekran görüntüleriyle birlikte bir JSON raporu üretir. Statik panelde bulguları filtreleyebilir, görsel taşmaları ekran görüntüsü üzerinde inceleyebilir ve iki raporu karşılaştırarak yeni, giderilen ve devam eden sorunları görebilirsiniz.

- **Denetim** — Chromium ve Playwright ile mobil (390×844) ve masaüstü (1280×800) tarama, Lighthouse ile laboratuvar puanları ve axe-core ile otomatik erişilebilirlik kontrolleri. İç bağlantı kontrolü aynı kaynaktaki en fazla 15 bağlantıyı kapsar.
- **Demo** — Panelde KKTC’deki kurgusal Mesa Mare restoranının [önce](./public/samples/report-v1.json) ve [sonra](./public/samples/report-v2.json) raporlarını açın. Örnekler, mobilde taşan rezervasyon düğmesi ve etiketsiz form alanı gibi sorunların giderilmesini gösterir.
- **Raporlar** — JSON dosyaları tarayıcıda yerel olarak açılır. Panel için hesap, veritabanı veya sunucu tarafında tarama hizmeti gerekmez.

Lighthouse puanları simülasyon altında ölçülür. Gerçek kullanıcı performansını değerlendirmek için saha verilerini kullanın.

## English

LivePage Audit checks web pages on mobile and desktop for performance, accessibility, basic SEO, visual overflow, and broken internal links. The local CLI generates a JSON report with screenshots. In the static dashboard, you can filter findings, inspect visual overflow on screenshots, and compare two reports to see new, fixed, and ongoing issues.

- **Audit** — Chromium and Playwright scan mobile (390×844) and desktop (1280×800) viewports. Lighthouse provides lab scores and axe-core runs automated accessibility checks. The link checker covers up to 15 same-origin links.
- **Demo** — Open the [before](./public/samples/report-v1.json) and [after](./public/samples/report-v2.json) reports for Mesa Mare, a fictional restaurant in Northern Cyprus. The samples show fixes for issues such as an overflowing mobile reservation button and an unlabeled form field.
- **Reports** — JSON files open locally in the browser. The dashboard requires no account, database, or hosted scanner.

Lighthouse scores are measured under simulated conditions. Use field data to evaluate real-user performance.

## Hızlı başlangıç / Quick start

Node.js 20+ gerekir. Tarama için Chromium kullanılır. / Requires Node.js 20+. Scanning uses Chromium.

```bash
git clone https://github.com/DevLiveNC/livePageAudit.git
cd livePageAudit
npm ci
npm run dev
```

Paneli açın / Open the dashboard at <http://localhost:5173>.

```bash
npm run scan -- https://example.com ./reports/example.json
```

JSON raporunu panele aktarın. / Import the JSON report into the dashboard.

| Komut / Command | Türkçe | English |
| --- | --- | --- |
| `npm run demo` | Demo sayfalarını tarar ve örnek raporları yeniden üretir. | Scans the demo pages and regenerates the sample reports. |
| `npm run build` | Statik paneli `dist/` dizinine derler. | Builds the static dashboard into `dist/`. |
| `npm run preview` | Derlenen paneli yerelde açar. | Serves the production build locally. |
| `npm run lint`, `npm run typecheck`, `npm test` | Kod, tür ve test kontrollerini çalıştırır. | Runs linting, type checks, and tests. |

## Proje yapısı / Project layout

| Dizin / Directory | Türkçe | English |
| --- | --- | --- |
| [`engine/`](./engine/) | CLI, denetim kuralları ve rapor şeması. | CLI, audit rules, and report schema. |
| [`src/`](./src/) | React, Vite ve Tailwind ile hazırlanan panel. | Dashboard built with React, Vite, and Tailwind. |
| [`demo/`](./demo/) | Önce ve sonra demo sayfaları. | Before and after demo pages. |

## Lisans / License

[MIT](./LICENSE)
