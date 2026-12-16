import { useEffect, useRef, useState } from 'react'
import { lv } from '../i18n/lv'

export type CameraProblem = 'denied' | 'no-camera' | 'failed'

/**
 * Live camera view that reads EAN-13, EAN-8 and UPC codes with ZXing.
 * iOS Safari has no BarcodeDetector, so ZXing does the decoding in the page.
 * The library is loaded only when this component appears, which keeps the first load small.
 * Every decoded text is passed on; the caller checks the check digit and ignores misreads.
 */
export function BarcodeScanner({
  onDetected,
  onProblem,
}: {
  onDetected: (text: string, isUpcE: boolean) => void
  onProblem: (problem: CameraProblem) => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [starting, setStarting] = useState(true)

  // Keep the latest callbacks without restarting the camera when they change.
  const detectedRef = useRef(onDetected)
  const problemRef = useRef(onProblem)
  useEffect(() => {
    detectedRef.current = onDetected
    problemRef.current = onProblem
  })

  useEffect(() => {
    let cancelled = false
    let stop: (() => void) | undefined

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        problemRef.current('no-camera')
        return
      }
      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import('@zxing/browser'),
          import('@zxing/library'),
        ])
        if (cancelled || !videoRef.current) return

        const hints = new Map()
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
        ])
        hints.set(DecodeHintType.TRY_HARDER, true)
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 })

        const controls = await reader.decodeFromConstraints(
          { audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } },
          videoRef.current,
          (result) => {
            if (result && !cancelled) {
              detectedRef.current(result.getText(), result.getBarcodeFormat() === BarcodeFormat.UPC_E)
            }
          },
        )
        if (cancelled) controls.stop()
        else {
          stop = () => controls.stop()
          setStarting(false)
        }
      } catch (error) {
        if (cancelled) return
        const name = error instanceof DOMException ? error.name : ''
        problemRef.current(
          name === 'NotAllowedError' || name === 'SecurityError'
            ? 'denied'
            : name === 'NotFoundError' || name === 'OverconstrainedError'
              ? 'no-camera'
              : 'failed',
        )
      }
    }

    start()
    return () => {
      cancelled = true
      stop?.()
    }
  }, [])

  return (
    <div className="scanner">
      <video ref={videoRef} className="scanner-video" muted playsInline autoPlay />
      <div className="scanner-frame" aria-hidden="true" />
      <p className="scanner-hint">{starting ? lv.scan.startingCamera : lv.scan.cameraHint}</p>
    </div>
  )
}
