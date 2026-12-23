import { QRCodeSVG } from 'qrcode.react'
import QRCodeLib from 'qrcode'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import {
  ArrowLeft,
  Bus,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  DollarSign,
  Download,
  Hotel,
  KeyRound,
  MessageCircle,
  Printer,
  Save,
  Search,
  Share2,
  Users
} from 'lucide-react'

const SERVICIOS_COMIDA = ['DESAYUNO', 'REFRIGERIO', 'ALMUERZO', 'CENA']

const HORARIOS_DEFAULT = {
  DESAYUNO: { inicio: '07:00', fin: '09:30' },
  REFRIGERIO: { inicio: '10:00', fin: '11:30' },
  ALMUERZO: { inicio: '12:00', fin: '14:30' },
  CENA: { inicio: '18:30', fin: '20:30' }
}

function fechaColombiaIso() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date())
}

function normalizarTelefonoCo(raw) {
  const digits = String(raw || '').replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('57') && digits.length >= 12) return digits
  if (digits.length === 10) return `57${digits}`
  return digits
}

function extraerTelefonoEmergencia(contacto) {
  const match = String(contacto || '').match(/(\+?\d[\d\s-]{7,}\d)/)
  return match ? normalizarTelefonoCo(match[1]) : ''
}

function claveLocalStorage(viajeId) {
  return `asoaturs_wa_logs_${viajeId}`
}

async function generarPngEscarapela(pasajero, nombreViaje) {
  const crm = pasajero.clients_crm || {}
  const codigo = String(crm.cedula || pasajero.id)
  const qrDataUrl = await QRCodeLib.toDataURL(codigo, { width: 220, margin: 1 })

  const canvas = document.createElement('canvas')
  canvas.width = 720
  canvas.height = 380
  const ctx = canvas.getContext('2d')

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  ctx.fillStyle = '#0A1156'
  ctx.fillRect(0, 0, canvas.width, 64)

  ctx.fillStyle = '#FFFFFF'
  ctx.font = 'bold 24px sans-serif'
  ctx.fillText(`ASOATURS Pass - ${nombreViaje || 'Viaje'}`, 24, 41)

  ctx.fillStyle = '#0F172A'
  ctx.font = 'bold 30px sans-serif'
  ctx.fillText(String(crm.nombre_completo || 'Pasajero').slice(0, 34), 24, 122)

  ctx.fillStyle = '#334155'
  ctx.font = '22px sans-serif'
  ctx.fillText(`CC: ${crm.cedula || '-'}`, 24, 166)
  ctx.fillText(
    `Bus: ${pasajero.bus_asignado || 'Sin bus'}  |  Hab: ${pasajero.habitacion || 'Por asignar'}`,
    24,
    206
  )
  if (pasajero.grupo_familiar) {
    ctx.fillText(`Grupo familiar: ${pasajero.grupo_familiar}`, 24, 246)
  }
  ctx.fillStyle = '#92400E'
  ctx.font = 'bold 20px sans-serif'
  ctx.fillText(
    `RH: ${crm.rh || '-'}  |  Alergias: ${crm.alergias || 'Ninguna'}`,
    24,
    292
  )

  const img = new Image()
  img.src = qrDataUrl
  await new Promise((resolve, reject) => {
    img.onload = resolve
    img.onerror = reject
  })
  ctx.drawImage(img, 470, 96, 216, 216)

  ctx.fillStyle = '#64748B'
  ctx.font = '16px sans-serif'
  ctx.fillText(`Codigo: ${codigo}`, 470, 338)

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      const safeName = String(crm.nombre_completo || 'escarapela')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
      resolve({
        blob,
        file: blob ? new File([blob], `escarapela_${safeName}.png`, { type: 'image/png' }) : null
      })
    }, 'image/png')
  })
}

