import { useEffect, useState, useCallback, useMemo } from 'react'
import { supabase } from '../lib/supabase'
import PantallaEscaner from './PantallaEscaner'
import {
  ArrowLeft,
  Bus,
  Camera,
  CheckCircle2,
  Compass,
  Copy,
  Link2,
  MessageCircle,
  Utensils
} from 'lucide-react'

const SERVICIOS_COMIDA = ['DESAYUNO', 'REFRIGERIO', 'ALMUERZO', 'CENA']

function fechaColombiaIso() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date())
}

function claveServicio(categoria, servicio, passengerId) {
  return `${categoria}:${String(servicio).toUpperCase()}:${passengerId}`
}

export default function ViajesDeHoy({ onVolver }) {
  const hoyIso = fechaColombiaIso()

  const [viajes, setViajes] = useState([])
  const [viajeId, setViajeId] = useState('')
  const [pasajeros, setPasajeros] = useState([])
  const [serviceLogs, setServiceLogs] = useState([])
  const [fechaOperacion, setFechaOperacion] = useState(hoyIso)
  const [modoOperacion, setModoOperacion] = useState({ categoria: 'BUS', servicio: 'BUS' })
  const [vistaEscaner, setVistaEscaner] = useState(false)

  const [generandoLink, setGenerandoLink] = useState('')
  const [linkGenerado, setLinkGenerado] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [cargando, setCargando] = useState(true)

  const cargarViajes = useCallback(async () => {
    setCargando(true)
    const { data, error } = await supabase
      .from('trips')
      .select('id, nombre, fecha_inicio, fecha_fin, excursiones_extras')
      .order('fecha_inicio', { ascending: false })

    if (!error && data) {
      setViajes(data)
      const deHoy = data.find((v) => v.fecha_inicio <= hoyIso && v.fecha_fin >= hoyIso)
      const inicial = deHoy?.id || data[0]?.id || ''
      setViajeId((prev) => prev || inicial)
    }
    setCargando(false)
  }, [hoyIso])

  const cargarPasajeros = useCallback(async (id) => {
    if (!id) {
      setPasajeros([])
      return
    }
    const { data, error } = await supabase
      .from('trip_passengers')
      .select(`
        id,
        bus_asignado,
        saldo_pendiente,
        saldo_pagado,
        excursiones_asignadas,
        check_in,
        clients_crm (
          id,
          cedula,
          nombre_completo,
          telefono,
          rh,
          alergias
        )
      `)
      .eq('trip_id', id)

    if (!error && data) setPasajeros(data)
  }, [])

  const cargarServiceLogs = useCallback(async (id, fecha) => {
    if (!id || !fecha) {
      setServiceLogs([])
      return
    }
    const { data, error } = await supabase
      .from('trip_service_logs')
      .select('id, passenger_id, fecha, categoria, servicio, marcado_por, marcado_at')
      .eq('trip_id', id)
      .eq('fecha', fecha)

    if (!error && data) setServiceLogs(data)
  }, [])

  useEffect(() => {
    cargarViajes()
  }, [cargarViajes])

  useEffect(() => {
    cargarPasajeros(viajeId)
    setLinkGenerado(null)
  }, [viajeId, cargarPasajeros])

  useEffect(() => {
    cargarServiceLogs(viajeId, fechaOperacion)
  }, [viajeId, fechaOperacion, cargarServiceLogs])

  const viajeActual = useMemo(
    () => viajes.find((v) => v.id === viajeId) || null,
    [viajes, viajeId]
  )

  const toursDisponibles = useMemo(() => {
    const set = new Set()
    if (Array.isArray(viajeActual?.excursiones_extras)) {
      viajeActual.excursiones_extras.forEach((ex) => {
        if (ex && String(ex).trim()) set.add(String(ex).trim())
      })
    }
    pasajeros.forEach((p) => {
      if (Array.isArray(p.excursiones_asignadas)) {
        p.excursiones_asignadas.forEach((ex) => {
          if (ex && String(ex).trim()) set.add(String(ex).trim())
        })
      }
    })
    return Array.from(set)
  }, [pasajeros, viajeActual])

  const mapaLogs = useMemo(() => {
    const mapa = {}
    serviceLogs.forEach((log) => {
      mapa[claveServicio(log.categoria, log.servicio, log.passenger_id)] = log
    })
    return mapa
  }, [serviceLogs])

  const pasajeroTieneTour = (pasajero, nombreTour) => {
    const extras = Array.isArray(pasajero.excursiones_asignadas)
      ? pasajero.excursiones_asignadas
      : []
    return extras.some(
      (ex) => String(ex || '').trim().toLowerCase() === String(nombreTour || '').trim().toLowerCase()
    )
  }

  const generarYCopiarLinkMagico = async (categoria, servicio) => {
    if (!viajeId) return
    const clave = `${categoria}:${servicio}`
    setGenerandoLink(clave)

    const { data, error } = await supabase
      .from('magic_links')
      .insert({
        trip_id: viajeId,
        categoria,
        servicio: String(servicio).toUpperCase()
      })
      .select('token')
      .single()

    setGenerandoLink('')

    if (error || !data?.token) {
      setAviso({ tipo: 'error', texto: 'No se pudo generar el Link Mágico.' })
      return
    }

    const url = `${window.location.origin}/?link=${data.token}`
    setLinkGenerado({ label: servicio, url })
    try {
      await navigator.clipboard.writeText(url)
      setAviso({ tipo: 'ok', texto: `Link de ${servicio} copiado al portapapeles.` })
    } catch (_) {}
  }

  const toggleCheckIn = async (pasajero) => {
    setPasajeros((prev) =>
      prev.map((p) => (p.id === pasajero.id ? { ...p, check_in: true } : p))
    )

    const { error } = await supabase
      .from('trip_passengers')
      .update({ check_in: true })
      .eq('id', pasajero.id)

    if (error) {
      setAviso({ tipo: 'error', texto: 'No se pudo actualizar el check-in.' })
      await cargarPasajeros(viajeId)
      return
    }

    const crm = pasajero.clients_crm || {}
    const debeSaldo = !pasajero.saldo_pagado && Number(pasajero.saldo_pendiente || 0) > 0
    setAviso({
      tipo: debeSaldo ? 'alerta' : 'ok',
      texto: `✅ A BORDO — ${crm.nombre_completo || 'Pasajero'}`,
      detalles: [
        debeSaldo
          ? `⚠️ SALDO PENDIENTE: $${Number(pasajero.saldo_pendiente).toLocaleString('es-CO')}`
          : null,
        crm.alergias && crm.alergias.toLowerCase() !== 'ninguna'
          ? `⚠️ ALERGIA: ${crm.alergias} (RH ${crm.rh || '-'})`
          : null
      ].filter(Boolean)
    })
  }

  const registrarServicio = async (pasajero, categoria, servicio) => {
    const crm = pasajero.clients_crm || {}
    const key = claveServicio(categoria, servicio, pasajero.id)
    const existente = mapaLogs[key]

    if (categoria === 'TOUR' && !pasajeroTieneTour(pasajero, servicio)) {
      setAviso({
        tipo: 'error',
        texto: `❌ SERVICIO NO INCLUIDO — ${crm.nombre_completo || 'Pasajero'} no compró "${servicio}".`
      })
      return
    }

    if (existente) {
      const hora = new Date(existente.marcado_at).toLocaleTimeString('es-CO', {
        hour: '2-digit',
        minute: '2-digit'
      })
      setAviso({
        tipo: 'error',
        texto: `❌ RECLAMO DUPLICADO — ${crm.nombre_completo || 'Pasajero'} ya reclamó ${servicio} a las ${hora}.`
      })
      return
    }

    const { data: userData } = await supabase.auth.getUser()
    const { data: insertado, error } = await supabase
      .from('trip_service_logs')
      .insert({
        trip_id: viajeId,
        passenger_id: pasajero.id,
        fecha: fechaOperacion,
        categoria,
        servicio: String(servicio).toUpperCase(),
        marcado_por: userData?.user?.email || null
      })
      .select('id, passenger_id, fecha, categoria, servicio, marcado_por, marcado_at')
      .single()

    if (error) {
      setAviso({
        tipo: 'error',
        texto:
          error.code === '23505'
            ? `❌ RECLAMO DUPLICADO — ${crm.nombre_completo || 'Pasajero'} ya reclamó ${servicio} hoy.`
            : 'No se pudo guardar el registro.'
      })
      return
    }

    setServiceLogs((prev) => [...prev, insertado])
    const tieneAlergia = crm.alergias && crm.alergias.toLowerCase() !== 'ninguna'
    setAviso({
      tipo: tieneAlergia ? 'alerta' : 'ok',
      texto: `✅ AUTORIZADO (${servicio}) — ${crm.nombre_completo || 'Pasajero'}`,
      detalles: [
        tieneAlergia ? `⚠️ ATENCIÓN COCINA / ALERGIA: ${crm.alergias}` : null,
        crm.rh ? `RH: ${crm.rh}` : null
      ].filter(Boolean)
    })
  }

  const procesarCodigoQr = useCallback(
    async (codigoCrudo) => {
      const codigo = String(codigoCrudo || '').trim().toLowerCase()
      if (!codigo) return

      const encontrado = pasajeros.find(
        (p) =>
          (p.clients_crm?.cedula || '').toLowerCase() === codigo ||
          String(p.id).toLowerCase() === codigo
      )

      if (!encontrado) {
        setAviso({
          tipo: 'error',
          texto: `❌ NO PERTENECE A ESTE VIAJE — Código "${codigoCrudo}" no encontrado.`
        })
        return
      }

      if (modoOperacion.categoria === 'BUS') {
        await toggleCheckIn(encontrado)
      } else {
        await registrarServicio(encontrado, modoOperacion.categoria, modoOperacion.servicio)
      }
    },
    [pasajeros, viajeId, modoOperacion, fechaOperacion, mapaLogs]
  )

  if (vistaEscaner) {
    return (
      <PantallaEscaner
        viajeActual={viajeActual}
        pasajeros={pasajeros}
        mapaLogs={mapaLogs}
        fechaOperacion={fechaOperacion}
        onCambiarFecha={setFechaOperacion}
        modoOperacion={modoOperacion}
        onCambiarModo={setModoOperacion}
        toursDisponibles={toursDisponibles}
        onProcesarCodigo={procesarCodigoQr}
        aviso={aviso}
        onVolver={() => {
          setAviso(null)
          setVistaEscaner(false)
        }}
      />
    )
  }

  return (
    <div className="w-full max-w-2xl mx-auto min-w-0 overflow-x-hidden space-y-5">
      {/* Volver + Selector de viaje */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={onVolver}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-xl text-base shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
          Volver al Menú
        </button>

        <select
          value={viajeId}
          onChange={(e) => setViajeId(e.target.value)}
          className="w-full sm:w-[320px] px-3.5 py-2.5 bg-white border-2 border-slate-300 rounded-xl font-bold text-sm text-[#0A1156] truncate"
        >
          {viajes.map((v) => (
            <option key={v.id} value={v.id}>
              {v.nombre} ({v.fecha_inicio})
            </option>
          ))}
        </select>
      </div>

      {cargando ? (
        <div className="bg-white rounded-2xl p-6 text-center text-slate-500 font-bold border-2 border-slate-200">
          Cargando viaje...
        </div>
      ) : (
        <>
          {/* Bloque 1: Tu Escáner Directo */}
          <div className="bg-white rounded-2xl border-2 border-slate-200 p-5 space-y-3">
            <div>
              <h2 className="text-lg font-extrabold text-[#0A1156]">Escáner del Encargado</h2>
              <p className="text-xs text-slate-500">
                Abre la cámara para controlar Bus, Comidas o Tours desde este celular.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setAviso(null)
                setVistaEscaner(true)
              }}
              className="w-full py-4 bg-[#4C1D95] hover:bg-purple-900 text-white font-extrabold rounded-2xl text-lg inline-flex items-center justify-center gap-2.5 shadow"
            >
              <Camera className="w-6 h-6" />
              Abrir Escáner
            </button>
          </div>

          {/* Bloque 2: Links Mágicos para Terceros */}
          <div className="bg-white rounded-2xl border-2 border-slate-200 p-5 space-y-4">
            <div>
              <h2 className="text-lg font-extrabold text-[#0A1156] flex items-center gap-2">
                <Link2 className="w-5 h-5 text-sky-600" />
                Links Mágicos para Terceros
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Toca un servicio para copiar su link ciego y enviarlo por WhatsApp (solo verán la cámara y el contador).
              </p>
            </div>

            {aviso && (
              <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{aviso.texto}</span>
              </div>
            )}

            <div className="space-y-3">
              {/* Bus */}
              <button
                type="button"
                disabled={generandoLink === 'BUS:BUS'}
                onClick={() => generarYCopiarLinkMagico('BUS', 'BUS')}
                className="w-full py-3 px-4 bg-[#0A1156] hover:bg-slate-900 text-white font-bold rounded-xl text-sm flex items-center justify-between"
              >
                <span className="inline-flex items-center gap-2">
                  <Bus className="w-4 h-4" />
                  Link Abordaje Bus
                </span>
                <Copy className="w-4 h-4" />
              </button>

              {/* Comidas */}
              <div className="grid grid-cols-2 gap-2">
                {SERVICIOS_COMIDA.map((comida) => (
                  <button
                    key={comida}
                    type="button"
                    disabled={generandoLink === `COMIDA:${comida}`}
                    onClick={() => generarYCopiarLinkMagico('COMIDA', comida)}
                    className="py-3 px-3.5 bg-purple-50 hover:bg-purple-100 border border-purple-200 text-[#4C1D95] font-extrabold rounded-xl text-xs flex items-center justify-between"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Utensils className="w-3.5 h-3.5" />
                      {comida}
                    </span>
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>

              {/* Tours */}
              {toursDisponibles.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {toursDisponibles.map((tour) => (
                    <button
                      key={tour}
                      type="button"
                      disabled={generandoLink === `TOUR:${tour}`}
                      onClick={() => generarYCopiarLinkMagico('TOUR', tour)}
                      className="py-2.5 px-3.5 bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 font-extrabold rounded-xl text-xs inline-flex items-center gap-1.5"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>{tour}</span>
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Resultado del último link generado */}
            {linkGenerado && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border-2 border-emerald-300 space-y-2">
                <div className="text-xs font-extrabold text-emerald-900">
                  ✅ Link listo ({linkGenerado.label}):
                </div>
                <input
                  type="text"
                  readOnly
                  value={linkGenerado.url}
                  className="w-full px-3 py-2 bg-white border rounded-xl text-xs font-mono"
                />
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Enlace de escaneo ASOATURS (${viajeActual?.nombre || ''} - ${linkGenerado.label}):\n${linkGenerado.url}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl text-sm inline-flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  Enviar Link por WhatsApp
                </a>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}