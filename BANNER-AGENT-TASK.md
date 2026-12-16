# Task: put a zip of banner creatives live on Ads2Pub

You are given this document and a zip of banner images. Your job is to make the banners in the zip live in Ads2Pub's website banner system (`a2p.js`) on www.ads2pub.com, then report back to the owner. How the system works is in `WEBSITE-ADS.md`; you only need this file to do the task.

- Repo: `Samirsain/ads20` (Next.js 16). Vercel deploys every push to `main`.
- The task adds image files and a generated list. It changes no code.

## Rules

1. **Look at every image before you import it.** Do not import, and do report to the owner, any creative that:
   - promotes real-money online games or betting (Aviator, Color Prediction, Mines, Plinko, "deposit karo aur jeeto", wagering bonuses). Since 1 May 2026, India's Online Gaming Act 2025 bans these games and, in Section 6, any advertisement for them (up to 2 years in prison and/or a ₹50 lakh fine);
   - makes claims that may not be true: fixed or guaranteed earnings, "get rich", invented numbers;
   - has fake buttons (close ×, play, download, OK) or looks like a phone alert, virus warning or chat message;
   - flashes more than 3 times a second.
2. Never hand-edit `src/lib/bannerCreatives.json`. `npm run banners` writes it.
3. Do not change code, the Prisma schema, environment variables or settings.
4. Do not run database commands that change anything without the owner's approval. The local `.env` points at the **live** database.
5. Do not click banner links during testing: they go through real tracking links. Use the fake code `TESTCODE`, which writes nothing.
6. Do not push if the build fails.

## Steps

1. **Prepare.** Node 20 or newer. In the repo: `git checkout main`, `git pull`, `npm install`. `git status` must be clean.
2. **Inspect the zip.** Extract it to a temporary folder outside the repo. Open every image and list its name, pixel size and file size in KB. Apply Rule 1, and move any rejected file out of the folder you will import.
3. **Import.**
   ```bash
   npm run banners -- path/to/banners.zip     # or the cleaned folder from step 2
   ```
   Windows uses its built-in `tar.exe` to open zips; Linux and macOS need `unzip`. The script sorts every image by its real pixel size into `public/creatives/<width>x<height>/`. In its output:
   - `ADDED`: imported.
   - `SKIPPED ... is not a supported banner size`: wrong dimensions. Report it; do not resize it yourself.
   - `warning: N KB, limit is 150 KB`: imported but heavy. Report it.
   - The last line, `Banners live per size: ...`, gives the count per size.

   Supported sizes are 300x250, 728x90, 320x50, 300x600, 336x280, 160x600, 970x250 and 320x100. The sticky footer needs **320x50** (mobile) and **728x90** (desktop); 300x250 matters most inside pages. Report any of these three that has 0.
4. **Check.**
   ```bash
   npm run test:banners
   npm run build        # must succeed; it prints the same per-size counts first
   ```
5. **Look at them in a browser.** Run `npm run dev`, then open this HTML file in a browser (save it anywhere outside the repo):
   ```html
   <!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
   <script async src="http://localhost:3000/a2p.js" data-code="TESTCODE"></script></head>
   <body style="font-family:sans-serif;max-width:1000px;margin:auto">
   <h1>Banner test</h1><ins class="a2p-ad"></ins>
   <p>Text.</p><ins class="a2p-ad" data-size="300x250"></ins>
   <p style="height:1200px">Long text.</p><ins class="a2p-ad" data-size="300x600"></ins>
   </body></html>
   ```
   Check at about 1280px and 390px wide: banners show at their real size and are not stretched or cut, the sticky footer appears with its close tab, and animations play. Stop the dev server when done.
6. **Commit and deploy.**
   ```bash
   git add public/creatives src/lib/bannerCreatives.json
   git commit -m "feat(ads): add banner creatives"
   git push origin main
   ```
7. **Verify the deploy.** After 2–3 minutes:
   ```bash
   gh api repos/Samirsain/ads20/commits/<sha>/statuses --jq '.[] | "\(.state) \(.context) \(.description)"'
   ```
   Look for `success Vercel – ads20 Deployment has completed`. Each push also gets one "Account is blocked" failure from a second Vercel connection. That one is expected and is not your deploy. Then:
   ```bash
   curl -s https://www.ads2pub.com/a2p.js | head -4      # var C = {...} lists the new files
   curl -s -o /dev/null -w "%{http_code}\n" https://www.ads2pub.com/creatives/<size>/<file>   # 200
   ```
8. **Report to the owner:** a table of files with status (added, skipped, rejected or warning) and the reason, the count of banners live per size, the commit sha, and the result of step 7.

## One-time check: the views table

```bash
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
```

If this prints `CREATE TABLE "BannerDailyStat"`, banner views are not being counted yet. Banners and clicks still work. Tell the owner, and only with their approval, save that output to a file and run `npx prisma db execute --file <that file>`. Then run the diff again; it must print no CREATE or ALTER. If it prints anything other than the `BannerDailyStat` statements, stop and ask.

## Undo

- Remove the whole batch: `git revert <sha>` and `git push origin main`.
- Remove one banner: delete it from `public/creatives/<size>/`, run `npm run banners`, then commit and push.

## Done when

- [ ] Every image was looked at; each rejected one is reported with its reason.
- [ ] `npm run build` passed.
- [ ] Live `a2p.js` lists the new files and one creative URL returns 200.
- [ ] The report from step 8 was sent to the owner.
