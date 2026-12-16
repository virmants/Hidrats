import { useEffect, useRef, useState } from 'react'
import { lv } from '../i18n/lv'
import { readLabelFromCanvas } from '../ocr/browser'
import type { LabelReading } from '../ocr/readLabel'
import { CameraIcon } from '../ui/Controls'
import { Sheet } from '../ui/Sheet'

interface Rect {
  x: number
  y: number
  w: number
  h: number
}
type Grip = 'move' | 'nw' | 'ne' | 'sw' | 'se'

const MAX_SIDE = 2600 // a 12-megapixel photo is shrunk to this: plenty for reading, light on memory

async function loadPicture(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas
}

function rotated(source: HTMLCanvasElement, clockwise: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = source.height
  canvas.height = source.width
  const ctx = canvas.getContext('2d')!
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate((clockwise ? 1 : -1) * (Math.PI / 2))
  ctx.drawImage(source, -source.width / 2, -source.height / 2)
  return canvas
}

const startRect = (c: HTMLCanvasElement): Rect => ({
  x: c.width * 0.08,
  y: c.height * 0.2,
  w: c.width * 0.84,
  h: c.height * 0.6,
})

/**
 * Take or choose a photo of the nutrition table, crop it to the table, and read it.
 * The picture lives only in this screen's memory. Nothing is saved or sent anywhere.
 */
export function LabelPhoto({
  onResult,
  onClose,
}: {
  /** `preview` is the cropped picture as a data URL, for showing next to the fields. */
  onResult: (reading: LabelReading, preview: string) => void
  onClose: () => void
}) {
  const [picture, setPicture] = useState<HTMLCanvasElement | null>(null)
  const [rect, setRect] = useState<Rect | null>(null)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const view = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ grip: Grip; x: number; y: number; start: Rect } | null>(null)

  // Show the picture.
  useEffect(() => {
    const canvas = view.current
    if (!canvas || !picture) return
    canvas.width = picture.width
    canvas.height = picture.height
    canvas.getContext('2d')!.drawImage(picture, 0, 0)
  }, [picture])

  const choose = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    try {
      const canvas = await loadPicture(file)
      setPicture(canvas)
      setRect(startRect(canvas))
    } catch {
      setError(lv.label.loadError)
    }
  }

  const turn = (clockwise: boolean) => {
    if (!picture) return
    const next = rotated(picture, clockwise)
    setPicture(next)
    setRect(startRect(next))
  }

  /* ---- Moving and resizing the crop box ---- */
  const toPicture = (e: React.PointerEvent) => {
    const box = view.current!.getBoundingClientRect()
    return { x: ((e.clientX - box.left) * picture!.width) / box.width, y: ((e.clientY - box.top) * picture!.height) / box.height }
  }
  const grab = (grip: Grip) => (e: React.PointerEvent) => {
    if (!rect || !picture) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { grip, ...toPicture(e), start: rect }
  }
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || !picture) return
    const p = toPicture(e)
    const dx = p.x - d.x
    const dy = p.y - d.y
    const min = Math.max(60, picture.width * 0.08)
    let { x, y, w, h } = d.start
    if (d.grip === 'move') {
      x = Math.min(Math.max(0, x + dx), picture.width - w)
      y = Math.min(Math.max(0, y + dy), picture.height - h)
    } else {
      const left = d.grip === 'nw' || d.grip === 'sw'
      const top = d.grip === 'nw' || d.grip === 'ne'
      const x1 = left ? Math.min(Math.max(0, x + dx), x + w - min) : x
      const x2 = left ? x + w : Math.max(Math.min(picture.width, x + w + dx), x + min)
      const y1 = top ? Math.min(Math.max(0, y + dy), y + h - min) : y
      const y2 = top ? y + h : Math.max(Math.min(picture.height, y + h + dy), y + min)
      x = x1
      y = y1
      w = x2 - x1
      h = y2 - y1
    }
    setRect({ x, y, w, h })
  }
  const release = () => {
    drag.current = null
  }

  const read = async () => {
    if (!picture || !rect) return
    setReading(true)
    setError(null)
    try {
      const cut = document.createElement('canvas')
      cut.width = Math.round(rect.w)
      cut.height = Math.round(rect.h)
      cut.getContext('2d')!.drawImage(picture, rect.x, rect.y, rect.w, rect.h, 0, 0, cut.width, cut.height)
      const result = await readLabelFromCanvas(cut)
      onResult(result, cut.toDataURL('image/jpeg', 0.8))
    } catch {
      setError(lv.label.engineError)
      setReading(false)
    }
  }

  const pct = (value: number, of: number) => `${(value / of) * 100}%`

  return (
    <Sheet title={lv.label.title} onClose={onClose}>
      {reading ? (
        <div className="center" role="status">
          <p className="strong">{lv.label.reading}</p>
          <p className="secondary small">{lv.label.readingHint}</p>
        </div>
      ) : !picture || !rect ? (
        <>
          <div className="group pad">
            <p className="secondary">{lv.label.intro}</p>
          </div>
          <label className="button">
            <CameraIcon /> {lv.label.takePhoto}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={(e) => choose(e.target.files?.[0])}
            />
          </label>
          <div className="spacer" />
          <label className="button secondary-button">
            <span aria-hidden="true">🖼️</span> {lv.label.choosePhoto}
            <input type="file" accept="image/*" hidden onChange={(e) => choose(e.target.files?.[0])} />
          </label>
          {error ? <p className="secondary center">{error}</p> : null}
        </>
      ) : (
        <>
          <p className="secondary small center">{lv.label.cropHint}</p>
          <div className="crop-area">
            <canvas ref={view} className="crop-picture" />
            <div
              className="crop-box"
              style={{
                left: pct(rect.x, picture.width),
                top: pct(rect.y, picture.height),
                width: pct(rect.w, picture.width),
                height: pct(rect.h, picture.height),
              }}
              onPointerDown={grab('move')}
              onPointerMove={move}
              onPointerUp={release}
              onPointerCancel={release}
            >
              {(['nw', 'ne', 'sw', 'se'] as const).map((grip) => (
                <div
                  key={grip}
                  className={`crop-handle ${grip}`}
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    grab(grip)(e)
                  }}
                  onPointerMove={move}
                  onPointerUp={release}
                  onPointerCancel={release}
                />
              ))}
            </div>
          </div>
          <div className="spacer" />
          <div className="row-buttons">
            <button type="button" className="button secondary-button" onClick={() => turn(false)}>
              ⟲ {lv.label.rotateLeft}
            </button>
            <button type="button" className="button secondary-button" onClick={() => turn(true)}>
              {lv.label.rotateRight} ⟳
            </button>
          </div>
          <div className="spacer" />
          <button type="button" className="button" onClick={read}>
            {lv.label.read}
          </button>
          {error ? <p className="secondary center">{error}</p> : null}
        </>
      )}
    </Sheet>
  )
}
