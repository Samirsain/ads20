# Website Ads (a2p.js) guide

## Smart ads: rotation, ad units, reports

- **Rotation:** ek page view pe har slot ko alag ad milta hai, chahe same code 5 baar laga ho. Jab fit hone wale saare ads page pe aa chuke hon, tab Admin > Website Ads > "When a page has more slots than ads" decide karta hai: sabse kam dikhaya gaya ad repeat ho, ya slot khaali rahe. Purane codes bina badle chalte hain.
- **Order:** priority, phir page pe naya advertiser, phir weight. Country, device, OS, browser, schedule, campaign budget aur daily cap pehle check hote hain.
- **Admin ad units (Admin > Ad Units):** "Create new ad unit" se naam, type, size, images (ek baar mein 50 tak) ya video, title, description, destination URL, priority, countries, device aur dates do. Unit apne aap publishers ke Website Ads page pe aa jaata hai aur badlaav lagbhag ek minute mein live hota hai. Types: banner (har size), responsive, sticky, native, interstitial, in-page push, video, rewarded, popunder, direct link. Ek unit mein ads aane ke baad uska format nahi badalta.
- **Destination URL:** `https://` link. `{click_id}` aur `{ref}` apne aap bhar jaate hain. Khaali ho to click publisher ke tracking link se purane tareeke se jaata hai.
- **Backup ads:** jis format ka apna ad nahi hai wahan fit hone wala banner dikhta hai. Rewarded mein kabhi nahi: use video chahiye. Kuch bhi fit na ho to slot band ho jaata hai, khaali dabba nahi dikhta.
- **Uploads:** `/var/www/ads2pub/shared/uploads` mein rehte hain (image 8 MB, video 50 MB tak). Images WebP mein chhoti ho jaati hain aur CDN pe cache hoti hain. Ye folder database backup mein **nahi** aata.
- **Publisher ad units:** Publisher > Website Ads > "Ad units". Code: `<ins class="a2p-ad" data-unit="ID"></ins>` (head code bhi chahiye). Format badalna ya pause karna panel se hota hai, website chhune ki zaroorat nahi.
- **Video:** Admin > Ad Units mein video upload karo, ya Admin > Website Ads mein kind "Video" aur https MP4 link do. Poster optional hai. In-page (`data-format="video"`) aur rewarded dono isi se chalte hain.
- **Rewarded:** publisher button se `a2p.reward(function (r) { if (r.ok) ... })` bulata hai. Reward ki asli keemat ho to publisher ka server `GET /api/ads/reward?id=REWARD_ID&c=LINKCODE` se check kare aur har id ek hi baar maane.
- **Admin > Ad Monitor:** har request ka log (page view, request id, result, wajah, events), duplicate check, publisher numbers, response time, tracking errors. Raw log 1 din rehta hai, daily totals hamesha.
- **Ek hi process:** page view ki memory app process mein hai. App ko ek se zyada process ya server pe chalana ho to pehle ise Redis jaisi shared jagah pe le jaana hoga (`pageFor` in `src/lib/adServe.ts`).

### Deploy ka order

1. Backup: server pe `ads2pub backup`. Pehli baar chalane pe roz raat 03:00 IST ka backup bhi set ho jaata hai. Files `/var/www/ads2pub/shared/backups` mein, aakhri 7. `pg_dump` database ke version (17) ya usse naya hona chahiye.
2. Migrations **deploy se pehle**, isi order mein: `npx prisma db execute --file prisma/sql/<file>` for `2026-12-24-smart-ads.up.sql`, `2026-12-24b-impression-adjustment.up.sql`, `2026-12-25-ad-network-units.up.sql`. Ye sirf naye tables aur columns jodta hai, isliye purana app iske saath chalta rehta hai.
3. `ads2pub deploy`, phir Admin > Ad Monitor dekho.
4. Wapas jaana ho: `ads2pub rollback`. Tables rehne do, purane app ko farak nahi padta. `...smart-ads.down.sql` naye tables aur unka data mita deta hai, isliye sirf tab chalao jab wo data sach mein nahi chahiye.

### Backup se data wapas laana

Live database pe seedha restore mat karo. Pehle naye khaali database mein laao, check karo, phir decide karo:

```bash
pg_restore -l FILE.dump                                         # andar kya hai
pg_restore --clean --if-exists --no-owner -d "$NAYA_DB_URL" FILE.dump
```

Sahi lage to app ke env mein `DATABASE_URL` aur `DIRECT_URL` naye database pe karo aur app restart karo. Sirf kuch rows chahiye to unhe naye database se copy karo.

