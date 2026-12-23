import { useEffect, useId, useRef } from 'react'
import { Html5Qrcode } from 'html5-qrcode'

export default function EscanerQrCamara({ onDetect, onCerrar }) {
  const rawId = useId()
  const idContenedor = `qr-lector-${rawId.replace(/:/g, '')}`

  const onDetectRef = useRef(onDetect)
  const onCerrarRef = useRef(onCerrar)
  const cerradoRef = useRef(false)

  useEffect(() => {
    onDetectRef.current = onDetect
    onCerrarRef.current = onCerrar
  }, [onDetect, onCerrar])

  useEffect(() => {
    cerradoRef.current = false
    let stream = null
    let rafId = null
    let html5Qr = null
    let cancelado = false

    const terminarConTexto = async (texto) => {
      if (cerradoRef.current) return
      cerradoRef.current = true
      cancelado = true
      if (rafId) cancelAnimationFrame(rafId)
      stream?.getTracks().forEach((t) => t.stop())
      if (html5Qr?.isScanning) {
        try {
          await html5Qr.stop()
          await html5Qr.clear()
        } catch (_) {}
      }
      onDetectRef.current?.(texto)
    }

    const iniciarNativo = async () => {
      if (
        typeof window === 'undefined' ||
        !('BarcodeDetector' in window) ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        return false
      }

      const formatos = await window.BarcodeDetector.getSupportedFormats?.().catch(() => [])
      if (Array.isArray(formatos) && !formatos.includes('qr_code')) {
        return false
      }

      const contenedor = document.getElementById(idContenedor)
      if (!contenedor) return false
      contenedor.innerHTML = ''

      const video = document.createElement('video')
      video.setAttribute('playsinline', 'true')
      video.muted = true
      video.className = 'w-full rounded-xl bg-black'
      contenedor.appendChild(video)

      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      })
      if (cancelado) {
        stream.getTracks().forEach((t) => t.stop())
        return true
      }

      video.srcObject = stream
      await video.play()

      const detector = new window.BarcodeDetector({ formats: ['qr_code'] })

      const tick = async () => {
        if (cancelado || cerradoRef.current) return
        try {
          if (video.readyState >= 2) {
            const codigos = await detector.detect(video)
            const valor = codigos?.[0]?.rawValue
            if (valor) {
              await terminarConTexto(valor)
              return
            }
          }
        } catch (_) {}
        rafId = requestAnimationFrame(tick)
      }

      rafId = requestAnimationFrame(tick)
      return true
    }

    const iniciarFallback = async () => {
      const contenedor = document.getElementById(idContenedor)
      if (!contenedor || cancelado) return
      contenedor.innerHTML = ''

      html5Qr = new Html5Qrcode(idContenedor)
      await html5Qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          terminarConTexto(decodedText)
        },
        () => {}
      )
    }

    ;(async () => {
      try {
        const usoNativo = await iniciarNativo()
        if (!usoNativo && !cancelado) {
          await iniciarFallback()
        }
      } catch (_) {
        if (!cancelado && !cerradoRef.current) {
          cerradoRef.current = true
          onCerrarRef.current?.('No se pudo abrir la cámara. Revisa permisos o usa HTTPS.')
        }
      }
    })()

    return () => {
      cancelado = true
      if (rafId) cancelAnimationFrame(rafId)
      stream?.getTracks().forEach((t) => t.stop())
      const instancia = html5Qr
      html5Qr = null
      if (instancia?.isScanning) {
        Promise.resolve()
          .then(() => instancia.stop())
          .then(() => instancia.clear())
          .catch(() => {})
      }
    }
  }, [idContenedor])

  const cerrarManual = async () => {
    if (cerradoRef.current) return
    cerradoRef.current = true
    const el = document.getElementById(idContenedor)
    const videos = el?.querySelectorAll('video') || []
    videos.forEach((v) => {
      const s = v.srcObject
      if (s && typeof s.getTracks === 'function') {
        s.getTracks().forEach((t) => t.stop())
      }
    })
    if (el) el.innerHTML = ''
    onCerrarRef.current?.(null)
  }

  return (
    <div className="p-4 bg-slate-900 text-white rounded-2xl space-y-3">
      <div className="flex items-center justify-between">
        <span className="font-bold text-sm">Apunta la cámara al QR del pasajero</span>
        <button
          type="button"
          onClick={cerrarManual}
          className="px-3 py-1 bg-red-600 hover:bg-red-700 rounded-lg text-xs font-bold"
        >
          Cerrar cámara
        </button>
      </div>
      <div id={idContenedor} className="w-full max-w-sm mx-auto overflow-hidden rounded-xl" />
    </div>
  )
}