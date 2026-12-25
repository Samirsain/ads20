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

// LINK = popunder and direct link: no picture needed, only a landing page.
export type AdKind = 'BANNER' | 'NATIVE' | 'INTERSTITIAL' | 'VIDEO' | 'LINK'
export const AD_KINDS: AdKind[] = ['BANNER', 'NATIVE', 'INTERSTITIAL', 'VIDEO', 'LINK']

// Every placement a2p.js can fill. Each has its own on/off switch (GlobalConfig ad_formats_off)
// and its own stats row. slot = shown where its <ins> stands; the others show over the page, and
// can be switched on by an <ins> anywhere on it or, where `how` says so, from the head code.
// BANNER formats without a size take the largest banner that fits.
export const AD_FORMATS: { key: string; kind: AdKind; name: string; size?: string; slot?: boolean; how: string }[] = [
  { key: 'auto', kind: 'BANNER', name: 'Responsive Banner', slot: true, how: '<ins class="a2p-ad"></ins>' },
  ...BANNER_SIZES.map((s) => ({
    key: `banner-${s.size}`,
    kind: 'BANNER' as const,
    name: `${s.size} ${s.name}`,
    size: s.size,
    slot: true,
    how: `<ins class="a2p-ad" data-size="${s.size}"></ins>`,
  })),
  { key: 'sticky', kind: 'BANNER', name: 'Sticky Bottom Banner', how: 'Automatic with the head code (320x50 on phones, 728x90 on desktop)' },
  { key: 'native-feed', kind: 'NATIVE', name: 'Native In-Feed', slot: true, how: '<ins class="a2p-ad" data-format="native-feed"></ins>' },
  { key: 'native-reco', kind: 'NATIVE', name: 'Native Content Recommendation', slot: true, how: '<ins class="a2p-ad" data-format="native-reco" data-count="4"></ins>' },
  { key: 'native-image', kind: 'NATIVE', name: 'Native Image', slot: true, how: '<ins class="a2p-ad" data-format="native-image"></ins>' },
  { key: 'native-article', kind: 'NATIVE', name: 'Native Article', slot: true, how: '<ins class="a2p-ad" data-format="native-article"></ins>' },
  { key: 'video', kind: 'VIDEO', name: 'In-Page Video', slot: true, how: '<ins class="a2p-ad" data-format="video"></ins>' },
  { key: 'rewarded', kind: 'VIDEO', name: 'Rewarded Video', how: 'a2p.reward(function (r) { if (r.ok) unlock(r.rewardId) })' },
  { key: 'in-page', kind: 'BANNER', name: 'Automatic In-Page', how: 'data-inpage="on" on the head code: up to 3 banners between paragraphs' },
  { key: 'inter-full', kind: 'INTERSTITIAL', name: 'Full-Screen Interstitial', how: 'data-interstitial="full" on the head code: once per visit, on page load' },
  { key: 'inter-image', kind: 'INTERSTITIAL', name: 'Image Interstitial', how: 'data-interstitial="image" on the head code: image only, once per visit' },
  { key: 'inter-mobile', kind: 'INTERSTITIAL', name: 'Mobile Interstitial', how: 'data-interstitial="mobile" on the head code: phones only, once per visit' },
  { key: 'inter-transition', kind: 'INTERSTITIAL', name: 'Page Transition Interstitial', how: 'data-interstitial="transition" on the head code: on every 3rd internal link click' },
  { key: 'push', kind: 'NATIVE', name: 'In-Page Push', how: '<ins class="a2p-ad" data-format="push"></ins> anywhere on the page: a small notification in the corner' },
  { key: 'popunder', kind: 'LINK', name: 'Popunder', how: '<ins class="a2p-ad" data-format="popunder"></ins>: opens the ad in a new tab on the first click, once per visit' },
  { key: 'direct', kind: 'LINK', name: 'Direct Link', how: 'A plain link (/d/<ad unit>) that opens a different ad each time' },
]

