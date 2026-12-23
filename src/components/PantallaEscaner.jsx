import { useMemo, useState } from 'react'
import EscanerQrCamara from './EscanerQrCamara'
import {
  AlertTriangle,
  ArrowLeft,
  Bus,
  Camera,
  CheckCircle2,
  Compass,
  MessageCircle,
  Phone,
  QrCode,
  Utensils,
  XCircle
} from 'lucide-react'

const SERVICIOS_COMIDA = ['DESAYUNO', 'REFRIGERIO', 'ALMUERZO', 'CENA']

function normalizarTelefonoCo(raw) {
  const digits = String(raw || '').replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('57') && digits.length >= 12) return digits
  if (digits.length === 10) return `57${digits}`
  return digits
}

export default function PantallaEscaner({
  viajeActual,
  pasajeros = [],
  mapaLogs = {},
  fechaOperacion,
  onCambiarFecha,
  modoOperacion,
  onCambiarModo,
  toursDisponibles = [],
  onProcesarCodigo,
  aviso,
  onVolver,
  modoTercero = false
}) {
  const [camaraActiva, setCamaraActiva] = useState(true)
  const [qrInput, setQrInput] = useState('')
  const [verFaltantes, setVerFaltantes] = useState(false)

  const pasajeroTieneTour = (pasajero, nombreTour) => {
    const extras = Array.isArray(pasajero.excursiones_asignadas)
      ? pasajero.excursiones_asignadas
      : []
    return extras.some(
      (ex) => String(ex || '').trim().toLowerCase() === String(nombreTour || '').trim().toLowerCase()
    )
  }

  const estaCumplido = (pasajero) => {
    if (modoOperacion.categoria === 'BUS') return Boolean(pasajero.check_in)
    const key = `${modoOperacion.categoria}:${String(modoOperacion.servicio).toUpperCase()}:${pasajero.id}`
    return Boolean(mapaLogs[key])
  }

  const elegibles = useMemo(() => {
    if (modoOperacion.categoria === 'TOUR') {
      return pasajeros.filter((p) => pasajeroTieneTour(p, modoOperacion.servicio))
    }
    return pasajeros
  }, [pasajeros, modoOperacion])

  const faltantesLista = useMemo(
    () => elegibles.filter((p) => !estaCumplido(p)),
    [elegibles, mapaLogs, modoOperacion]
  )

  const listosCount = elegibles.length - faltantesLista.length

  const etiquetaModo =
    modoOperacion.categoria === 'BUS'
      ? 'Abordaje Bus'
      : modoOperacion.categoria === 'COMIDA'
      ? modoOperacion.servicio
      : `Tour: ${modoOperacion.servicio}`

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!qrInput.trim()) return
    await onProcesarCodigo(qrInput)
    setQrInput('')
  }

  return (
    <div className="w-full max-w-2xl mx-auto min-w-0 overflow-x-hidden space-y-4">
      {/* Barra superior */}
      <div className="bg-[#0A1156] text-white rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          {!modoTercero ? (
            <button
              type="button"
              onClick={onVolver}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/15 hover:bg-white/25 rounded-xl text-sm font-bold"
            >
              <ArrowLeft className="w-4 h-4" />
              Volver
            </button>
          ) : (
            <span className="px-3 py-1 bg-white/15 rounded-xl text-xs font-bold">
              Modo Escáner
            </span>
          )}

          {!modoTercero && (
            <input
              type="date"
              value={fechaOperacion}
              onChange={(e) => onCambiarFecha(e.target.value)}
              className="px-2.5 py-1 rounded-xl bg-white text-[#0A1156] text-xs font-extrabold"
            />
          )}
        </div>

        <div>
          <div className="text-xs text-sky-200 font-bold uppercase truncate">
            {viajeActual?.nombre || 'ASOATURS Pass'}
          </div>
          <h2 className="text-xl font-extrabold truncate">{etiquetaModo}</h2>
        </div>
      </div>

      {/* Selector rápido de servicio (solo dueño/guía) */}
      {!modoTercero && (
        <div className="bg-white rounded-2xl border-2 border-slate-200 p-3 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                onCambiarModo({ categoria: 'BUS', servicio: 'BUS' })
                setVerFaltantes(false)
              }}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold ${
                modoOperacion.categoria === 'BUS'
                  ? 'bg-[#0A1156] text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              <Bus className="w-3.5 h-3.5" />
              Bus
            </button>

            {SERVICIOS_COMIDA.map((comida) => {
              const activo =
                modoOperacion.categoria === 'COMIDA' && modoOperacion.servicio === comida
              return (
                <button
                  key={comida}
                  type="button"
                  onClick={() => {
                    onCambiarModo({ categoria: 'COMIDA', servicio: comida })
                    setVerFaltantes(false)
                  }}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold ${
                    activo ? 'bg-[#4C1D95] text-white' : 'bg-purple-50 text-[#4C1D95]'
                  }`}
                >
                  <Utensils className="w-3.5 h-3.5" />
                  {comida}
                </button>
              )
            })}
          </div>

          {toursDisponibles.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
              <Compass className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              {toursDisponibles.map((tour) => {
                const activo =
                  modoOperacion.categoria === 'TOUR' && modoOperacion.servicio === tour
                return (
                  <button
                    key={tour}
                    type="button"
                    onClick={() => {
                      onCambiarModo({ categoria: 'TOUR', servicio: tour })
                      setVerFaltantes(false)
                    }}
                    className={`px-3 py-1 rounded-xl text-xs font-extrabold ${
                      activo ? 'bg-sky-600 text-white' : 'bg-sky-50 text-sky-800'
                    }`}
                  >
                    {tour}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Contadores gigantes: Listos / Faltan */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-300 p-4 text-center">
          <div className="text-xs font-extrabold text-emerald-800 uppercase">🟢 Listos</div>
          <div className="text-3xl font-black text-emerald-700 mt-1">
            {listosCount} <span className="text-lg font-bold">/ {elegibles.length}</span>
          </div>
        </div>

        <button
          type="button"
          disabled={modoTercero}
          onClick={() => !modoTercero && setVerFaltantes((prev) => !prev)}
          className={`rounded-2xl border-2 p-4 text-center transition ${
            verFaltantes && !modoTercero
              ? 'bg-red-600 border-red-700 text-white'
              : 'bg-red-50 border-red-300 text-red-800'
          }`}
        >
          <div className="text-xs font-extrabold uppercase">
            🔴 Faltan {!modoTercero ? '(Ver)' : ''}
          </div>
          <div className="text-3xl font-black mt-1">{faltantesLista.length}</div>
        </button>
      </div>

      {/* Lista desplegable de faltantes (solo dueño/guía, nunca terceros) */}
      {!modoTercero && verFaltantes && (
        <div className="bg-white rounded-2xl border-2 border-red-200 p-4 space-y-2 max-h-64 overflow-y-auto">
          <div className="text-xs font-extrabold text-red-700 uppercase">
            Faltantes en {etiquetaModo} ({faltantesLista.length})
          </div>
          {faltantesLista.length === 0 ? (
            <p className="text-sm text-emerald-700 font-bold">¡Ya pasaron todos!</p>
          ) : (
            faltantesLista.map((p) => {
              const crm = p.clients_crm || {}
              const tel = normalizarTelefonoCo(crm.telefono)
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 py-2 border-b last:border-b-0"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900 truncate">
                      {crm.nombre_completo}
                    </div>
                    <div className="text-xs text-slate-500">
                      CC {crm.cedula} · {p.bus_asignado || 'Sin bus'}
                    </div>
                  </div>
                  {tel && (
                    <div className="flex gap-1.5 shrink-0">
                      <a
                        href={`tel:+${tel}`}
                        className="p-2 rounded-xl bg-slate-100 text-slate-800"
                        title="Llamar"
                      >
                        <Phone className="w-4 h-4" />
                      </a>
                      <a
                        href={`https://wa.me/${tel}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-xl bg-emerald-100 text-emerald-800"
                        title="WhatsApp"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}

      {/* Resultado grande del último escaneo */}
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

      {/* Cámara QR */}
      <div className="bg-white rounded-2xl border-2 border-slate-200 p-4 space-y-3">
        {camaraActiva ? (
          <div className="w-full overflow-hidden rounded-xl">
            <EscanerQrCamara
              onDetect={async (texto) => {
                await onProcesarCodigo(texto)
              }}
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

        {/* Ingreso manual por cédula (solo dueño/guía, bloqueado para terceros) */}
        {!modoTercero && (
          <form onSubmit={handleSubmit} className="flex gap-2 pt-1">
            <div className="relative flex-1 min-w-0">
              <QrCode className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder="O digitar cédula manualmente..."
                className="w-full pl-9 pr-3 py-2.5 border-2 border-slate-300 rounded-xl text-sm font-semibold"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 bg-[#4C1D95] text-white font-bold rounded-xl text-sm shrink-0"
            >
              OK
            </button>
          </form>
        )}
      </div>
    </div>
  )
}