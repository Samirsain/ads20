import creatives from './bannerCreatives.json'

// Website banner sizes (IAB standard). Files live in public/creatives/<size>/; bannerCreatives.json
// is generated from them by `npm run banners` (also before every build), so never edit it by hand.
// These static files are the fallback: a2p.js shows them when no admin creative (AdCreative) fits.
const files: Record<string, string[]> = creatives

export const BANNER_SIZES: { size: string; name: string; where: string; files: string[] }[] = [
  { size: '300x250', name: 'Medium Rectangle', where: 'Inside content or sidebar, mobile and desktop' },
  { size: '728x90', name: 'Leaderboard', where: 'Top of the page on desktop' },
  { size: '320x50', name: 'Mobile Banner', where: 'Sticky footer on mobile (automatic with the head code)' },
  { size: '300x600', name: 'Half Page', where: 'Desktop sidebar' },
  { size: '336x280', name: 'Large Rectangle', where: 'Inside or at the end of an article' },
  { size: '160x600', name: 'Wide Skyscraper', where: 'Narrow desktop sidebar' },
  { size: '970x250', name: 'Billboard (tall)', where: 'Top of the page on wide desktop screens' },
  { size: '970x90', name: 'Billboard', where: 'Top of the page on wide desktop screens' },
  { size: '468x60', name: 'Standard Banner', where: 'Between paragraphs on desktop' },
  { size: '320x100', name: 'Large Mobile Banner', where: 'Inside content on mobile' },
].map((s) => ({ ...s, files: files[s.size] ?? [] }))

export type AdKind = 'BANNER' | 'NATIVE' | 'INTERSTITIAL'
export const AD_KINDS: AdKind[] = ['BANNER', 'NATIVE', 'INTERSTITIAL']

// Every placement a2p.js can fill. Each has its own on/off switch (GlobalConfig ad_formats_off)
// and its own stats row. Video formats are deliberately absent.
export const AD_FORMATS: { key: string; kind: AdKind; name: string; size?: string; how: string }[] = [
  ...BANNER_SIZES.map((s) => ({
    key: `banner-${s.size}`,
    kind: 'BANNER' as const,
    name: `${s.size} ${s.name}`,
    size: s.size,
    how: `<ins class="a2p-ad" data-size="${s.size}"></ins>`,
  })),
  { key: 'sticky', kind: 'BANNER', name: 'Sticky Bottom Banner', how: 'Automatic with the head code (320x50 on phones, 728x90 on desktop)' },
  { key: 'native-feed', kind: 'NATIVE', name: 'Native In-Feed', how: '<ins class="a2p-ad" data-format="native-feed"></ins>' },
  { key: 'native-reco', kind: 'NATIVE', name: 'Native Content Recommendation', how: '<ins class="a2p-ad" data-format="native-reco" data-count="4"></ins>' },
  { key: 'native-image', kind: 'NATIVE', name: 'Native Image', how: '<ins class="a2p-ad" data-format="native-image"></ins>' },
  { key: 'native-article', kind: 'NATIVE', name: 'Native Article', how: '<ins class="a2p-ad" data-format="native-article"></ins>' },
  { key: 'inter-full', kind: 'INTERSTITIAL', name: 'Full-Screen Interstitial', how: 'data-interstitial="full" on the head code: once per visit, on page load' },
  { key: 'inter-image', kind: 'INTERSTITIAL', name: 'Image Interstitial', how: 'data-interstitial="image" on the head code: image only, once per visit' },
  { key: 'inter-mobile', kind: 'INTERSTITIAL', name: 'Mobile Interstitial', how: 'data-interstitial="mobile" on the head code: phones only, once per visit' },
  { key: 'inter-transition', kind: 'INTERSTITIAL', name: 'Page Transition Interstitial', how: 'data-interstitial="transition" on the head code: on every 3rd internal link click' },
]

export const AD_FORMAT_KEYS = new Set(AD_FORMATS.map((f) => f.key))
export const FORMATS_OFF_KEY = 'ad_formats_off'