export default function ReportesYControl({ onVolver }) {
  const [pestana, setPestana] = useState('CONSUMOS')
  const [viajes, setViajes] = useState([])
  const [viajeId, setViajeId] = useState('')
  const [pasajeros, setPasajeros] = useState([])
  const [logs, setLogs] = useState([])
  const [cargando, setCargando] = useState(true)
  const [aviso, setAviso] = useState(null)

  // Pestaña 1: Consumos y Liquidación
  const [fechaFiltro, setFechaFiltro] = useState(fechaColombiaIso())
  const [verTodoElViaje, setVerTodoElViaje] = useState(false)
  const [servicioFiltro, setServicioFiltro] = useState('DESAYUNO')

  // Pestaña 2: Pasajeros, Saldos y Escarapelas
  const [busFiltro, setBusFiltro] = useState('TODOS')
  const [busqueda, setBusqueda] = useState('')
  const [enviosGrupo, setEnviosGrupo] = useState({})
  const [seleccionadosQr, setSeleccionadosQr] = useState([])
  const [pasajeroQr, setPasajeroQr] = useState(null)
  const [modalImpresion, setModalImpresion] = useState(false)
  const [modalWhatsApp, setModalWhatsApp] = useState(null)
  const [telefonoDestino, setTelefonoDestino] = useState('')
  const [mensajeWhatsApp, setMensajeWhatsApp] = useState('')
  const [confirmarReenvio, setConfirmarReenvio] = useState(false)
  const [generandoPng, setGenerandoPng] = useState(false)

  // Pestaña 3: Horarios y Permisos
  const [horarios, setHorarios] = useState(HORARIOS_DEFAULT)
  const [guardandoHorarios, setGuardandoHorarios] = useState(false)
  const [tokenActivo, setTokenActivo] = useState(null)
  const [generandoToken, setGenerandoToken] = useState(false)

  const cargarViajes = useCallback(async () => {
    setCargando(true)
    const { data } = await supabase
      .from('trips')
      .select('id, nombre, fecha_inicio, fecha_fin, horarios_servicios, excursiones_extras')
      .order('fecha_inicio', { ascending: false })

    if (data && data.length > 0) {
      setViajes(data)
      setViajeId((prev) => prev || data[0].id)
    }
    setCargando(false)
  }, [])

  useEffect(() => {
    cargarViajes()
  }, [cargarViajes])

  const viajeActual = useMemo(
    () => viajes.find((v) => v.id === viajeId) || null,
    [viajes, viajeId]
  )

  useEffect(() => {
    if (viajeActual?.horarios_servicios) {
      setHorarios({ ...HORARIOS_DEFAULT, ...viajeActual.horarios_servicios })
    } else {
      setHorarios(HORARIOS_DEFAULT)
    }
  }, [viajeActual])

  const cargarDatosViaje = useCallback(async () => {
    if (!viajeId) return

    let mapaLocal = {}
    try {
      mapaLocal = JSON.parse(localStorage.getItem(claveLocalStorage(viajeId)) || '{}')
    } catch (_) {
      mapaLocal = {}
    }

    const { data: paxData } = await supabase
      .from('trip_passengers')
      .select(`
        id,
        bus_asignado,
        grupo_familiar,
        habitacion,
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
          alergias,
          contacto_emergencia
        )
      `)
      .eq('trip_id', viajeId)

    setPasajeros(paxData || [])

    const { data: waLogs } = await supabase
      .from('whatsapp_group_logs')
      .select('grupo_familiar, telefono_destino, enviado_at')
      .eq('trip_id', viajeId)

    const mapaCombinado = { ...mapaLocal }
    if (waLogs) {
      waLogs.forEach((row) => {
        const key = String(row.grupo_familiar || '').toLowerCase()
        if (key) mapaCombinado[key] = row
      })
    }
    setEnviosGrupo(mapaCombinado)

    let query = supabase
      .from('trip_service_logs')
      .select('id, passenger_id, fecha, categoria, servicio, marcado_por, marcado_at')
      .eq('trip_id', viajeId)
      .order('marcado_at', { ascending: false })

    if (!verTodoElViaje && fechaFiltro) {
      query = query.eq('fecha', fechaFiltro)
    }

    const { data: logsData } = await query
    setLogs(logsData || [])
  }, [viajeId, fechaFiltro, verTodoElViaje])

  useEffect(() => {
    cargarDatosViaje()
    setSeleccionadosQr([])
    setTokenActivo(null)
  }, [cargarDatosViaje])

  // --- Cálculos Pestaña 1 (Consumos) ---
  const opcionesServicio = useMemo(() => {
    const tours = Array.isArray(viajeActual?.excursiones_extras)
      ? viajeActual.excursiones_extras.filter(Boolean)
      : []
    return [...SERVICIOS_COMIDA, ...tours]
  }, [viajeActual])

  const logsServicio = useMemo(
    () =>
      logs.filter(
        (l) => String(l.servicio).toUpperCase() === String(servicioFiltro).toUpperCase()
      ),
    [logs, servicioFiltro]
  )

  const mapaPasajeros = useMemo(() => {
    const m = {}
    pasajeros.forEach((p) => {
      m[p.id] = p
    })
    return m
  }, [pasajeros])

  const idsReclamaron = useMemo(
    () => new Set(logsServicio.map((l) => l.passenger_id)),
    [logsServicio]
  )

  const faltantesConsumo = useMemo(
    () => pasajeros.filter((p) => !idsReclamaron.has(p.id)),
    [pasajeros, idsReclamaron]
  )

  // --- Cálculos Pestaña 2 (Pasajeros y Saldos) ---
  const busesDisponibles = useMemo(() => {
    const set = new Set(pasajeros.map((p) => p.bus_asignado || 'Sin bus'))
    return ['TODOS', ...Array.from(set)]
  }, [pasajeros])

  const pasajerosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return pasajeros.filter((p) => {
      const busOk = busFiltro === 'TODOS' || (p.bus_asignado || 'Sin bus') === busFiltro
      if (!busOk) return false
      if (!q) return true
      const crm = p.clients_crm || {}
      return (
        (crm.nombre_completo || '').toLowerCase().includes(q) ||
        (crm.cedula || '').toLowerCase().includes(q) ||
        (p.habitacion || '').toLowerCase().includes(q) ||
        (p.grupo_familiar || '').toLowerCase().includes(q)
      )
    })
  }, [pasajeros, busFiltro, busqueda])

  const metricas = useMemo(() => {
    const total = pasajeros.length
    const abordaron = pasajeros.filter((p) => Boolean(p.check_in)).length
    const habitaciones = new Set(
      pasajeros.map((p) => (p.habitacion || '').trim()).filter(Boolean)
    ).size
    const saldoTotal = pasajeros.reduce(
      (acc, p) => acc + (p.saldo_pagado ? 0 : Number(p.saldo_pendiente || 0)),
      0
    )
    return { total, abordaron, habitaciones, saldoTotal }
  }, [pasajeros])

  const todosVisiblesSeleccionados =
    pasajerosFiltrados.length > 0 &&
    pasajerosFiltrados.every((p) => seleccionadosQr.includes(p.id))

  const pasajerosParaImprimir = useMemo(() => {
    if (seleccionadosQr.length > 0) {
      return pasajeros.filter((p) => seleccionadosQr.includes(p.id))
    }
    return pasajerosFiltrados
  }, [pasajeros, pasajerosFiltrados, seleccionadosQr])

  // --- Acciones Pestaña 2 (Saldos, WhatsApp, Escarapelas) ---
  const marcarSaldoPagado = async (pasajero) => {
    const pagado = !pasajero.saldo_pagado
    setPasajeros((prev) =>
      prev.map((p) =>
        p.id === pasajero.id
          ? { ...p, saldo_pagado: pagado, saldo_pendiente: pagado ? 0 : p.saldo_pendiente }
          : p
      )
    )

    const { error } = await supabase
      .from('trip_passengers')
      .update({
        saldo_pagado: pagado,
        saldo_pendiente: pagado ? 0 : pasajero.saldo_pendiente
      })
      .eq('id', pasajero.id)

    if (error) {
      setAviso({ tipo: 'error', texto: 'No se pudo actualizar el saldo.' })
      await cargarDatosViaje()
    }
  }

  const toggleSeleccionQr = (id) => {
    setSeleccionadosQr((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const abrirImpresionIndividual = (pasajero) => {
    setSeleccionadosQr([pasajero.id])
    setPasajeroQr(null)
    setModalImpresion(true)
  }

  const registrarEnvioGrupo = async (keyRegistro, tel) => {
    if (!viajeId || !keyRegistro) return
    const ahora = new Date().toISOString()
    const registro = {
      grupo_familiar: keyRegistro,
      telefono_destino: tel || null,
      enviado_at: ahora
    }

    setEnviosGrupo((prev) => {
      const siguiente = { ...prev, [keyRegistro]: registro }
      try {
        localStorage.setItem(claveLocalStorage(viajeId), JSON.stringify(siguiente))
      } catch (_) {}
      return siguiente
    })

    const { data: userData } = await supabase.auth.getUser()
    await supabase.from('whatsapp_group_logs').upsert(
      {
        trip_id: viajeId,
        grupo_familiar: keyRegistro,
        telefono_destino: tel || null,
        enviado_por: userData?.user?.email || null,
        enviado_at: ahora
      },
      { onConflict: 'trip_id,grupo_familiar' }
    )
  }

  const descargarEscarapelasPng = async (integrantes) => {
    setGenerandoPng(true)
    try {
      for (const pax of integrantes) {
        const { blob, file } = await generarPngEscarapela(pax, viajeActual?.nombre)
        if (!blob || !file) continue
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = file.name
        a.click()
        URL.revokeObjectURL(url)
      }
      setAviso({ tipo: 'ok', texto: `Se descargaron ${integrantes.length} escarapela(s) en PNG.` })
    } catch (_) {
      setAviso({ tipo: 'error', texto: 'No se pudo generar la imagen PNG.' })
    } finally {
      setGenerandoPng(false)
    }
  }

  const compartirEscarapelasNativo = async (integrantes) => {
    if (!navigator.share || !navigator.canShare) {
      await descargarEscarapelasPng(integrantes)
      return
    }
    setGenerandoPng(true)
    try {
      const files = []
      for (const pax of integrantes) {
        const { file } = await generarPngEscarapela(pax, viajeActual?.nombre)
        if (file) files.push(file)
      }
      if (files.length > 0 && navigator.canShare({ files })) {
        await navigator.share({
          files,
          title: `Escarapelas - ${viajeActual?.nombre || 'ASOATURS Pass'}`
        })
        if (modalWhatsApp) {
          await registrarEnvioGrupo(
            modalWhatsApp.keyRegistro,
            normalizarTelefonoCo(telefonoDestino)
          )
        }
        setAviso({ tipo: 'ok', texto: 'Escarapelas compartidas y envío registrado.' })
      } else {
        await descargarEscarapelasPng(integrantes)
      }
    } catch (err) {
      if (err?.name !== 'AbortError') await descargarEscarapelasPng(integrantes)
    } finally {
      setGenerandoPng(false)
    }
  }

  const abrirWhatsAppGrupo = (pasajeroBase) => {
    const grupo = (pasajeroBase.grupo_familiar || '').trim()
    const keyRegistro = grupo ? grupo.toLowerCase() : `pax:${pasajeroBase.id}`
    const integrantes = grupo
      ? pasajeros.filter((p) => (p.grupo_familiar || '').trim() === grupo)
      : [pasajeroBase]

    const responsable =
      integrantes.find((p) => normalizarTelefonoCo(p.clients_crm?.telefono)) || pasajeroBase

    const telSugerido =
      normalizarTelefonoCo(responsable.clients_crm?.telefono) ||
      extraerTelefonoEmergencia(responsable.clients_crm?.contacto_emergencia) ||
      ''

    const lineas = integrantes.map((p, idx) => {
      const crm = p.clients_crm || {}
      const codigo = String(crm.cedula || p.id)
      const extras = Array.isArray(p.excursiones_asignadas) ? p.excursiones_asignadas : []
      const extraTxt = extras.length > 0 ? ` | Extras: ${extras.join(', ')}` : ''
      return `${idx + 1}. ${crm.nombre_completo || 'Pasajero'} - Código QR: ${codigo} | ${
        p.bus_asignado || 'Sin bus'
      } | Hab: ${p.habitacion || 'Por asignar'}${extraTxt}`
    })

    const texto = [
      `ASOATURS Pass - ${viajeActual?.nombre || 'Viaje'}`,
      grupo ? `Grupo familiar: ${grupo}` : 'Pase de abordaje',
      'Pases del adulto responsable y acompañantes:',
      ...lineas
    ].join('\n')

    const logPrevio = enviosGrupo[keyRegistro] || null
    setModalWhatsApp({ base: pasajeroBase, grupo, keyRegistro, integrantes, logPrevio })
    setConfirmarReenvio(false)
    setTelefonoDestino(logPrevio?.telefono_destino || telSugerido)
    setMensajeWhatsApp(texto)
  }

  const enviarPorWhatsApp = async () => {
    if (!modalWhatsApp) return
    if (modalWhatsApp.logPrevio && !confirmarReenvio) {
      setAviso({
        tipo: 'error',
        texto: 'Este grupo ya fue enviado. Marca "Confirmar reenvío" para enviarlo de nuevo.'
      })
      return
    }
    const tel = normalizarTelefonoCo(telefonoDestino)
    await registrarEnvioGrupo(modalWhatsApp.keyRegistro, tel)
    const encoded = encodeURIComponent(mensajeWhatsApp)
    const url = tel ? `https://wa.me/${tel}?text=${encoded}` : `https://wa.me/?text=${encoded}`
    window.open(url, '_blank', 'noopener,noreferrer')
    setModalWhatsApp(null)
  }

  const copiarMensajeWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(mensajeWhatsApp)
      if (modalWhatsApp) {
        await registrarEnvioGrupo(modalWhatsApp.keyRegistro, normalizarTelefonoCo(telefonoDestino))
      }
      setAviso({ tipo: 'ok', texto: 'Mensaje copiado y envío registrado.' })
    } catch (_) {
      setAviso({ tipo: 'error', texto: 'No se pudo copiar el mensaje.' })
    }
  }

  // --- Acciones Pestaña 3 (Horarios y Token) ---
  const generarTokenPermiso = async () => {
    if (!viajeId) return
    setGenerandoToken(true)
    const codigo = String(Math.floor(100000 + Math.random() * 900000))
    const { data: userData } = await supabase.auth.getUser()

    const { error } = await supabase.from('override_tokens').insert({
      trip_id: viajeId,
      codigo,
      creado_por: userData?.user?.email || 'admin'
    })

    setGenerandoToken(false)
    if (error) {
      setAviso({ tipo: 'error', texto: 'No se pudo generar el código de permiso.' })
      return
    }
    setTokenActivo(codigo)
    try {
      await navigator.clipboard.writeText(codigo)
    } catch (_) {}
    setAviso({ tipo: 'ok', texto: 'Código generado (válido por 5 minutos para 1 solo uso).' })
  }

  const guardarHorarios = async () => {
    if (!viajeId) return
    setGuardandoHorarios(true)
    const { error } = await supabase
      .from('trips')
      .update({ horarios_servicios: horarios })
      .eq('id', viajeId)

    setGuardandoHorarios(false)
    if (error) {
      setAviso({ tipo: 'error', texto: 'No se pudieron guardar los horarios.' })
      return
    }
    setAviso({ tipo: 'ok', texto: 'Horarios actualizados en vivo para este viaje.' })
    await cargarViajes()
  }

  return (
    <div className="w-full max-w-5xl mx-auto min-w-0 overflow-x-hidden space-y-5">
      {/* Encabezado: Volver + Selector de Viaje */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 no-imprimir">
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
          className="w-full md:w-[360px] px-3.5 py-2.5 bg-white border-2 border-slate-300 rounded-xl font-bold text-sm text-[#0A1156] truncate"
        >
          {viajes.map((v) => (
            <option key={v.id} value={v.id}>
              {v.nombre} ({v.fecha_inicio})
            </option>
          ))}
        </select>
      </div>

      {/* Navegación clara de 3 pestañas */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 no-imprimir">
        <button
          type="button"
          onClick={() => {
            setAviso(null)
            setPestana('CONSUMOS')
          }}
          className={`py-3.5 px-4 rounded-2xl font-extrabold text-sm inline-flex items-center justify-center gap-2 border-2 transition ${
            pestana === 'CONSUMOS'
              ? 'bg-[#0A1156] text-white border-[#0A1156] shadow-sm'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <ClipboardList className="w-4 h-4 shrink-0" />
          1. Consumos y Liquidación
        </button>

        <button
          type="button"
          onClick={() => {
            setAviso(null)
            setPestana('PASAJEROS')
          }}
          className={`py-3.5 px-4 rounded-2xl font-extrabold text-sm inline-flex items-center justify-center gap-2 border-2 transition ${
            pestana === 'PASAJEROS'
              ? 'bg-[#0A1156] text-white border-[#0A1156] shadow-sm'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          2. Pasajeros y Saldos
        </button>

        <button
          type="button"
          onClick={() => {
            setAviso(null)
            setPestana('HORARIOS')
          }}
          className={`py-3.5 px-4 rounded-2xl font-extrabold text-sm inline-flex items-center justify-center gap-2 border-2 transition ${
            pestana === 'HORARIOS'
              ? 'bg-[#4C1D95] text-white border-[#4C1D95] shadow-sm'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Clock className="w-4 h-4 shrink-0" />
          3. Horarios y Permisos
        </button>
      </div>

      {aviso && (
        <div
          className={`px-4 py-3 rounded-xl font-bold text-sm flex items-center gap-2 no-imprimir ${
            aviso.tipo === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-800 border border-red-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{aviso.texto}</span>
        </div>
      )}

      {/* =======================================================
          PESTAÑA 1: CONSUMOS Y LIQUIDACIÓN
         ======================================================= */}
      {pestana === 'CONSUMOS' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border-2 border-slate-200 space-y-3 no-imprimir">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="date"
                  disabled={verTodoElViaje}
                  value={fechaFiltro}
                  onChange={(e) => setFechaFiltro(e.target.value)}
                  className="px-3 py-2 border-2 border-slate-300 rounded-xl text-sm font-bold text-[#0A1156] disabled:opacity-40"
                />
                <label className="inline-flex items-center gap-2 text-sm font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={verTodoElViaje}
                    onChange={(e) => setVerTodoElViaje(e.target.checked)}
                    className="w-4 h-4 accent-[#4C1D95]"
                  />
                  Ver todo el viaje
                </label>
              </div>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#0A1156] hover:bg-slate-900 text-white font-bold rounded-xl text-sm"
              >
                <Printer className="w-4 h-4" />
                Imprimir Acta / PDF
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
              {opcionesServicio.map((srv) => (
                <button
                  key={srv}
                  type="button"
                  onClick={() => setServicioFiltro(srv)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition ${
                    servicioFiltro === srv
                      ? 'bg-[#4C1D95] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {srv}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-emerald-50 border-2 border-emerald-300 rounded-2xl p-4 text-center">
              <div className="text-xs font-extrabold text-emerald-800 uppercase">
                🟢 Sí reclamaron ({servicioFiltro})
              </div>
              <div className="text-3xl font-black text-emerald-700 mt-1">
                {logsServicio.length}
              </div>
            </div>

            <div className="bg-red-50 border-2 border-red-300 rounded-2xl p-4 text-center">
              <div className="text-xs font-extrabold text-red-800 uppercase">
                🔴 No reclamaron
              </div>
              <div className="text-3xl font-black text-red-700 mt-1">
                {verTodoElViaje ? '-' : faltantesConsumo.length}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border-2 border-slate-200 p-4 space-y-2">
            <h3 className="font-extrabold text-[#0A1156] text-base">
              Entregas registradas — {servicioFiltro} ({verTodoElViaje ? 'Todo el viaje' : fechaFiltro})
            </h3>
            {logsServicio.length === 0 ? (
              <p className="text-sm text-slate-500 py-2">
                No hay registros de {servicioFiltro} en esta fecha.
              </p>
            ) : (
              <div className="divide-y text-sm">
                {logsServicio.map((log) => {
                  const pax = mapaPasajeros[log.passenger_id]
                  const crm = pax?.clients_crm || {}
                  return (
                    <div key={log.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900">
                          {crm.nombre_completo || 'Pasajero'}
                        </div>
                        <div className="text-xs text-slate-500">
                          CC {crm.cedula || '-'} · {log.fecha}
                          {log.marcado_por?.startsWith('TOKEN:') ? ' · 🔓 Con permiso' : ''}
                        </div>
                      </div>
                      <div className="text-xs font-bold text-emerald-700 shrink-0">
                        {new Date(log.marcado_at).toLocaleTimeString('es-CO', {
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {!verTodoElViaje && (
            <div className="bg-white rounded-2xl border-2 border-red-200 p-4 space-y-2">
              <h3 className="font-extrabold text-red-800 text-base">
                Quiénes no reclamaron ({faltantesConsumo.length})
              </h3>
              {faltantesConsumo.length === 0 ? (
                <p className="text-sm text-emerald-700 font-bold">¡Reclamaron todos!</p>
              ) : (
                <div className="divide-y text-sm">
                  {faltantesConsumo.map((p) => (
                    <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900">
                          {p.clients_crm?.nombre_completo}
                        </div>
                        <div className="text-xs text-slate-500">
                          CC {p.clients_crm?.cedula} · {p.bus_asignado || 'Sin bus'}
                        </div>
                      </div>
                      <span className="text-xs font-bold text-red-700">Pendiente</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* =======================================================
          PESTAÑA 2: PASAJEROS, SALDOS Y ESCARAPELAS
         ======================================================= */}
      {pestana === 'PASAJEROS' && (
        <div className="space-y-4">
          {/* Resumen ejecutivo */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-2xl border-2 border-slate-200">
              <div className="flex items-center gap-1.5 text-slate-500 text-xs font-bold">
                <Users className="w-4 h-4 text-[#4C1D95]" />
                A Bordo
              </div>
              <div className="text-2xl font-extrabold text-[#0A1156] mt-1">
                {metricas.abordaron} / {metricas.total}
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border-2 border-slate-200">
              <div className="flex items-center gap-1.5 text-slate-500 text-xs font-bold">
                <Bus className="w-4 h-4 text-[#0095C8]" />
                Faltan Bus
              </div>
              <div className="text-2xl font-extrabold text-amber-600 mt-1">
                {Math.max(0, metricas.total - metricas.abordaron)}
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border-2 border-slate-200">
              <div className="flex items-center gap-1.5 text-slate-500 text-xs font-bold">
                <Hotel className="w-4 h-4 text-emerald-600" />
                Habitaciones
              </div>
              <div className="text-2xl font-extrabold text-[#0A1156] mt-1">
                {metricas.habitaciones}
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border-2 border-slate-200">
              <div className="flex items-center gap-1.5 text-slate-500 text-xs font-bold">
                <DollarSign className="w-4 h-4 text-purple-700" />
                Por Cobrar
              </div>
              <div className="text-xl font-extrabold text-[#4C1D95] mt-1 truncate">
                ${metricas.saldoTotal.toLocaleString('es-CO')}
              </div>
            </div>
          </div>

          {/* Buscador + Filtros + Impresión */}
          <div className="bg-white p-4 rounded-2xl border-2 border-slate-200 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por nombre, cédula, habitación o familia..."
                className="w-full pl-9 pr-3 py-2 border-2 border-slate-200 rounded-xl text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {busesDisponibles.map((bus) => (
                  <button
                    key={bus}
                    type="button"
                    onClick={() => setBusFiltro(bus)}
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      busFiltro === bus
                        ? 'bg-[#0A1156] text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {bus}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (todosVisiblesSeleccionados) setSeleccionadosQr([])
                    else setSeleccionadosQr(pasajerosFiltrados.map((p) => p.id))
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-200 text-slate-800"
                >
                  {todosVisiblesSeleccionados ? 'Limpiar selección' : 'Seleccionar todos'}
                </button>
                <button
                  type="button"
                  disabled={pasajerosParaImprimir.length === 0}
                  onClick={() => setModalImpresion(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#0A1156] disabled:opacity-50 text-white"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Imprimir Escarapelas ({pasajerosParaImprimir.length})
                </button>
              </div>
            </div>
          </div>

          {/* Tabla ordenada de pasajeros */}
          <div className="bg-white rounded-2xl border-2 border-slate-200 overflow-hidden">
            {cargando ? (
              <p className="p-6 text-slate-500">Cargando pasajeros...</p>
            ) : pasajerosFiltrados.length === 0 ? (
              <p className="p-6 text-slate-500">No hay pasajeros que coincidan con el filtro.</p>
            ) : (
              <div className="overflow-x-auto w-full">
                <table className="w-full text-left text-sm min-w-[680px]">
                  <thead className="bg-slate-100 text-[#0A1156]">
                    <tr>
                      <th className="p-3 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={todosVisiblesSeleccionados}
                          onChange={() => {
                            if (todosVisiblesSeleccionados) setSeleccionadosQr([])
                            else setSeleccionadosQr(pasajerosFiltrados.map((p) => p.id))
                          }}
                          className="w-4 h-4 accent-[#4C1D95]"
                        />
                      </th>
                      <th className="p-3">Pasajero</th>
                      <th className="p-3">Bus / Habitación</th>
                      <th className="p-3">Médico</th>
                      <th className="p-3">Saldo</th>
                      <th className="p-3 text-center">Escarapela / WA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {pasajerosFiltrados.map((p) => {
                      const crm = p.clients_crm || {}
                      const grupo = (p.grupo_familiar || '').trim()
                      const keyRegistro = grupo ? grupo.toLowerCase() : `pax:${p.id}`
                      const logEnvio = enviosGrupo[keyRegistro]

                      return (
                        <tr key={p.id} className={p.check_in ? 'bg-emerald-50/30' : ''}>
                          <td className="p-3 text-center">
                            <input
                              type="checkbox"
                              checked={seleccionadosQr.includes(p.id)}
                              onChange={() => toggleSeleccionQr(p.id)}
                              className="w-4 h-4 accent-[#4C1D95]"
                            />
                          </td>
                          <td className="p-3">
                            <div className="font-bold text-slate-900">{crm.nombre_completo}</div>
                            <div className="text-xs text-slate-500">
                              CC {crm.cedula}
                              {grupo ? ` · Familia ${grupo}` : ''}
                            </div>
                          </td>
                          <td className="p-3">
                            <div className="font-semibold">{p.bus_asignado || 'Sin bus'}</div>
                            <div className="text-xs text-slate-500">
                              Hab: {p.habitacion || 'Por asignar'}
                            </div>
                          </td>
                          <td className="p-3 text-xs">
                            <div>RH: {crm.rh || '-'}</div>
                            <div
                              className={
                                crm.alergias && crm.alergias.toLowerCase() !== 'ninguna'
                                  ? 'text-red-700 font-extrabold'
                                  : 'text-slate-500'
                              }
                            >
                              Alergias: {crm.alergias || 'Ninguna'}
                            </div>
                          </td>
                          <td className="p-3">
                            <button
                              type="button"
                              onClick={() => marcarSaldoPagado(p)}
                              className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap ${
                                p.saldo_pagado
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {p.saldo_pagado
                                ? 'Al día'
                                : `Debe $${Number(p.saldo_pendiente || 0).toLocaleString('es-CO')}`}
                            </button>
                          </td>
                          <td className="p-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPasajeroQr(p)}
                                className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-purple-100 text-[#4C1D95]"
                              >
                                Ver QR
                              </button>
                              <button
                                type="button"
                                onClick={() => abrirWhatsAppGrupo(p)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold ${
                                  logEnvio
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                {logEnvio ? 'Enviado' : 'WA'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =======================================================
          PESTAÑA 3: HORARIOS Y CÓDIGOS DE PERMISO
         ======================================================= */}
      {pestana === 'HORARIOS' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border-2 border-purple-200 p-5 space-y-4">
            <div>
              <h3 className="text-lg font-extrabold text-[#0A1156] flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#4C1D95]" />
                Código de Permiso (Fuera de horario)
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Si un pasajero llega tarde a comer y la cocina te llama, genera este código de 6 dígitos. Sirve para <strong>1 solo plato</strong> y vence en 5 minutos.
              </p>
            </div>

            <button
              type="button"
              disabled={generandoToken}
              onClick={generarTokenPermiso}
              className="w-full py-3.5 bg-[#4C1D95] hover:bg-purple-900 disabled:opacity-50 text-white font-extrabold rounded-xl text-base"
            >
              {generandoToken ? 'Generando...' : 'Generar Código de 6 Dígitos'}
            </button>

            {tokenActivo && (
              <div className="bg-purple-50 border-2 border-purple-300 rounded-2xl p-4 text-center space-y-2">
                <div className="text-xs font-bold text-purple-800 uppercase">
                  Dicta este código a la cocina:
                </div>
                <div className="text-4xl font-black tracking-[0.25em] text-[#0A1156]">
                  {tokenActivo}
                </div>
                <button
                  type="button"
                  onClick={() => navigator.clipboard.writeText(tokenActivo)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border rounded-xl text-xs font-bold text-[#4C1D95]"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copiar código
                </button>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border-2 border-slate-200 p-5 space-y-4">
            <div>
              <h3 className="text-lg font-extrabold text-[#0A1156]">
                Horarios de Alimentación de este Viaje
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Si el bus se retrasa, ajusta la hora aquí y el escáner de la cocina se actualiza al instante.
              </p>
            </div>

            <div className="space-y-3">
              {SERVICIOS_COMIDA.map((comida) => (
                <div
                  key={comida}
                  className="grid grid-cols-1 sm:grid-cols-3 items-center gap-2 p-3 bg-slate-50 rounded-xl border"
                >
                  <div className="font-extrabold text-sm text-[#0A1156]">{comida}</div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-500">Desde:</span>
                    <input
                      type="time"
                      value={horarios[comida]?.inicio || ''}
                      onChange={(e) =>
                        setHorarios((prev) => ({
                          ...prev,
                          [comida]: { ...prev[comida], inicio: e.target.value }
                        }))
                      }
                      className="flex-1 px-2.5 py-1.5 bg-white border rounded-lg text-sm font-bold"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-500">Hasta:</span>
                    <input
                      type="time"
                      value={horarios[comida]?.fin || ''}
                      onChange={(e) =>
                        setHorarios((prev) => ({
                          ...prev,
                          [comida]: { ...prev[comida], fin: e.target.value }
                        }))
                      }
                      className="flex-1 px-2.5 py-1.5 bg-white border rounded-lg text-sm font-bold"
                    />
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              disabled={guardandoHorarios}
              onClick={guardarHorarios}
              className="w-full py-3 bg-[#0A1156] hover:bg-slate-900 disabled:opacity-50 text-white font-extrabold rounded-xl inline-flex items-center justify-center gap-2"
            >
              <Save className="w-5 h-5" />
              {guardandoHorarios ? 'Guardando...' : 'Guardar Horarios'}
            </button>
          </div>
        </div>
      )}

      {/* Modal QR individual */}
      {pasajeroQr && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full text-center space-y-4 shadow-xl">
            <h3 className="text-xl font-extrabold text-[#0A1156]">
              {pasajeroQr.clients_crm?.nombre_completo}
            </h3>
            <p className="text-sm text-slate-500">
              CC {pasajeroQr.clients_crm?.cedula} · {pasajeroQr.bus_asignado || 'Sin bus'}
            </p>
            <div className="flex justify-center p-4 bg-white border-2 border-slate-200 rounded-2xl">
              <QRCodeSVG
                value={String(pasajeroQr.clients_crm?.cedula || pasajeroQr.id)}
                size={210}
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => abrirImpresionIndividual(pasajeroQr)}
                className="flex-1 py-2.5 bg-[#4C1D95] text-white font-bold rounded-xl"
              >
                Imprimir
              </button>
              <button
                type="button"
                onClick={() => {
                  const actual = pasajeroQr
                  setPasajeroQr(null)
                  abrirWhatsAppGrupo(actual)
                }}
                className="flex-1 py-2.5 bg-emerald-600 text-white font-bold rounded-xl"
              >
                Enviar WA
              </button>
            </div>
            <button
              type="button"
              onClick={() => setPasajeroQr(null)}
              className="w-full py-2 bg-[#0A1156] text-white font-bold rounded-xl"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}

      {/* Modal WhatsApp */}
      {modalWhatsApp && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl p-5 max-w-lg w-full max-h-[90vh] overflow-y-auto space-y-4 shadow-xl">
            <h3 className="text-xl font-extrabold text-[#0A1156]">Enviar pases por WhatsApp</h3>
            {modalWhatsApp.logPrevio && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                <div className="font-bold">
                  Enviado: {new Date(modalWhatsApp.logPrevio.enviado_at).toLocaleString('es-CO')}
                </div>
                <label className="inline-flex items-center gap-2 font-extrabold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmarReenvio}
                    onChange={(e) => setConfirmarReenvio(e.target.checked)}
                    className="w-4 h-4 accent-amber-700"
                  />
                  Confirmar reenvío
                </label>
              </div>
            )}
            <input
              type="text"
              value={telefonoDestino}
              onChange={(e) => setTelefonoDestino(e.target.value)}
              placeholder="573001234567"
              className="w-full px-3.5 py-2 border-2 border-slate-300 rounded-xl text-sm font-semibold"
            />
            <textarea
              rows={5}
              value={mensajeWhatsApp}
              onChange={(e) => setMensajeWhatsApp(e.target.value)}
              className="w-full px-3.5 py-2 border-2 border-slate-300 rounded-xl text-xs"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={generandoPng}
                onClick={() => compartirEscarapelasNativo(modalWhatsApp.integrantes)}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 bg-[#4C1D95] text-white font-bold rounded-xl text-sm"
              >
                <Share2 className="w-4 h-4" />
                {generandoPng ? 'Preparando...' : 'Compartir PNG'}
              </button>
              <button
                type="button"
                disabled={generandoPng}
                onClick={() => descargarEscarapelasPng(modalWhatsApp.integrantes)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-sky-600 text-white font-bold rounded-xl text-sm"
              >
                <Download className="w-4 h-4" />
                PNG
              </button>
              <button
                type="button"
                onClick={enviarPorWhatsApp}
                disabled={Boolean(modalWhatsApp.logPrevio) && !confirmarReenvio}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 disabled:opacity-50 text-white font-bold rounded-xl text-sm"
              >
                <MessageCircle className="w-4 h-4" />
                WA
              </button>
              <button
                type="button"
                onClick={copiarMensajeWhatsApp}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-200 text-slate-800 font-bold rounded-xl text-sm"
              >
                <Copy className="w-4 h-4" />
                Copiar
              </button>
              <button
                type="button"
                onClick={() => setModalWhatsApp(null)}
                className="px-3.5 py-2.5 bg-[#0A1156] text-white font-bold rounded-xl text-sm"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Impresión PDF */}
      {modalImpresion && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50 modal-impresion-escarapelas">
          <div className="bg-white rounded-2xl p-6 max-w-5xl w-full max-h-[92vh] overflow-y-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3 no-imprimir">
              <h3 className="text-xl font-extrabold text-[#0A1156]">
                Escarapelas ({pasajerosParaImprimir.length})
              </h3>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-[#4C1D95] text-white font-bold rounded-xl"
                >
                  Imprimir / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setModalImpresion(false)}
                  className="px-4 py-2 bg-slate-200 text-slate-800 font-bold rounded-xl"
                >
                  Cerrar
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 grilla-escarapelas">
              {pasajerosParaImprimir.map((p) => {
                const crm = p.clients_crm || {}
                const codigo = String(crm.cedula || p.id)
                return (
                  <div
                    key={p.id}
                    className="border-2 border-dashed border-slate-400 rounded-xl p-3 flex items-center justify-between gap-3 escarapela-item"
                  >
                    <div className="space-y-0.5 text-xs min-w-0">
                      <div className="font-extrabold text-[#0A1156] uppercase">
                        ASOATURS · {viajeActual?.nombre || 'Viaje'}
                      </div>
                      <div className="font-bold text-slate-900 truncate">
                        {crm.nombre_completo}
                      </div>
                      <div className="text-slate-600">CC {crm.cedula || '-'}</div>
                      <div className="text-slate-600">
                        {p.bus_asignado || 'Sin bus'} · Hab {p.habitacion || '-'}
                      </div>
                      <div className="text-[11px] text-amber-800 font-semibold">
                        RH {crm.rh || '-'} · {crm.alergias || 'Sin alergias'}
                      </div>
                    </div>
                    <div className="shrink-0 bg-white p-1.5 border rounded-lg">
                      <QRCodeSVG value={codigo} size={84} />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}