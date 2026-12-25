'use client'

import { useEffect, useRef, useState } from 'react'
import { Monitor, Smartphone, Tablet } from 'lucide-react'

const DEVICES = [
  { key: 'mobile', label: 'Mobile', width: 390, height: 640, icon: Smartphone },
  { key: 'tablet', label: 'Tablet', width: 768, height: 760, icon: Tablet },
  { key: 'desktop', label: 'Desktop', width: 1200, height: 760, icon: Monitor },
] as const

const bars = (n: number) =>
  Array.from({ length: n }, (_, i) => `<div style="height:12px;border-radius:6px;background:#e8ebe9;margin:12px 0;width:${[100, 94, 98, 62][i % 4]}%"></div>`).join('')

/**
 * The real a2p.js drawing an ad unit on a sample page, at phone, tablet and desktop width. Nothing
 * is counted. unit = an admin ad unit's id, whose own ads then come first.
 */
export default function AdPreview({ format, unit }: { format: string; unit?: string | null }) {
  const [device, setDevice] = useState<(typeof DEVICES)[number]>(DEVICES[0])
  const [box, setBox] = useState(0)
  const [empty, setEmpty] = useState(false)
  const [round, setRound] = useState(0)
  const boxRef = useRef<HTMLDivElement | null>(null)
  const frameRef = useRef<HTMLIFrameElement | null>(null)

  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setBox(e.contentRect.width))
    if (boxRef.current) watch.observe(boxRef.current)
    const heard = (e: MessageEvent) => {
      if (e.source === frameRef.current?.contentWindow && e.data === 'a2p-empty') setEmpty(true)
    }
    window.addEventListener('message', heard)
    return () => { watch.disconnect(); window.removeEventListener('message', heard) }
  }, [])

  if (format === 'popunder' || format === 'direct') {
    return (
      <p className="rounded-btn border border-rule bg-paper-2 p-4 text-sm text-ink-2">
        {format === 'popunder'
          ? 'A popunder has no picture on the page: the visitor’s first click also opens the ad’s landing page in a new tab, once per visit.'
          : 'A direct link has no picture: use it on any button or text link. Each visit opens the landing page of a different ad.'}
      </p>
    )
  }

  const shape = format.startsWith('banner-') ? `data-size="${format.slice(7)}"` : format === 'auto' ? '' : `data-format="${format}"`
  const html = `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;padding:20px;font-family:system-ui;background:#fff}</style>
<div style="max-width:1000px;margin:auto">${bars(5)}<ins class="a2p-ad" ${shape}></ins>${bars(9)}</div>
<script src="${typeof window === 'undefined' ? '' : window.location.origin}/a2p.js?v=2" data-preview="${unit || '-'}"></script>`
  const scale = box ? Math.min(1, box / device.width) : 0

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Preview size">
        {DEVICES.map((d) => (
          <button
            key={d.key}
            type="button"
            aria-pressed={d.key === device.key}
            onClick={() => { setEmpty(false); setDevice(d) }}
            className={`btn btn-sm ${d.key === device.key ? 'btn-primary' : 'btn-secondary'}`}
          >
            <d.icon className="h-3.5 w-3.5" aria-hidden /> {d.label}
          </button>
        ))}
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setEmpty(false); setRound(round + 1) }}>Show another ad</button>
      </div>
      {empty && (
        <p role="status" className="text-sm text-ink-2">
          {format === 'rewarded' || format === 'video' ? 'No video has been uploaded for this format yet, so this ad stays hidden.' : 'There is no ad for this format yet, so this ad stays hidden.'}
        </p>
      )}
      <div ref={boxRef} className="overflow-hidden rounded-card border border-rule bg-paper-3" style={{ height: device.height * scale || undefined }}>
        {scale > 0 && (
          <iframe
            key={`${device.key}-${round}-${format}`}
            ref={frameRef}
            title={`Ad preview, ${device.label}`}
            sandbox="allow-scripts"
            srcDoc={html}
            style={{ width: device.width, height: device.height, border: 0, transform: `scale(${scale})`, transformOrigin: '0 0', marginLeft: Math.max(0, (box - device.width) / 2) }}
          />
        )}
      </div>
    </div>
  )
}
