import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import EscanerQrCamara from './EscanerQrCamara'
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  KeyRound,
  RefreshCw,
  ShieldCheck,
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
  const [cargando, setCargando] = useState(true)
  const [resumen, setResumen] = useState(null)
  const [errorLink, setErrorLink] = useState('')
  const [camaraActiva, setCamaraActiva] = useState(true)
  const [aviso, setAviso] = useState(null)
  const [procesando, setProcesando] = useState(false)

  const [mostrarCajaToken, setMostrarCajaToken] = useState(false)
  const [pendienteToken, setPendienteToken] = useState(null)
  const [codigoOverride, setCodigoOverride] = useState('')

  const cargarResumen = useCallback(
    async (silencioso = false) => {
      if (!silencioso) setCargando(true)
      setErrorLink('')
      const { data, error } = await supabase.rpc('validar_magic_link', {
        p_token: token,
        p_fecha: fechaColombiaIso()
      })

      if (error || !data?.valido) {
        setErrorLink(data?.mensaje || 'Este enlace no es válido o ya venció.')
        setResumen(null)
      } else {
        setResumen(data)
      }
      if (!silencioso) setCargando(false)
    },
    [token]
  )

  useEffect(() => {
    cargarResumen(false)
    const timer = setInterval(() => {
      cargarResumen(true)
    }, 30000)
    return () => clearInterval(timer)
  }, [cargarResumen])

  const procesarQr = async (codigoCrudo, overrideCode = null) => {
    const codigo = String(codigoCrudo || '').trim()
    if (!codigo || procesando) return

    const codigoAEnviar =
      overrideCode || (codigoOverride.trim().length === 6 ? codigoOverride.trim() : null)

    setProcesando(true)
    const { data, error } = await supabase.rpc('escanear_con_magic_link', {
      p_token: token,
      p_codigo: codigo,
      p_fecha: fechaColombiaIso(),
      p_override_code: codigoAEnviar
    })

    if (error) {
      setAviso({
        tipo: 'error',
        texto: 'Error de conexión al validar el QR. Intenta de nuevo.'
      })
    } else if (data) {
      if (data.requiere_token) {
        setPendienteToken(data.codigo_pasajero || codigo)
        setMostrarCajaToken(true)
        setAviso({
          tipo: 'alerta',
          texto: data.texto
        })
      } else {
        setPendienteToken(null)
        setCodigoOverride('')
        setMostrarCajaToken(false)
        setAviso({
          tipo: data.tipo || (data.ok ? 'ok' : 'error'),
          texto: data.texto || 'Escaneo procesado.',
          detalles: Array.isArray(data.detalles) ? data.detalles : []
        })
        if (data.resumen?.valido) {
          setResumen(data.resumen)
        }
      }
    }

    setTimeout(() => setProcesando(false), 1200)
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
          Validando enlace de ASOATURS Pass...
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
        {/* Encabezado */}
        <div className="bg-[#0A1156] text-white rounded-2xl p-4 space-y-2 shadow">
          <div className="flex items-center justify-between gap-2">
            {habilitado ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-500/20 text-emerald-200 rounded-xl text-xs font-extrabold">
                <ShieldCheck className="w-4 h-4" />
                HABILITADO PARA ESCANEAR
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-500/25 text-amber-200 rounded-xl text-xs font-extrabold">
                <Clock className="w-4 h-4" />
                NO HABILITADO AÚN
              </span>
            )}
            <button
              type="button"
              onClick={() => cargarResumen(false)}
              className="p-2 bg-white/15 hover:bg-white/25 rounded-xl"
              title="Actualizar estado y contadores"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
          <div className="text-xs text-sky-200 font-bold uppercase truncate">
            ASOATURS Pass · {resumen.viaje_nombre}
          </div>
          <h1 className="text-2xl font-black truncate">{etiquetaServicio}</h1>
          {resumen.fecha_co && (
            <div className="text-[11px] text-slate-300">
              Fecha CO: {resumen.fecha_co} · Hora: {resumen.hora_co || '--:--'}
              {resumen.horario_inicio && resumen.horario_fin
                ? ` · Franja: ${resumen.horario_inicio} - ${resumen.horario_fin}`
                : ''}
            </div>
          )}
        </div>

        {/* Aviso claro de bloqueo por fecha, programación diaria u horario */}
        {!habilitado && resumen.mensaje_estado && (
          <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-4 text-amber-950 space-y-1">
            <div className="flex items-center gap-2 font-black text-base">
              <Clock className="w-5 h-5 text-amber-700 shrink-0" />
              <span>{resumen.mensaje_estado}</span>
            </div>
            {resumen.fecha_inicio && resumen.fecha_fin && (
              <p className="text-xs text-amber-900 font-semibold pl-7">
                Vigencia del viaje: {resumen.fecha_inicio} al {resumen.fecha_fin}.
              </p>
            )}
          </div>
        )}

        {/* Contadores */}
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

        {/* Código de permiso cuando es comida fuera de horario o no programada hoy */}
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

        {/* Resultado del escaneo */}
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

        {/* Cámara solo cuando está habilitado (o si se abrió la caja de token) */}
        <div className="bg-white rounded-2xl border-2 border-slate-200 p-4">
          {!habilitado && !mostrarCajaToken ? (
            <div className="text-center py-6 space-y-2 text-slate-600">
              <Clock className="w-10 h-10 mx-auto text-amber-600" />
              <div className="font-extrabold text-[#0A1156]">Cámara en espera</div>
              <p className="text-xs">
                Se activará automáticamente cuando corresponda el día, la programación o la hora del servicio.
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