Kisi agent ko banners lagane ka kaam dena hai? Zip ke saath `BANNER-AGENT-TASK.md` do aur bolo: "Read BANNER-AGENT-TASK.md in the ads20 repo and complete it with this zip".

Publishers apni website ke `<head>` mein ek line lagate hain aur Ads2Pub ke banners unke visitors ko dikhte hain. Banner pe click publisher ke tracking link (`/t/<code>`) se jaata hai. Isliye clicks, conversions, settlement aur payout wahi purane system se chalte hain. Views (impressions) sirf gine jaate hain, unpe paisa nahi milta.

## Banners kaise add karein

Ye hi ek kaam baar-baar karna hai.

1. Banners ek zip mein rakho. GIF, PNG, JPG ya WebP chalega. Folder structure aur file ke naam kuch bhi ho sakte hain, kyunki script har image ka asli pixel size padh ke use sahi jagah rakh deti hai.
2. Import chalao:
   ```bash
   npm run banners -- path/to/banners.zip
   ```
   Zip ki jagah folder ka path bhi de sakte ho.
3. Output padho:
   - `ADDED 300x250/abc.gif`: banner jud gaya.
   - `SKIPPED abc.gif: 400x300 is not a supported banner size`: ye size support nahi hota. Designer se sahi size mangwao.
   - `warning: 200 KB, limit is 150 KB`: banner judta hai, par publisher ki site slow hogi. Chhota karwao.
   - Aakhri line batati hai ki har size ke kitne banners live honge.
4. Deploy karo:
   ```bash
   git add public/creatives src/lib/bannerCreatives.json
   git commit -m "feat(ads): add banner creatives"
   git push origin main
   ```
   Phir server pe `ads2pub deploy`.
5. Check karo: `https://www.ads2pub.com/a2p.js` kholo, upar `var C = {...}` mein nayi files dikhni chahiye. Publisher panel ke **Website Ads** page pe har size ka preview bhi dikhega.

Shortcut: files seedhe `public/creatives/<size>/` mein bhi daal sakte ho. `npm run build` se pehle list (`src/lib/bannerCreatives.json`) apne aap ban jaati hai. Galat size wali file `IGNORED` warning ke saath chhod di jaati hai.

**Banner hatana:** file ko `public/creatives/<size>/` se delete karo, `npm run banners` chalao, phir commit aur push karo.

## Supported sizes

| Size | Naam | Kahan dikhta hai |
|---|---|---|
| 300×250 | Medium Rectangle | Content ke beech ya sidebar, mobile aur desktop |
| 728×90 | Leaderboard | Desktop pe page ke upar, aur desktop ka sticky footer |
| 320×50 | Mobile Banner | Mobile ka sticky footer (sirf head code se) |
| 300×600 | Half Page | Desktop sidebar |
| 336×280 | Large Rectangle | Article ke andar ya end mein |
| 160×600 | Skyscraper | Patla desktop sidebar |
| 970×250 | Billboard | Bade desktop screen pe page ke upar |
| 320×100 | Large Mobile Banner | Mobile pe content ke beech |

Jis size ke banners nahi hain, wo size na serve hota hai na publisher ko offer hota hai. Sticky footer ke liye **320×50** (mobile) aur **728×90** (desktop) zaroori hain.

Designer ke liye layout aur file rules ki guide: https://claude.ai/artifact/MMCV52X4NyEeGdcBxWiTLg

## Ek baar ka setup: views ki database table

Views (impressions) gin-ne ke liye live database mein `BannerDailyStat` table chahiye. Iske bina banners aur clicks chalte rahenge, bas Website Ads page pe views "—" dikhenge.

```bash
# 1. Live DB aur schema ka fark SQL mein nikalo, aur padh lo (sirf BannerDailyStat ka CREATE hona chahiye)
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script > banner-table.sql

# 2. Wahi SQL live DB pe chalao
npx prisma db execute --file banner-table.sql

# 3. Dobara check karo: ab koi CREATE/ALTER nahi aana chahiye
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
```

## Publisher kya karta hai

1. Publisher panel, phir **Website Ads**.
2. Link chunta hai. Sirf default offer wale active links dikhte hain, campaign links nahi. Har website ke liye alag link banana behtar hai, taaki uske clicks alag dikhein.
3. Head code copy karke apni site ke har page ke `<head>` mein lagata hai:
   ```html
   <script async src="https://www.ads2pub.com/a2p.js" data-code="LINKCODE"></script>
   ```
   Isse sticky banner neeche aata hai, close button ke saath. Sticky nahi chahiye to checkbox hata do, code mein `data-sticky="off"` jud jaata hai.
