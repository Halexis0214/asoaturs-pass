import { useEffect, useId, useRef } from 'react'
import { Html5Qrcode } from 'html5-qrcode'

export default function EscanerQrCamara({ onDetect, onCerrar }) {
  const containerId = `qr-reader-${useId().replace(/:/g, '')}`
  const onDetectRef = useRef(onDetect)
  const onCerrarRef = useRef(onCerrar)
  const ultimoEscaneoRef = useRef({ texto: '', tiempo: 0 })

  // Mantener actualizadas las funciones sin reiniciar la cámara
  useEffect(() => {
    onDetectRef.current = onDetect
  }, [onDetect])

  useEffect(() => {
    onCerrarRef.current = onCerrar
  }, [onCerrar])

  useEffect(() => {
    let activo = true
    const html5QrCode = new Html5Qrcode(containerId)
    let iniciado = false

    const iniciar = async () => {
      try {
        await html5QrCode.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            if (!activo) return
            const ahora = Date.now()
            const ultimo = ultimoEscaneoRef.current

            // Pausa de 2 segundos para evitar lecturas repetidas del mismo QR
            if (ahora - ultimo.tiempo < 2000 && ultimo.texto === decodedText) {
              return
            }
            ultimoEscaneoRef.current = { texto: decodedText, tiempo: ahora }
            onDetectRef.current?.(decodedText)
          },
          () => {}
        )
        iniciado = true
      } catch (err) {
        if (activo) {
          onCerrarRef.current?.(
            'No se pudo abrir la cámara. Verifica los permisos del navegador.'
          )
        }
      }
    }

    iniciar()

    return () => {
      activo = false
      if (iniciado) {
        html5QrCode
          .stop()
          .then(() => html5QrCode.clear())
          .catch(() => {})
      } else {
        try {
          html5QrCode.clear()
        } catch (_) {}
      }
    }
  }, [containerId])

  return (
    <div className="bg-[#0A1156] rounded-2xl p-3 space-y-2 text-white">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs sm:text-sm font-bold">
          Apunta la cámara al QR del pasajero
        </span>
        <button
          type="button"
          onClick={() => onCerrarRef.current?.()}
          className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold rounded-lg"
        >
          Cerrar cámara
        </button>
      </div>
      <div
        id={containerId}
        className="w-full overflow-hidden rounded-xl bg-black min-h-[260px]"
      />
    </div>
  )
}