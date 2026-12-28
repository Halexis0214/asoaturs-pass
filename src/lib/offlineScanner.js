const PREFIJO_PAQUETE = 'asoaturs_offline_pkg_'
const PREFIJO_COLA = 'asoaturs_offline_queue_'

export function guardarPaqueteOffline(clave, paquete) {
  try {
    localStorage.setItem(`${PREFIJO_PAQUETE}${clave}`, JSON.stringify(paquete))
  } catch (_) {}
}

export function leerPaqueteOffline(clave) {
  try {
    const raw = localStorage.getItem(`${PREFIJO_PAQUETE}${clave}`)
    return raw ? JSON.parse(raw) : null
  } catch (_) {
    return null
  }
}

export function leerColaOffline(clave) {
  try {
    const raw = localStorage.getItem(`${PREFIJO_COLA}${clave}`)
    const arr = raw ? JSON.parse(raw) : []
    return Array.isArray(arr) ? arr : []
  } catch (_) {
    return []
  }
}

export function encolarEventoOffline(clave, evento) {
  const actual = leerColaOffline(clave)
  const siguiente = [...actual, evento]
  try {
    localStorage.setItem(`${PREFIJO_COLA}${clave}`, JSON.stringify(siguiente))
  } catch (_) {}
  return siguiente
}

export function guardarColaOffline(clave, eventos) {
  try {
    localStorage.setItem(`${PREFIJO_COLA}${clave}`, JSON.stringify(eventos))
  } catch (_) {}
}

export function exportarColaOfflineJson(clave, nombreArchivo = 'cola_offline_asoaturs.json') {
  const cola = leerColaOffline(clave)
  const blob = new Blob([JSON.stringify(cola, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombreArchivo
  a.click()
  URL.revokeObjectURL(url)
  return cola.length
}

export async function solicitarAlmacenamientoPersistente() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      return await navigator.storage.persist()
    }
  } catch (_) {}
  return false
}

export function emitirAlertaEscaneo(tipo) {
  try {
    if (navigator.vibrate) {
      if (tipo === 'ok') navigator.vibrate(90)
      else if (tipo === 'alerta') navigator.vibrate([120, 70, 120])
      else navigator.vibrate([260, 90, 260])
    }
  } catch (_) {}

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)

    if (tipo === 'ok') {
      osc.frequency.value = 880
      gain.gain.value = 0.08
      osc.start()
      osc.stop(ctx.currentTime + 0.12)
    } else if (tipo === 'alerta') {
      osc.frequency.value = 580
      gain.gain.value = 0.1
      osc.start()
      osc.stop(ctx.currentTime + 0.25)
    } else {
      osc.frequency.value = 240
      gain.gain.value = 0.12
      osc.start()
      osc.stop(ctx.currentTime + 0.35)
    }
  } catch (_) {}
}