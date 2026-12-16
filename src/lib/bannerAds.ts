import creatives from './bannerCreatives.json'

// Website banner sizes (IAB standard). Files live in public/creatives/<size>/; bannerCreatives.json
// is generated from them by `npm run banners` (also before every build), so never edit it by hand.
// a2p.js and the publisher Website Ads page both read this, so a size without files is never served.
const files: Record<string, string[]> = creatives

export const BANNER_SIZES: { size: string; name: string; where: string; files: string[] }[] = [
  { size: '300x250', name: 'Medium Rectangle', where: 'Inside content or sidebar, mobile and desktop' },
  { size: '728x90', name: 'Leaderboard', where: 'Top of the page on desktop' },
  { size: '320x50', name: 'Mobile Banner', where: 'Sticky footer on mobile (automatic with the head code)' },
  { size: '300x600', name: 'Half Page', where: 'Desktop sidebar' },
  { size: '336x280', name: 'Large Rectangle', where: 'Inside or at the end of an article' },
  { size: '160x600', name: 'Skyscraper', where: 'Narrow desktop sidebar' },
  { size: '970x250', name: 'Billboard', where: 'Top of the page on wide desktop screens' },
  { size: '320x100', name: 'Large Mobile Banner', where: 'Inside content on mobile' },
].map((s) => ({ ...s, files: files[s.size] ?? [] }))