// The ad types an admin picks from when creating an ad unit, each with its templates or sizes.
const RECTANGLES = ['banner-300x250', 'banner-336x280']
export const AD_TYPES: { name: string; formats: string[]; art: string }[] = [
  { name: 'Standard Banner', formats: BANNER_SIZES.map((s) => `banner-${s.size}`).filter((k) => !RECTANGLES.includes(k)), art: 'Banner images in the chosen size (or 2x)' },
  { name: 'Rectangle', formats: RECTANGLES, art: 'Banner images in the chosen size (or 2x)' },
  { name: 'Responsive', formats: ['auto'], art: 'Banner images in any standard size; each page gets the largest that fits' },
  { name: 'Sticky Banner', formats: ['sticky'], art: '320x50 images for phones and 728x90 for desktop' },
  { name: 'Native', formats: ['native-feed', 'native-reco', 'native-image', 'native-article'], art: 'Landscape photos, 1200x628 works best' },
  { name: 'Interstitial', formats: ['inter-image', 'inter-mobile', 'inter-transition'], art: 'Square 1080x1080 or portrait 1080x1350' },
  { name: 'Full-Screen', formats: ['inter-full'], art: 'Square 1080x1080 or portrait 1080x1350' },
  { name: 'In-Page Push', formats: ['push'], art: 'Square icon or photo, at least 192x192' },
  { name: 'Video', formats: ['video'], art: 'MP4 (H.264) or WebM' },
  { name: 'Rewarded Video', formats: ['rewarded'], art: 'MP4 (H.264) or WebM, longer than the watch time' },
  { name: 'Popunder', formats: ['popunder'], art: 'No picture needed, only landing pages' },
  { name: 'Direct Link', formats: ['direct'], art: 'No picture needed, only landing pages' },
]
export const adFormat = (key: string) => AD_FORMATS.find((f) => f.key === key)
export const formatName = (key: string) => adFormat(key)?.name ?? key
/** Formats a publisher can make an ad unit of. in-page places itself, so it has no code. */
export const UNIT_FORMATS = AD_FORMATS.filter((f) => f.key !== 'in-page').map((f) => f.key)

/** The code a publisher pastes for one ad unit. */
export function unitCode(u: { id: string; format: string }, origin: string) {
  if (u.format === 'direct') return `${origin}/d/${u.id}`
  if (u.format === 'rewarded')
    return `a2p.reward(function (r) {\n  if (r.ok) unlockContent(r.rewardId)\n}, '${u.id}')`
  const shape = u.format.startsWith('banner-')
    ? ` data-size="${u.format.slice(7)}"`
    : u.format === 'auto'
      ? ''
      : ` data-format="${u.format}"`
  return `<ins class="a2p-ad"${shape} data-unit="${u.id}"></ins>`
}

export const AD_FORMAT_KEYS = new Set(AD_FORMATS.map((f) => f.key))
export const FORMATS_OFF_KEY = 'ad_formats_off'

// What a slot shows once every fitting ad is already on the page: 'repeat' one (default, keeps
// the slot earning) or leave it 'empty'.
export const REPEAT_POLICY_KEY = 'ad_repeat_policy'
export type RepeatPolicy = 'repeat' | 'empty'

/**
 * The banner size an uploaded picture belongs to, or null when it fits none. Only sizes the format
 * can show count. Pictures may be any multiple of the size; the closest width wins, because
 * 300x250 and 336x280 have the same shape.
 */
export function bannerSizeFor(width: number, height: number, format: string): string | null {
  const allowed = format.startsWith('banner-')
    ? [format.slice(7)]
    : format === 'sticky'
      ? ['320x50', '728x90']
      : BANNER_SIZES.map((s) => s.size)
  const off = (w: number) => Math.min(...[1, 2, 3, 4].map((n) => Math.abs(width / n - w)))
  return (
    allowed
      .map((size) => ({ size, w: Number(size.split('x')[0]), h: Number(size.split('x')[1]) }))
      .filter(({ w, h }) => Math.abs((width * h) / (height * w) - 1) < 0.02 && width >= w * 0.9)
      .sort((a, b) => off(a.w) - off(b.w))[0]?.size ?? null
  )
}