4. Optional: page ke andar banner ke liye `<ins class="a2p-ad"></ins>` lagao. `data-size` na do to jagah ke hisaab se sabse bada fit hone wala size khud chunta hai. Ya fixed size do: `<ins class="a2p-ad" data-size="300x250"></ins>`.

## Kya kaise gina jaata hai

- **View:** banner ka kam se kam aadha hissa 1 second tak screen pe rahe, tab ek view gina jaata hai. `/api/ads/imp` pe ek pixel jaata hai, aur har link ki har IST date ki ek row (`BannerDailyStat`) mein count badhta hai.
- **Unique visitor:** ek browser, ek link, ek IST din: pehla view hi unique gina jaata hai. Ye visitor ke browser storage se pata chalta hai.
- **Kachra filter:** bot user-agents nahi gine jaate, aur ek IP se ek ghante mein 600 se zyada views nahi gine jaate. Mobile networks pe bahut log ek hi IP share karte hain, isliye limit dheeli rakhi hai.
- **Click aur conversion:** ye normal tracking link wale raaste se hi count hote hain. Conversion Admin, phir Conversions mein dikhte hain. Publisher ko sirf earnings dikhti hai.
- **Views pe paisa nahi.** Agar kabhi views pe payment (CPM) dena ho, to pehle fraud checks mazboot karne honge: server-side bot detection, shared rate limit, aur publisher-wise anomaly check.

## Kanooni zaroori baat

Online Gaming Act 2025, 1 May 2026 se lagu hai. Iske tahat India mein paise wale online games (jaise Aviator, Color Prediction, Mines, Plinko) aur unke ads dono band hain. Section 6 ke hisaab se aise ad mein shaamil hone pe 2 saal tak jail aur/ya ₹50 lakh tak fine ho sakta hai. Ye risk banner banane wale aur use dikhane wale har publisher, dono pe hai. Banners mein aisa kuch na ho jo paise wale games khelne ke liye uksaaye, aur default offer (landing page) ke baare mein lawyer se salah lo.

## Testing

```bash
npm run test:ads       # rotation + poora ad flow (sirf local server aur local database pe chalta hai)
npx tsx scripts/load-ads.ts LINKCODE 5000 15   # load test, sirf local server
npm run test:banners   # image size padhne wala code (GIF/PNG/JPG/WebP)
npm run build          # pehle banner list banata hai, phir build karta hai
```

Browser test: ek alag HTML page banao jisme head code ho, aur `data-code` mein koi nakli code daalo (jaise `TESTCODE`). Nakli code se database mein kuch nahi likha jaata.

## Kaunsi file kya karti hai

| File | Kaam |
|---|---|
| `scripts/banners.mjs` | Zip ya folder import, size check, `bannerCreatives.json` banana |
| `src/lib/bannerCreatives.json` | Live banners ki list (script banati hai, haath se mat badlo) |
| `src/lib/bannerAds.ts` | Sizes ke naam aur jagah, aur unke banners |
| `src/app/a2p.js/route.ts` | Publisher ki site pe chalne wala loader. Build ke time static file banta hai |
| `src/app/api/ads/imp/route.ts` | View count karne wala pixel |
| `src/app/api/publisher/banner-stats/route.ts` | Publisher ke pichle 7 din ke views |
| `src/app/(publisher)/publisher/website-ads/page.tsx` | Publisher ka Website Ads page |
| `prisma/schema.prisma` (`BannerDailyStat`) | Har link ki har din ki views table |

## Aage ke kaam (jab zaroorat ho)

- **Single-page-app websites:** page load ke baad bane slots tab bharte hain jab site `window.a2p.fill()` bulaye.
- **Admin ke liye views:** abhi views sirf publisher page pe dikhte hain. Admin report mein jodne ke liye `BannerDailyStat` se query karni hogi.
- **Campaign wale banners:** abhi har banner default offer pe jaata hai. Advertiser campaign ke apne banners ke liye banner ko campaign se jodna hoga.

## Impression adjustment (/admin/impressions)

Lists every publisher's website ad impressions, original and adjusted, and sets a percentage that is not
counted, for one publisher or for all. A publisher's own setting beats the global one, even switched off.
It applies to new impressions only; the original count is always kept, and every change is in `AdminAuditLog`.
A reason is required, and the publisher sees the percentage and reason on Website Ads. No money moves on it:
advertisers pay and publishers earn per valid visit. Check: `npm run test:impressions` (local server and database).
