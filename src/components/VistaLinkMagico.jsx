import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import EscanerQrCamara from './EscanerQrCamara'
import {
  emitirAlertaEscaneo,
  encolarEventoOffline,
  exportarColaOfflineJson,
  guardarColaOffline,
  guardarPaqueteOffline,
  leerColaOffline,
  leerPaqueteOffline,
  solicitarAlmacenamientoPersistente
} from '../lib/offlineScanner'
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  CloudOff,
  CloudUpload,
  Download,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Wifi,
  XCircle
} from 'lucide-react'

function fechaColombiaIso() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date())
}

export default function VistaLinkMagico({ token }) {
  const claveStorage = `magic_${token}`

  const [cargando, setCargando] = useState(true)
  const [resumen, setResumen] = useState(null)
  const [errorLink, setErrorLink] = useState('')
  const [camaraActiva, setCamaraActiva] = useState(true)
  const [aviso, setAviso] = useState(null)
  const [procesando, setProcesando] = useState(false)

  const [online, setOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  )
  const [colaPendiente, setColaPendiente] = useState(() => leerColaOffline(claveStorage))
  const [sincronizando, setSincronizando] = useState(false)
  const [ultimaSync, setUltimaSync] = useState('')

  const paqueteRef = useRef(leerPaqueteOffline(claveStorage))

  const [mostrarCajaToken, setMostrarCajaToken] = useState(false)
  const [pendienteToken, setPendienteToken] = useState(null)
  const [codigoOverride, setCodigoOverride] = useState('')

  const aplicarPaqueteLocal = useCallback(
    (paquete) => {
      if (!paquete) return
      paqueteRef.current = paquete
      guardarPaqueteOffline(claveStorage, paquete)
      if (paquete.resumen) {
        setResumen(paquete.resumen)
      }
      if (paquete.sincronizado_at) {
        setUltimaSync(
          new Date(paquete.sincronizado_at).toLocaleTimeString('es-CO', {
            hour: '2-digit',
            minute: '2-digit'
          })
        )
      }
    },
    [claveStorage]
  )

  const sincronizarEntradaYSalida = useCallback(
    async ({ silencioso = false, forzarSubida = false } = {}) => {
      if (!silencioso) setSincronizando(true)
      const fechaHoy = fechaColombiaIso()

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setOnline(false)
        const cached = leerPaqueteOffline(claveStorage)
        if (cached?.resumen) {
          paqueteRef.current = cached
          setResumen(cached.resumen)
          setErrorLink('')
        } else if (!paqueteRef.current?.resumen) {
          setErrorLink('Sin conexión y sin datos descargados aún para este enlace.')
        }
        setCargando(false)
        if (!silencioso) setSincronizando(false)
        return
      }

      setOnline(true)
      const colaActual = leerColaOffline(claveStorage)

      try {
        if (colaActual.length > 0 || forzarSubida) {
          const { data: syncRes, error: syncErr } = await supabase.rpc(
            'sincronizar_cola_magic_link',
            {
              p_token: token,
              p_eventos: colaActual
            }
          )
          if (!syncErr && syncRes?.ok) {
            guardarColaOffline(claveStorage, [])
            setColaPendiente([])
            if (!silencioso && colaActual.length > 0) {
              setAviso({
                tipo: 'ok',
                texto: `☁️ Sincronizado: ${syncRes.sincronizados} guardado(s), ${syncRes.duplicados} duplicado(s) omitido(s).`
              })
            }
          }
        }

        const { data: pkg, error: pkgErr } = await supabase.rpc(
          'obtener_paquete_offline_magic_link',
          {
            p_token: token,
            p_fecha: fechaHoy
          }
        )

        if (!pkgErr && pkg?.ok) {
          aplicarPaqueteLocal(pkg)
          setErrorLink('')
        } else {
          const { data, error } = await supabase.rpc('validar_magic_link', {
            p_token: token,
            p_fecha: fechaHoy
          })
          if (error || !data?.valido) {
            const cached = leerPaqueteOffline(claveStorage)
            if (cached?.resumen) {
              paqueteRef.current = cached
              setResumen(cached.resumen)
              setErrorLink('')
            } else {
              setErrorLink(data?.mensaje || 'Este enlace no es válido o ya venció.')
            }
          } else {
            setResumen(data)
            setErrorLink('')
          }
        }
      } catch (_) {
        const cached = leerPaqueteOffline(claveStorage)
        if (cached?.resumen) {
          paqueteRef.current = cached
          setResumen(cached.resumen)
          setErrorLink('')
        }
      } finally {
        setCargando(false)
        if (!silencioso) setSincronizando(false)
      }
    },
    [token, claveStorage, aplicarPaqueteLocal]
  )

  useEffect(() => {
    solicitarAlmacenamientoPersistente()
    sincronizarEntradaYSalida({ silencioso: false })

    const onOnline = () => {
      setOnline(true)
      sincronizarEntradaYSalida({ silencioso: true, forzarSubida: true })
    }
    const onOffline = () => setOnline(false)

    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)

    const timer = setInterval(() => {
      if (navigator.onLine && leerColaOffline(claveStorage).length === 0) {
        sincronizarEntradaYSalida({ silencioso: true })
      }
    }, 30000)

    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      clearInterval(timer)
    }
  }, [claveStorage, sincronizarEntradaYSalida])

  const evaluarOffline = (codigo, overrideCode) => {
    const pkg = paqueteRef.current
    const fechaHoy = fechaColombiaIso()
    const srv = String(pkg?.resumen?.servicio || resumen?.servicio || '').toUpperCase()
    const cat = String(pkg?.resumen?.categoria || resumen?.categoria || '').toUpperCase()

    if (!pkg?.pasajeros?.length) {
      return {
        tipo: 'error',
        texto: 'Sin internet y sin lista descargada. Conéctate y toca "Sincronizar".'
      }
    }

    const codNorm = codigo.toLowerCase()
    const pax = pkg.pasajeros.find(
      (p) =>
        String(p.cedula || '').toLowerCase() === codNorm ||
        String(p.id || '').toLowerCase() === codNorm
    )

    if (!pax) {
      return { tipo: 'error', texto: '❌ NO PERTENECE A ESTE VIAJE (caché offline)' }
    }

    if (cat === 'BUS') {
      if (pax.check_in) {
        return { tipo: 'error', texto: '❌ YA ESTÁ A BORDO (offline)' }
      }
      pax.check_in = true
    } else if (cat === 'TOUR') {
      const tours = Array.isArray(pax.excursiones_asignadas) ? pax.excursiones_asignadas : []
      const tiene = tours.some((t) => String(t).trim().toLowerCase() === srv.toLowerCase())
      if (!tiene) {
        return { tipo: 'error', texto: `❌ SERVICIO NO INCLUIDO — No compró ${srv}` }
      }
      const logs = pkg.logs_hoy || []
      if (logs.some((l) => l.passenger_id === pax.id && l.servicio === srv)) {
        return { tipo: 'error', texto: `❌ RECLAMO DUPLICADO — Ya reclamó ${srv} hoy.` }
      }
      logs.push({
        passenger_id: pax.id,
        categoria: cat,
        servicio: srv,
        marcado_at: new Date().toISOString()
      })
      pkg.logs_hoy = logs
    } else {
      const logs = pkg.logs_hoy || []
      if (logs.some((l) => l.passenger_id === pax.id && l.servicio === srv)) {
        return { tipo: 'error', texto: `❌ RECLAMO DUPLICADO — Ya reclamó ${srv} hoy.` }
      }

      const horario = pkg.horarios_servicios?.[srv]
      const horaActual = new Intl.DateTimeFormat('es-CO', {
        timeZone: 'America/Bogota',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(new Date())

      if (
        horario?.inicio &&
        horario?.fin &&
        (horaActual < horario.inicio || horaActual > horario.fin)
      ) {
        const tokenValido = (pkg.tokens_activos || []).find((t) => t.codigo === overrideCode)
        if (!overrideCode || !tokenValido) {
          return {
            requiere_token: true,
            tipo: 'alerta',
            texto: `⏳ ${srv} fuera de horario (${horario.inicio} a ${horario.fin}) — Ingresa código de permiso.`
          }
        }
        pkg.tokens_activos = (pkg.tokens_activos || []).filter((t) => t.codigo !== overrideCode)
      }

      logs.push({
        passenger_id: pax.id,
        categoria: cat,
        servicio: srv,
        marcado_at: new Date().toISOString()
      })
      pkg.logs_hoy = logs
    }

    const eventId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const colaNueva = encolarEventoOffline(claveStorage, {
      event_id: eventId,
      codigo,
      fecha: fechaHoy,
      override_code: overrideCode || null
    })
    setColaPendiente(colaNueva)

    const total = pkg.pasajeros.length
    const listos =
      cat === 'BUS'
        ? pkg.pasajeros.filter((p) => p.check_in).length
        : new Set(
            (pkg.logs_hoy || []).filter((l) => l.servicio === srv).map((l) => l.passenger_id)
          ).size

    pkg.resumen = {
      ...pkg.resumen,
      listos,
      faltan: Math.max(0, total - listos)
    }
    aplicarPaqueteLocal(pkg)

    const detalles = []
    if (cat === 'BUS' && !pax.saldo_pagado && Number(pax.saldo_pendiente || 0) > 0) {
      detalles.push(
        `⚠️ SALDO PENDIENTE: $${Number(pax.saldo_pendiente).toLocaleString('es-CO')}`
      )
    }
    if (pax.alergias && String(pax.alergias).toLowerCase() !== 'ninguna') {
      detalles.push(`⚠️ ALERGIA: ${pax.alergias}`)
    }
    detalles.push('📴 Guardado offline — pendiente de sincronizar')

    return {
      ok: true,
      tipo: detalles.some((d) => d.startsWith('⚠️')) ? 'alerta' : 'ok',
      texto: `✅ AUTORIZADO (OFFLINE) — ${pax.nombre_completo}`,
      detalles
    }
  }

  const procesarQr = async (codigoCrudo, overrideCode = null) => {
    const codigo = String(codigoCrudo || '').trim()
    if (!codigo || procesando) return

    const codigoAEnviar =
      overrideCode || (codigoOverride.trim().length === 6 ? codigoOverride.trim() : null)

    setProcesando(true)

    const sinRed = typeof navigator !== 'undefined' && !navigator.onLine
    if (sinRed) {
      const resOff = evaluarOffline(codigo, codigoAEnviar)
      if (resOff.requiere_token) {
        setPendienteToken(codigo)
        setMostrarCajaToken(true)
        setAviso({ tipo: 'alerta', texto: resOff.texto })
        emitirAlertaEscaneo('alerta')
      } else if (resOff.ok) {
        setPendienteToken(null)
        setCodigoOverride('')
        setMostrarCajaToken(false)
        setAviso({ tipo: resOff.tipo, texto: resOff.texto, detalles: resOff.detalles })
        emitirAlertaEscaneo(resOff.tipo)
      } else {
        setAviso({ tipo: 'error', texto: resOff.texto })
        emitirAlertaEscaneo('error')
      }
      setTimeout(() => setProcesando(false), 900)
      return
    }

    const { data, error } = await supabase.rpc('escanear_con_magic_link', {
      p_token: token,
      p_codigo: codigo,
      p_fecha: fechaColombiaIso(),
      p_override_code: codigoAEnviar
    })

    if (error) {
      const resOff = evaluarOffline(codigo, codigoAEnviar)
      setAviso({
        tipo: resOff.ok ? resOff.tipo : 'error',
        texto: resOff.texto,
        detalles: resOff.detalles
      })
      emitirAlertaEscaneo(resOff.ok ? resOff.tipo : 'error')
    } else if (data) {
      if (data.requiere_token) {
        setPendienteToken(data.codigo_pasajero || codigo)
        setMostrarCajaToken(true)
        setAviso({ tipo: 'alerta', texto: data.texto })
        emitirAlertaEscaneo('alerta')
      } else {
        setPendienteToken(null)
        setCodigoOverride('')
        setMostrarCajaToken(false)
        const tipoFinal = data.tipo || (data.ok ? 'ok' : 'error')
        setAviso({
          tipo: tipoFinal,
          texto: data.texto || 'Escaneo procesado.',
          detalles: Array.isArray(data.detalles) ? data.detalles : []
        })
        emitirAlertaEscaneo(tipoFinal)
        if (data.resumen?.valido) {
          setResumen(data.resumen)
        }
      }
    }

    setTimeout(() => setProcesando(false), 1100)
  }

  const enviarTokenOverride = async (e) => {
    e.preventDefault()
    if (codigoOverride.trim().length < 6) return
    if (pendienteToken) {
      await procesarQr(pendienteToken, codigoOverride.trim())
    } else {
      setAviso({
        tipo: 'alerta',
        texto: '🔓 Código listo. Ahora escanea el QR del pasajero para autorizar su plato.'
      })
    }
  }

  if (cargando) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl p-6 shadow text-center font-bold text-[#0A1156]">
          Sincronizando enlace de ASOATURS Pass...
        </div>
      </div>
    )
  }

  if (errorLink || !resumen) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-lg border-2 border-red-200 text-center space-y-3">
          <XCircle className="w-12 h-12 text-red-600 mx-auto" />
          <h1 className="text-xl font-extrabold text-[#0A1156]">Enlace no disponible</h1>
          <p className="text-sm text-slate-600">{errorLink}</p>
        </div>
      </div>
    )
  }

  const habilitado = resumen.habilitado !== false
  const permiteTokenComida =
    resumen.categoria === 'COMIDA' &&
    (resumen.estado === 'FUERA_DE_HORARIO' || resumen.estado === 'NO_PROGRAMADO_HOY')

  const etiquetaServicio =
    resumen.categoria === 'BUS'
      ? 'Abordaje Bus'
      : resumen.categoria === 'COMIDA'
      ? `Comida: ${resumen.servicio}`
      : `Tour: ${resumen.servicio}`

  return (
    <div className="min-h-screen bg-slate-100 p-4 overflow-x-hidden">
      <div className="w-full max-w-xl mx-auto space-y-4">
        <div className="bg-[#0A1156] text-white rounded-2xl p-4 space-y-2 shadow">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {online ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-500/20 text-emerald-200 rounded-xl text-xs font-extrabold">
                  <Wifi className="w-3.5 h-3.5" />
                  En línea
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-500/30 text-amber-100 rounded-xl text-xs font-extrabold">
                  <CloudOff className="w-3.5 h-3.5" />
                  Modo Offline
                </span>
              )}

              {habilitado ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white/15 text-sky-100 rounded-xl text-xs font-extrabold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Habilitado
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-500/25 text-amber-200 rounded-xl text-xs font-extrabold">
                  <Clock className="w-3.5 h-3.5" />
                  En espera
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={sincronizando}
              onClick={() => sincronizarEntradaYSalida({ silencioso: false, forzarSubida: true })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/15 hover:bg-white/25 rounded-xl text-xs font-extrabold"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${sincronizando ? 'animate-spin' : ''}`} />
              {sincronizando ? 'Sincronizando...' : 'Sincronizar'}
            </button>
          </div>

          <div className="text-xs text-sky-200 font-bold uppercase truncate">
            ASOATURS Pass · {resumen.viaje_nombre}
          </div>
          <h1 className="text-2xl font-black truncate">{etiquetaServicio}</h1>
          {ultimaSync && (
            <div className="text-[11px] text-slate-300">Última sincronización: {ultimaSync}</div>
          )}
        </div>

        {colaPendiente.length > 0 && (
          <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-extrabold text-amber-950">
              📴 {colaPendiente.length} escaneo(s) guardado(s) sin internet.
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => exportarColaOfflineJson(claveStorage, `cola_${token}.json`)}
                className="inline-flex items-center gap-1 px-2.5 py-2 bg-white border border-amber-400 text-amber-950 rounded-xl text-xs font-extrabold"
                title="Respaldar escaneos pendientes en archivo"
              >
                <Download className="w-3.5 h-3.5" />
                JSON
              </button>
              <button
                type="button"
                disabled={!online || sincronizando}
                onClick={() => sincronizarEntradaYSalida({ silencioso: false, forzarSubida: true })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#4C1D95] disabled:opacity-50 text-white rounded-xl text-xs font-extrabold"
              >
                <CloudUpload className="w-4 h-4" />
                Sincronizar ahora
              </button>
            </div>
          </div>
        )}

        {!habilitado && resumen.mensaje_estado && (
          <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-4 text-amber-950 space-y-1">
            <div className="flex items-center gap-2 font-black text-base">
              <Clock className="w-5 h-5 text-amber-700 shrink-0" />
              <span>{resumen.mensaje_estado}</span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-300 p-4 text-center">
            <div className="text-xs font-extrabold text-emerald-800 uppercase">🟢 Listos</div>
            <div className="text-3xl font-black text-emerald-700 mt-1">
              {resumen.listos} <span className="text-lg font-bold">/ {resumen.total}</span>
            </div>
          </div>

          <div className="rounded-2xl bg-red-50 border-2 border-red-300 p-4 text-center">
            <div className="text-xs font-extrabold text-red-800 uppercase">🔴 Faltan</div>
            <div className="text-3xl font-black text-red-700 mt-1">{resumen.faltan}</div>
          </div>
        </div>

        {permiteTokenComida && !mostrarCajaToken && (
          <button
            type="button"
            onClick={() => setMostrarCajaToken(true)}
            className="w-full py-3 px-4 bg-amber-100 hover:bg-amber-200 border-2 border-amber-400 text-amber-950 font-extrabold rounded-xl text-sm inline-flex items-center justify-center gap-2"
          >
            <KeyRound className="w-4 h-4" />
            Ingresar código de permiso (1 solo uso)
          </button>
        )}

        {mostrarCajaToken && (
          <form
            onSubmit={enviarTokenOverride}
            className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-950 font-extrabold text-sm">
                <KeyRound className="w-5 h-5 text-amber-700 shrink-0" />
                <span>Código de autorización (1 solo uso)</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMostrarCajaToken(false)
                  setPendienteToken(null)
                  setCodigoOverride('')
                }}
                className="text-xs font-bold text-amber-800 underline"
              >
                Cerrar
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={codigoOverride}
                onChange={(e) => setCodigoOverride(e.target.value.replace(/\D/g, ''))}
                placeholder="6 dígitos"
                className="flex-1 px-4 py-3 bg-white border-2 border-amber-400 rounded-xl text-center text-xl font-black tracking-widest text-[#0A1156]"
              />
              <button
                type="submit"
                disabled={codigoOverride.length < 6 || procesando}
                className="px-5 py-3 bg-[#4C1D95] hover:bg-purple-900 disabled:opacity-50 text-white font-extrabold rounded-xl text-sm"
              >
                {pendienteToken ? 'Autorizar' : 'Aplicar'}
              </button>
            </div>
          </form>
        )}

        {aviso && (
          <div
            className={`p-4 rounded-2xl border-2 font-bold space-y-1 ${
              aviso.tipo === 'ok'
                ? 'bg-emerald-50 text-emerald-900 border-emerald-400'
                : aviso.tipo === 'alerta'
                ? 'bg-amber-50 text-amber-950 border-amber-400'
                : 'bg-red-50 text-red-900 border-red-400'
            }`}
          >
            <div className="flex items-center gap-2 text-base">
              {aviso.tipo === 'error' ? (
                <XCircle className="w-6 h-6 shrink-0 text-red-600" />
              ) : aviso.tipo === 'alerta' ? (
                <AlertTriangle className="w-6 h-6 shrink-0 text-amber-600" />
              ) : (
                <CheckCircle2 className="w-6 h-6 shrink-0 text-emerald-600" />
              )}
              <span className="break-words">{aviso.texto}</span>
            </div>
            {Array.isArray(aviso.detalles) && aviso.detalles.length > 0 && (
              <div className="pl-8 space-y-0.5 text-sm font-extrabold">
                {aviso.detalles.map((d, i) => (
                  <div key={i}>{d}</div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="bg-white rounded-2xl border-2 border-slate-200 p-4">
          {!habilitado && !mostrarCajaToken ? (
            <div className="text-center py-6 space-y-2 text-slate-600">
              <Clock className="w-10 h-10 mx-auto text-amber-600" />
              <div className="font-extrabold text-[#0A1156]">Cámara en espera</div>
              <p className="text-xs">
                Se activará automáticamente cuando corresponda el día, la programación o la hora.
              </p>
            </div>
          ) : camaraActiva ? (
            <div className="w-full overflow-hidden rounded-xl">
              <EscanerQrCamara
                onDetect={(texto) => procesarQr(texto)}
                onCerrar={() => setCamaraActiva(false)}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setCamaraActiva(true)}
              className="w-full py-4 bg-sky-600 hover:bg-sky-700 text-white font-extrabold rounded-xl inline-flex items-center justify-center gap-2 text-base"
            >
              <Camera className="w-5 h-5" />
              Activar Cámara QR
            </button>
          )}
        </div>
      </div>
    </div>
  )
}