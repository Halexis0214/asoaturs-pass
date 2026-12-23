import { QRCodeSVG } from 'qrcode.react'
import QRCodeLib from 'qrcode'
import { useEffect, useState, useCallback, useMemo } from 'react'
import { supabase } from '../lib/supabase'
import EscanerQrCamara from './EscanerQrCamara'
import {
  AlertTriangle,
  ArrowLeft,
  Bus,
  CheckCircle2,
  Compass,
  Copy,
  DollarSign,
  Download,
  Hotel,
  MessageCircle,
  Printer,
  QrCode,
  Search,
  Share2,
  Users,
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

function extraerTelefonoEmergencia(contacto) {
  const match = String(contacto || '').match(/(\+?\d[\d\s-]{7,}\d)/)
  return match ? normalizarTelefonoCo(match[1]) : ''
}

function claveLocalStorage(viajeId) {
  return `asoaturs_wa_logs_${viajeId}`
}

function claveServicio(categoria, servicio, passengerId) {
  return `${categoria}:${String(servicio).toUpperCase()}:${passengerId}`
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

export default function ViajesDeHoy({ onVolver }) {
  const hoyIso = new Date().toISOString().slice(0, 10)

  const [viajes, setViajes] = useState([])
  const [viajeId, setViajeId] = useState('')
  const [pasajeros, setPasajeros] = useState([])
  const [enviosGrupo, setEnviosGrupo] = useState({})
  const [serviceLogs, setServiceLogs] = useState([])
  const [fechaOperacion, setFechaOperacion] = useState(hoyIso)
  const [modoOperacion, setModoOperacion] = useState({ categoria: 'BUS', servicio: 'BUS' })
  const [soloFaltantes, setSoloFaltantes] = useState(false)

  const [busFiltro, setBusFiltro] = useState('TODOS')
  const [busqueda, setBusqueda] = useState('')
  const [qrInput, setQrInput] = useState('')
  const [camaraActiva, setCamaraActiva] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [aviso, setAviso] = useState(null)
  const [pasajeroQr, setPasajeroQr] = useState(null)
  const [seleccionadosQr, setSeleccionadosQr] = useState([])
  const [modalImpresion, setModalImpresion] = useState(false)
  const [modalWhatsApp, setModalWhatsApp] = useState(null)
  const [telefonoDestino, setTelefonoDestino] = useState('')
  const [mensajeWhatsApp, setMensajeWhatsApp] = useState('')
  const [confirmarReenvio, setConfirmarReenvio] = useState(false)
  const [generandoPng, setGenerandoPng] = useState(false)

  const cargarViajes = useCallback(async () => {
    setCargando(true)
    const { data, error } = await supabase
      .from('trips')
      .select('id, nombre, fecha_inicio, fecha_fin, control_saldos, excursiones_extras')
      .order('fecha_inicio', { ascending: false })

    if (!error && data) {
      setViajes(data)
      const deHoy = data.find((v) => v.fecha_inicio <= hoyIso && v.fecha_fin >= hoyIso)
      const inicial = deHoy?.id || data[0]?.id || ''
      setViajeId((prev) => prev || inicial)
    }
    setCargando(false)
  }, [hoyIso])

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

    if (!error && data) {
      setServiceLogs(data)
    }
  }, [])

  const cargarPasajeros = useCallback(async (id) => {
    if (!id) {
      setPasajeros([])
      setEnviosGrupo({})
      return
    }

    let mapaLocal = {}
    try {
      mapaLocal = JSON.parse(localStorage.getItem(claveLocalStorage(id)) || '{}')
    } catch (_) {
      mapaLocal = {}
    }

    const { data, error } = await supabase
      .from('trip_passengers')
      .select(
        `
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
      `
      )
      .eq('trip_id', id)

    if (!error && data) {
      setPasajeros(data)
    }

    const { data: logs, error: logsError } = await supabase
      .from('whatsapp_group_logs')
      .select('grupo_familiar, telefono_destino, enviado_at')
      .eq('trip_id', id)

    const mapaCombinado = { ...mapaLocal }
    if (!logsError && logs) {
      logs.forEach((row) => {
        const key = String(row.grupo_familiar || '').toLowerCase()
        if (key) mapaCombinado[key] = row
      })
    }
    setEnviosGrupo(mapaCombinado)
  }, [])

  useEffect(() => {
    cargarViajes()
  }, [cargarViajes])

  useEffect(() => {
    cargarPasajeros(viajeId)
    setSeleccionadosQr([])
    setModoOperacion({ categoria: 'BUS', servicio: 'BUS' })
    setSoloFaltantes(false)
  }, [viajeId, cargarPasajeros])

  useEffect(() => {
    cargarServiceLogs(viajeId, fechaOperacion)
  }, [viajeId, fechaOperacion, cargarServiceLogs])

  const viajeActual = useMemo(
    () => viajes.find((v) => v.id === viajeId) || null,
    [viajes, viajeId]
  )

  const busesDisponibles = useMemo(() => {
    const set = new Set(pasajeros.map((p) => p.bus_asignado || 'Sin bus'))
    return ['TODOS', ...Array.from(set)]
  }, [pasajeros])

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

  const logsPorPasajero = useMemo(() => {
    const mapa = {}
    serviceLogs.forEach((log) => {
      if (!mapa[log.passenger_id]) mapa[log.passenger_id] = []
      mapa[log.passenger_id].push(log)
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

  const estaCumplidoModo = useCallback(
    (pasajero) => {
      if (modoOperacion.categoria === 'BUS') {
        return Boolean(pasajero.check_in)
      }
      return Boolean(
        mapaLogs[claveServicio(modoOperacion.categoria, modoOperacion.servicio, pasajero.id)]
      )
    },
    [modoOperacion, mapaLogs]
  )

  const pasajerosElegiblesModo = useMemo(() => {
    if (modoOperacion.categoria === 'TOUR') {
      return pasajeros.filter((p) => pasajeroTieneTour(p, modoOperacion.servicio))
    }
    return pasajeros
  }, [pasajeros, modoOperacion])

  const conteoModo = useMemo(() => {
    const total = pasajerosElegiblesModo.length
    const listos = pasajerosElegiblesModo.filter((p) => estaCumplidoModo(p)).length
    return {
      total,
      listos,
      faltantes: Math.max(0, total - listos)
    }
  }, [pasajerosElegiblesModo, estaCumplidoModo])

  const pasajerosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return pasajeros.filter((p) => {
      const busOk = busFiltro === 'TODOS' || (p.bus_asignado || 'Sin bus') === busFiltro
      if (!busOk) return false
      if (modoOperacion.categoria === 'TOUR' && !pasajeroTieneTour(p, modoOperacion.servicio)) {
        return false
      }
      if (soloFaltantes && estaCumplidoModo(p)) {
        return false
      }
      if (!q) return true
      const nombre = (p.clients_crm?.nombre_completo || '').toLowerCase()
      const cedula = (p.clients_crm?.cedula || '').toLowerCase()
      const hab = (p.habitacion || '').toLowerCase()
      const grupo = (p.grupo_familiar || '').toLowerCase()
      return (
        nombre.includes(q) ||
        cedula.includes(q) ||
        hab.includes(q) ||
        grupo.includes(q)
      )
    })
  }, [pasajeros, busFiltro, busqueda, modoOperacion, soloFaltantes, estaCumplidoModo])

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

  const toggleCheckIn = async (pasajero, forzarEstado = null) => {
    const nuevoEstado = forzarEstado !== null ? forzarEstado : !pasajero.check_in
    setPasajeros((prev) =>
      prev.map((p) => (p.id === pasajero.id ? { ...p, check_in: nuevoEstado } : p))
    )

    const { error } = await supabase
      .from('trip_passengers')
      .update({ check_in: nuevoEstado })
      .eq('id', pasajero.id)

    if (error) {
      setAviso({ tipo: 'error', texto: 'No se pudo actualizar el check-in. Intenta de nuevo.' })
      await cargarPasajeros(viajeId)
      return
    }

    const crm = pasajero.clients_crm || {}
    const debeSaldo = !pasajero.saldo_pagado && Number(pasajero.saldo_pendiente || 0) > 0
    const detalleSaldo = debeSaldo
      ? `⚠️ SALDO PENDIENTE: $${Number(pasajero.saldo_pendiente).toLocaleString('es-CO')}`
      : null
    const detalleAlergia =
      crm.alergias && crm.alergias.toLowerCase() !== 'ninguna'
        ? `⚠️ ALERGIA: ${crm.alergias} (RH ${crm.rh || '-'})`
        : null

    setAviso({
      tipo: debeSaldo ? 'alerta' : 'ok',
      texto: `${crm.nombre_completo || 'Pasajero'} marcado como ${
        nuevoEstado ? 'A BORDO' : 'PENDIENTE'
      }.`,
      detalles: [detalleSaldo, detalleAlergia].filter(Boolean)
    })
  }

  const toggleServicioPasajero = async (pasajero, categoria, servicio, desdeEscaner = false) => {
    const crm = pasajero.clients_crm || {}
    const key = claveServicio(categoria, servicio, pasajero.id)
    const existente = mapaLogs[key]

    if (categoria === 'TOUR' && !pasajeroTieneTour(pasajero, servicio)) {
      setAviso({
        tipo: 'error',
        texto: `❌ SERVICIO NO INCLUIDO — ${crm.nombre_completo || 'Pasajero'} no tiene asignado "${servicio}".`
      })
      return
    }

    if (existente) {
      if (desdeEscaner) {
        const hora = new Date(existente.marcado_at).toLocaleTimeString('es-CO', {
          hour: '2-digit',
          minute: '2-digit'
        })
        setAviso({
          tipo: 'error',
          texto: `❌ RECLAMO DUPLICADO — ${crm.nombre_completo || 'Pasajero'} ya reclamo ${servicio} hoy a las ${hora}.`
        })
        return
      }

      const { error } = await supabase
        .from('trip_service_logs')
        .delete()
        .eq('id', existente.id)

      if (error) {
        setAviso({ tipo: 'error', texto: 'No se pudo deshacer el registro. Intenta de nuevo.' })
        return
      }

      setServiceLogs((prev) => prev.filter((item) => item.id !== existente.id))
      setAviso({
        tipo: 'ok',
        texto: `Se quito el registro de ${servicio} para ${crm.nombre_completo || 'Pasajero'}.`
      })
      return
    }

    const { data: userData } = await supabase.auth.getUser()
    const marcadoPor = userData?.user?.email || null

    const { data: insertado, error } = await supabase
      .from('trip_service_logs')
      .insert({
        trip_id: viajeId,
        passenger_id: pasajero.id,
        fecha: fechaOperacion,
        categoria,
        servicio: String(servicio).toUpperCase(),
        marcado_por: marcadoPor
      })
      .select('id, passenger_id, fecha, categoria, servicio, marcado_por, marcado_at')
      .single()

    if (error) {
      if (error.code === '23505') {
        setAviso({
          tipo: 'error',
          texto: `❌ RECLAMO DUPLICADO — ${crm.nombre_completo || 'Pasajero'} ya reclamo ${servicio} hoy.`
        })
        await cargarServiceLogs(viajeId, fechaOperacion)
        return
      }
      setAviso({ tipo: 'error', texto: 'No se pudo guardar el registro en Supabase.' })
      return
    }

    setServiceLogs((prev) => [...prev, insertado])

    const tieneAlergia = crm.alergias && crm.alergias.toLowerCase() !== 'ninguna'
    setAviso({
      tipo: tieneAlergia ? 'alerta' : 'ok',
      texto: `✅ AUTORIZADO (${servicio}) — ${crm.nombre_completo || 'Pasajero'}`,
      detalles: [
        tieneAlergia ? `⚠️ ATENCION COCINA / ALERGIA: ${crm.alergias}` : null,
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
          texto: `❌ NO PERTENECE A ESTE VIAJE — No se encontro pasajero con codigo "${codigoCrudo}".`
        })
        return
      }

      if (modoOperacion.categoria === 'BUS') {
        await toggleCheckIn(encontrado, true)
      } else {
        await toggleServicioPasajero(
          encontrado,
          modoOperacion.categoria,
          modoOperacion.servicio,
          true
        )
      }
      setQrInput('')
    },
    [pasajeros, viajeId, modoOperacion, fechaOperacion, mapaLogs]
  )

  const procesarQr = async (e) => {
    e.preventDefault()
    await procesarCodigoQr(qrInput)
  }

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
      setAviso({ tipo: 'error', texto: 'No se pudo actualizar el saldo. Intenta de nuevo.' })
      await cargarPasajeros(viajeId)
    }
  }

  const toggleSeleccionQr = (id) => {
    setSeleccionadosQr((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const todosVisiblesSeleccionados =
    pasajerosFiltrados.length > 0 &&
    pasajerosFiltrados.every((p) => seleccionadosQr.includes(p.id))

  const pasajerosParaImprimir = useMemo(() => {
    if (seleccionadosQr.length > 0) {
      return pasajeros.filter((p) => seleccionadosQr.includes(p.id))
    }
    return pasajerosFiltrados
  }, [pasajeros, pasajerosFiltrados, seleccionadosQr])

  const abrirImpresionIndividual = (pasajero) => {
    setSeleccionadosQr([pasajero.id])
    setPasajeroQr(null)
    setModalImpresion(true)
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
      setAviso({
        tipo: 'ok',
        texto: `Se descargaron ${integrantes.length} escarapela(s) en PNG para adjuntar en WhatsApp.`
      })
    } catch (_) {
      setAviso({ tipo: 'error', texto: 'No se pudo generar la imagen PNG de la escarapela.' })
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
        setAviso({ tipo: 'ok', texto: 'Escarapelas compartidas y envio registrado.' })
      } else {
        await descargarEscarapelasPng(integrantes)
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        await descargarEscarapelasPng(integrantes)
      }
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
      const extras = Array.isArray(p.excursiones_asignadas)
        ? p.excursiones_asignadas
        : []
      const extraTxt = extras.length > 0 ? ` | Extras: ${extras.join(', ')}` : ''
      return `${idx + 1}. ${crm.nombre_completo || 'Pasajero'} - Codigo QR: ${codigo} | ${
        p.bus_asignado || 'Sin bus'
      } | Hab: ${p.habitacion || 'Por asignar'}${extraTxt}`
    })

    const texto = [
      `ASOATURS Pass - ${viajeActual?.nombre || 'Viaje'}`,
      grupo ? `Grupo familiar: ${grupo}` : 'Pase de abordaje',
      'Pases del adulto responsable y acompanantes/menores:',
      ...lineas,
      'Adjunta las imagenes PNG descargadas si quieres enviar el QR grafico.'
    ].join('\n')

    const logPrevio = enviosGrupo[keyRegistro] || null

    setModalWhatsApp({
      base: pasajeroBase,
      grupo,
      keyRegistro,
      integrantes,
      logPrevio
    })
    setConfirmarReenvio(false)
    setTelefonoDestino(logPrevio?.telefono_destino || telSugerido)
    setMensajeWhatsApp(texto)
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
    const enviadoPor = userData?.user?.email || null

    const { error } = await supabase.from('whatsapp_group_logs').upsert(
      {
        trip_id: viajeId,
        grupo_familiar: keyRegistro,
        telefono_destino: tel || null,
        enviado_por: enviadoPor,
        enviado_at: ahora
      },
      { onConflict: 'trip_id,grupo_familiar' }
    )

    if (error) {
      setAviso({
        tipo: 'error',
        texto:
          'Se marco WA Enviado en este equipo, pero fallo el guardado en la nube. Revisa la tabla whatsapp_group_logs.'
      })
    }
  }

  const enviarPorWhatsApp = async () => {
    if (!modalWhatsApp) return
    if (modalWhatsApp.logPrevio && !confirmarReenvio) {
      setAviso({
        tipo: 'error',
        texto: 'Este grupo ya fue enviado. Marca "Confirmar reenvio" para mandarlo de nuevo.'
      })
      return
    }

    const tel = normalizarTelefonoCo(telefonoDestino)
    await registrarEnvioGrupo(modalWhatsApp.keyRegistro, tel)

    const encoded = encodeURIComponent(mensajeWhatsApp)
    const url = tel
      ? `https://wa.me/${tel}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`
    window.open(url, '_blank', 'noopener,noreferrer')
    setModalWhatsApp(null)
    setAviso({
      tipo: 'ok',
      texto: modalWhatsApp.grupo
        ? `Envio registrado para el grupo "${modalWhatsApp.grupo}".`
        : 'Envio registrado para el pasajero.'
    })
  }

  const copiarMensajeWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(mensajeWhatsApp)
      if (modalWhatsApp) {
        await registrarEnvioGrupo(modalWhatsApp.keyRegistro, normalizarTelefonoCo(telefonoDestino))
      }
      setAviso({ tipo: 'ok', texto: 'Mensaje copiado y envio registrado.' })
    } catch (_) {
      setAviso({ tipo: 'error', texto: 'No se pudo copiar el mensaje.' })
    }
  }

  const etiquetaModoActivo =
    modoOperacion.categoria === 'BUS'
      ? 'Abordaje Bus'
      : modoOperacion.categoria === 'COMIDA'
      ? `Comida: ${modoOperacion.servicio}`
      : `Tour: ${modoOperacion.servicio}`

  return (
    <div className="w-full max-w-full min-w-0 overflow-x-hidden space-y-5">
      {/* Encabezado: Volver + Selector de Viaje */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 min-w-0">
        <button
          type="button"
          onClick={onVolver}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-xl text-base sm:text-lg transition shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
          Volver al Menu Principal
        </button>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full md:w-auto min-w-0">
          <label htmlFor="select-viaje" className="text-sm font-bold text-slate-600 shrink-0">
            Viaje:
          </label>
          <select
            id="select-viaje"
            value={viajeId}
            onChange={(e) => setViajeId(e.target.value)}
            className="block w-full md:w-[340px] max-w-full min-w-0 truncate px-3.5 py-2.5 bg-white border-2 border-slate-300 rounded-xl font-bold text-sm sm:text-base text-[#0A1156]"
          >
            {viajes.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nombre} ({v.fecha_inicio} {'->'} {v.fecha_fin})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPIs Generales */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 min-w-0">
        <div className="bg-white p-4 sm:p-5 rounded-2xl border-2 border-slate-200 min-w-0">
          <div className="flex items-center gap-2 text-slate-500 text-xs sm:text-sm font-bold truncate">
            <Users className="w-4 h-4 text-[#4C1D95] shrink-0" />
            <span className="truncate">Conteo a Bordo</span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-[#0A1156] mt-1 truncate">
            {metricas.abordaron} / {metricas.total}
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border-2 border-slate-200 min-w-0">
          <div className="flex items-center gap-2 text-slate-500 text-xs sm:text-sm font-bold truncate">
            <Bus className="w-4 h-4 text-[#0095C8] shrink-0" />
            <span className="truncate">Faltantes Bus</span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-amber-600 mt-1 truncate">
            {Math.max(0, metricas.total - metricas.abordaron)}
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border-2 border-slate-200 min-w-0">
          <div className="flex items-center gap-2 text-slate-500 text-xs sm:text-sm font-bold truncate">
            <Hotel className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="truncate">Habitaciones</span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-[#0A1156] mt-1 truncate">
            {metricas.habitaciones}
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border-2 border-slate-200 min-w-0">
          <div className="flex items-center gap-2 text-slate-500 text-xs sm:text-sm font-bold truncate">
            <DollarSign className="w-4 h-4 text-purple-700 shrink-0" />
            <span className="truncate">Saldo por Cobrar</span>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-[#4C1D95] mt-1 truncate">
            ${metricas.saldoTotal.toLocaleString('es-CO')}
          </div>
        </div>
      </div>

      {/* Control Operativo: Bus, Comidas (con Refrigerio) y Tours */}
      <div className="bg-white p-4 sm:p-6 rounded-2xl border-2 border-slate-200 space-y-4 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#0A1156]">
              ¿Qué servicio estás controlando ahora?
            </h2>
            <p className="text-xs text-slate-500">
              Lo que escanees o marques abajo se guardará en <strong>{etiquetaModoActivo}</strong>.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="fecha-op" className="text-xs font-bold text-slate-600">
              Día:
            </label>
            <input
              id="fecha-op"
              type="date"
              value={fechaOperacion}
              onChange={(e) => setFechaOperacion(e.target.value)}
              className="px-3 py-1.5 border-2 border-slate-300 rounded-xl text-sm font-bold text-[#0A1156]"
            />
          </div>
        </div>

        {/* Botones de Bus + Comidas */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setModoOperacion({ categoria: 'BUS', servicio: 'BUS' })
              setSoloFaltantes(false)
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition ${
              modoOperacion.categoria === 'BUS'
                ? 'bg-[#0A1156] text-white shadow'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Bus className="w-4 h-4" />
            Bus (Check-In)
          </button>

          {SERVICIOS_COMIDA.map((comida) => {
            const activo =
              modoOperacion.categoria === 'COMIDA' && modoOperacion.servicio === comida
            return (
              <button
                key={comida}
                type="button"
                onClick={() => {
                  setModoOperacion({ categoria: 'COMIDA', servicio: comida })
                  setSoloFaltantes(false)
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition ${
                  activo
                    ? 'bg-[#4C1D95] text-white shadow'
                    : 'bg-purple-50 text-[#4C1D95] hover:bg-purple-100'
                }`}
              >
                <Utensils className="w-4 h-4" />
                {comida}
              </button>
            )
          })}
        </div>

        {/* Botones de Tours / Entradas del viaje */}
        {toursDisponibles.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-extrabold uppercase text-slate-500 flex items-center gap-1">
              <Compass className="w-3.5 h-3.5" />
              Tours / Entradas:
            </span>
            {toursDisponibles.map((tour) => {
              const activo =
                modoOperacion.categoria === 'TOUR' && modoOperacion.servicio === tour
              return (
                <button
                  key={tour}
                  type="button"
                  onClick={() => {
                    setModoOperacion({ categoria: 'TOUR', servicio: tour })
                    setSoloFaltantes(false)
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold transition ${
                    activo
                      ? 'bg-sky-600 text-white shadow'
                      : 'bg-sky-50 text-sky-800 hover:bg-sky-100'
                  }`}
                >
                  {tour}
                </button>
              )
            })}
          </div>
        )}

        {/* Contadores en vivo Verde / Rojo del servicio activo */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <div className="rounded-xl bg-emerald-50 border-2 border-emerald-200 p-3 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-emerald-800 uppercase">🟢 Listos</div>
              <div className="text-2xl font-extrabold text-emerald-700">
                {conteoModo.listos} / {conteoModo.total}
              </div>
            </div>
            <CheckCircle2 className="w-7 h-7 text-emerald-500 shrink-0" />
          </div>

          <button
            type="button"
            onClick={() => setSoloFaltantes((prev) => !prev)}
            className={`rounded-xl border-2 p-3 flex items-center justify-between text-left transition ${
              soloFaltantes
                ? 'bg-red-600 border-red-700 text-white'
                : 'bg-red-50 border-red-200 text-red-800 hover:bg-red-100'
            }`}
          >
            <div>
              <div className="text-xs font-bold uppercase">
                🔴 Faltan {soloFaltantes ? '(Filtrado)' : '(Tocar para ver)'}
              </div>
              <div className="text-2xl font-extrabold">{conteoModo.faltantes}</div>
            </div>
            <AlertTriangle
              className={`w-7 h-7 shrink-0 ${soloFaltantes ? 'text-white' : 'text-red-500'}`}
            />
          </button>
        </div>

        {/* Escáner QR / Cédula */}
        <form onSubmit={procesarQr} className="flex flex-col sm:flex-row gap-3 min-w-0 pt-2">
          <div className="flex-1 min-w-0 relative">
            <QrCode className="w-5 h-5 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder={`Escanear QR o cedula para ${etiquetaModoActivo}...`}
              className="w-full min-w-0 max-w-full pl-11 pr-4 py-3 border-2 border-slate-300 rounded-xl font-semibold text-sm sm:text-base"
            />
          </div>
          <div className="grid grid-cols-2 sm:flex gap-2 shrink-0">
            <button
              type="submit"
              className="px-4 sm:px-6 py-3 bg-[#4C1D95] hover:bg-purple-900 text-white font-bold rounded-xl text-sm whitespace-nowrap"
            >
              Registrar
            </button>
            <button
              type="button"
              onClick={() => setCamaraActiva((prev) => !prev)}
              className="px-4 sm:px-5 py-3 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-xl text-sm whitespace-nowrap"
            >
              {camaraActiva ? 'Ocultar Camara' : 'Escanear QR'}
            </button>
          </div>
        </form>

        {camaraActiva && (
          <div className="w-full max-w-full overflow-hidden rounded-xl">
            <EscanerQrCamara
              onDetect={async (texto) => {
                setCamaraActiva(false)
                await procesarCodigoQr(texto)
              }}
              onCerrar={(errorMsg) => {
                setCamaraActiva(false)
                if (errorMsg) setAviso({ tipo: 'error', texto: errorMsg })
              }}
            />
          </div>
        )}

        {/* Aviso grande de resultado de escaneo */}
        {aviso && (
          <div
            className={`px-4 py-3.5 rounded-xl font-bold text-sm space-y-1 min-w-0 border-2 ${
              aviso.tipo === 'ok'
                ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                : aviso.tipo === 'alerta'
                ? 'bg-amber-50 text-amber-950 border-amber-400'
                : 'bg-red-50 text-red-900 border-red-300'
            }`}
          >
            <div className="flex items-center gap-2">
              {aviso.tipo === 'error' ? (
                <XCircle className="w-5 h-5 shrink-0 text-red-600" />
              ) : aviso.tipo === 'alerta' ? (
                <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600" />
              ) : (
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
              )}
              <span className="break-words text-base">{aviso.texto}</span>
            </div>
            {Array.isArray(aviso.detalles) && aviso.detalles.length > 0 && (
              <div className="pl-7 space-y-0.5 text-sm font-extrabold">
                {aviso.detalles.map((d, i) => (
                  <div key={i}>{d}</div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Búsqueda + Filtro de buses */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 min-w-0">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar pasajero, cedula, habitacion o grupo familiar..."
              className="w-full min-w-0 max-w-full pl-9 pr-3 py-2 border rounded-xl text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {busesDisponibles.map((bus) => (
              <button
                key={bus}
                type="button"
                onClick={() => setBusFiltro(bus)}
                className={`px-3.5 py-1.5 rounded-full text-sm font-bold ${
                  busFiltro === bus
                    ? 'bg-[#0A1156] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {bus}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Barra de impresion masiva / manual */}
      <div className="bg-white px-4 sm:px-5 py-4 rounded-2xl border-2 border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
        <div className="text-sm font-bold text-slate-600">
          {seleccionadosQr.length > 0
            ? `${seleccionadosQr.length} escarapela(s) seleccionada(s) manualmente`
            : `Mostrando ${pasajerosFiltrados.length} pasajero(s) del filtro actual`}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              if (todosVisiblesSeleccionados) {
                setSeleccionadosQr([])
              } else {
                setSeleccionadosQr(pasajerosFiltrados.map((p) => p.id))
              }
            }}
            className="px-4 py-2 rounded-xl text-sm font-bold bg-slate-200 hover:bg-slate-300 text-slate-800"
          >
            {todosVisiblesSeleccionados ? 'Limpiar seleccion' : 'Seleccionar visibles'}
          </button>
          <button
            type="button"
            disabled={pasajerosParaImprimir.length === 0}
            onClick={() => setModalImpresion(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold bg-[#0A1156] hover:bg-slate-900 disabled:opacity-50 text-white"
          >
            <Printer className="w-4 h-4" />
            PDF / Imprimir escarapelas ({pasajerosParaImprimir.length})
          </button>
        </div>
      </div>

      {/* Tabla de pasajeros */}
      <div className="bg-white rounded-2xl border-2 border-slate-200 overflow-hidden min-w-0">
        {cargando ? (
          <p className="p-6 text-slate-500">Cargando pasajeros...</p>
        ) : pasajerosFiltrados.length === 0 ? (
          <p className="p-6 text-slate-500">
            {viajeActual
              ? 'No hay pasajeros que coincidan con el filtro.'
              : 'No hay viajes registrados todavia.'}
          </p>
        ) : (
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left text-sm min-w-[740px]">
              <thead className="bg-slate-100 text-[#0A1156]">
                <tr>
                  <th className="p-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={todosVisiblesSeleccionados}
                      onChange={() => {
                        if (todosVisiblesSeleccionados) {
                          setSeleccionadosQr([])
                        } else {
                          setSeleccionadosQr(pasajerosFiltrados.map((p) => p.id))
                        }
                      }}
                      className="w-4 h-4 accent-[#4C1D95]"
                      aria-label="Seleccionar todos los visibles"
                    />
                  </th>
                  <th className="p-3">Pasajero y Consumos ({fechaOperacion})</th>
                  <th className="p-3">Bus / Hab.</th>
                  <th className="p-3">Medico</th>
                  <th className="p-3">Tours</th>
                  <th className="p-3">Liquidacion</th>
                  <th className="p-3 text-center">Accion ({etiquetaModoActivo})</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {pasajerosFiltrados.map((p) => {
                  const crm = p.clients_crm || {}
                  const extras = Array.isArray(p.excursiones_asignadas)
                    ? p.excursiones_asignadas
                    : []
                  const grupo = (p.grupo_familiar || '').trim()
                  const keyRegistro = grupo ? grupo.toLowerCase() : `pax:${p.id}`
                  const logEnvio = enviosGrupo[keyRegistro]
                  const consumosHoy = logsPorPasajero[p.id] || []
                  const cumplido = estaCumplidoModo(p)

                  return (
                    <tr key={p.id} className={cumplido ? 'bg-emerald-50/40' : ''}>
                      <td className="p-3 text-center">
                        <input
                          type="checkbox"
                          checked={seleccionadosQr.includes(p.id)}
                          onChange={() => toggleSeleccionQr(p.id)}
                          className="w-4 h-4 accent-[#4C1D95]"
                          aria-label={`Seleccionar a ${crm.nombre_completo || 'pasajero'}`}
                        />
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-slate-900">{crm.nombre_completo}</div>
                        <div className="text-xs text-slate-500">
                          CC {crm.cedula}
                          {grupo ? ` · Grupo ${grupo}` : ''}
                        </div>
                        {/* Etiquetas visibles de consumos del día */}
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {p.check_in && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-800 text-white">
                              ✅ Bus
                            </span>
                          )}
                          {consumosHoy.map((c) => (
                            <span
                              key={c.id}
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                c.categoria === 'COMIDA'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-sky-100 text-sky-800'
                              }`}
                            >
                              ✅ {c.servicio}
                            </span>
                          ))}
                          {!cumplido && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                              ⏳ Pendiente {modoOperacion.servicio}
                            </span>
                          )}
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
                        <div className="flex flex-wrap gap-1">
                          {extras.length === 0 ? (
                            <span className="text-xs text-slate-400">Ninguno</span>
                          ) : (
                            extras.map((ex) => (
                              <span
                                key={ex}
                                className="px-2 py-0.5 bg-purple-100 text-[#4C1D95] rounded-full text-xs font-bold"
                              >
                                {ex}
                              </span>
                            ))
                          )}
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
                            ? 'Al dia'
                            : `Debe $${Number(p.saldo_pendiente || 0).toLocaleString('es-CO')}`}
                        </button>
                      </td>
                      <td className="p-3 text-center">
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (modoOperacion.categoria === 'BUS') {
                                toggleCheckIn(p)
                              } else {
                                toggleServicioPasajero(
                                  p,
                                  modoOperacion.categoria,
                                  modoOperacion.servicio,
                                  false
                                )
                              }
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap ${
                              cumplido
                                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                            }`}
                          >
                            {modoOperacion.categoria === 'BUS'
                              ? cumplido
                                ? 'A bordo'
                                : 'Marcar ingreso'
                              : cumplido
                              ? `✅ ${modoOperacion.servicio}`
                              : `Marcar ${modoOperacion.servicio}`}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPasajeroQr(p)}
                            className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-purple-100 text-[#4C1D95] hover:bg-purple-200 whitespace-nowrap"
                          >
                            Ver QR
                          </button>
                          <button
                            type="button"
                            onClick={() => abrirWhatsAppGrupo(p)}
                            title={
                              logEnvio
                                ? `Enviado: ${new Date(logEnvio.enviado_at).toLocaleString('es-CO')}`
                                : 'Enviar por WhatsApp'
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap ${
                              logEnvio
                                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                            }`}
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            {logEnvio ? 'WA Enviado' : 'WA'}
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
            <p className="text-xs text-slate-500">
              Codigo: {pasajeroQr.clients_crm?.cedula || pasajeroQr.id}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => abrirImpresionIndividual(pasajeroQr)}
                className="flex-1 py-2.5 bg-[#4C1D95] hover:bg-purple-900 text-white font-bold rounded-xl"
              >
                Imprimir esta
              </button>
              <button
                type="button"
                onClick={() => {
                  const actual = pasajeroQr
                  setPasajeroQr(null)
                  abrirWhatsAppGrupo(actual)
                }}
                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl"
              >
                Enviar WA
              </button>
            </div>
            <button
              type="button"
              onClick={() => setPasajeroQr(null)}
              className="w-full py-2 bg-[#0A1156] hover:bg-slate-900 text-white font-bold rounded-xl"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}

      {/* Modal WhatsApp para adulto responsable + grupo familiar */}
      {modalWhatsApp && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl p-5 sm:p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto space-y-4 shadow-xl">
            <div>
              <h3 className="text-xl font-extrabold text-[#0A1156]">
                Enviar pases por WhatsApp
              </h3>
              <p className="text-xs text-slate-500">
                {modalWhatsApp.grupo
                  ? `Incluye ${modalWhatsApp.integrantes.length} integrante(s) del grupo "${modalWhatsApp.grupo}".`
                  : 'Envio individual (sin grupo familiar asignado).'}
              </p>
            </div>

            {modalWhatsApp.logPrevio && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                <div className="font-bold">
                  Enviado anteriormente:{' '}
                  {new Date(modalWhatsApp.logPrevio.enviado_at).toLocaleString('es-CO')}
                  {modalWhatsApp.logPrevio.telefono_destino
                    ? ` · ${modalWhatsApp.logPrevio.telefono_destino}`
                    : ''}
                </div>
                <label className="inline-flex items-center gap-2 font-extrabold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmarReenvio}
                    onChange={(e) => setConfirmarReenvio(e.target.checked)}
                    className="w-4 h-4 accent-amber-700"
                  />
                  Confirmar reenvio de este grupo familiar
                </label>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Telefono del adulto responsable (ej. 573001234567)
              </label>
              <input
                type="text"
                value={telefonoDestino}
                onChange={(e) => setTelefonoDestino(e.target.value)}
                placeholder="573001234567"
                className="w-full px-3.5 py-2 border-2 border-slate-300 rounded-xl text-sm font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Mensaje de texto
              </label>
              <textarea
                rows={6}
                value={mensajeWhatsApp}
                onChange={(e) => setMensajeWhatsApp(e.target.value)}
                className="w-full px-3.5 py-2 border-2 border-slate-300 rounded-xl text-xs"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={generandoPng}
                onClick={() => compartirEscarapelasNativo(modalWhatsApp.integrantes)}
                className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 py-2.5 bg-[#4C1D95] hover:bg-purple-900 disabled:opacity-50 text-white font-bold rounded-xl text-sm"
              >
                <Share2 className="w-4 h-4" />
                {generandoPng ? 'Preparando...' : 'Compartir PNG'}
              </button>
              <button
                type="button"
                disabled={generandoPng}
                onClick={() => descargarEscarapelasPng(modalWhatsApp.integrantes)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold rounded-xl text-sm"
              >
                <Download className="w-4 h-4" />
                PNG
              </button>
              <button
                type="button"
                onClick={enviarPorWhatsApp}
                disabled={Boolean(modalWhatsApp.logPrevio) && !confirmarReenvio}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl text-sm"
              >
                <MessageCircle className="w-4 h-4" />
                {modalWhatsApp.logPrevio ? 'Reenviar WA' : 'Texto WA'}
              </button>
              <button
                type="button"
                onClick={copiarMensajeWhatsApp}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-xl text-sm"
              >
                <Copy className="w-4 h-4" />
                Copiar
              </button>
              <button
                type="button"
                onClick={() => setModalWhatsApp(null)}
                className="px-3.5 py-2.5 bg-[#0A1156] hover:bg-slate-900 text-white font-bold rounded-xl text-sm"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal / Hoja de impresion agrupada (PDF) */}
      {modalImpresion && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50 modal-impresion-escarapelas">
          <div className="bg-white rounded-2xl p-6 max-w-5xl w-full max-h-[92vh] overflow-y-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3 no-imprimir">
              <div>
                <h3 className="text-xl font-extrabold text-[#0A1156]">
                  Vista previa de escarapelas ({pasajerosParaImprimir.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Elige &quot;Guardar como PDF&quot; en el dialogo de impresion.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-[#4C1D95] hover:bg-purple-900 text-white font-bold rounded-xl"
                >
                  Imprimir / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setModalImpresion(false)}
                  className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-xl"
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
                      <div className="text-slate-600">
                        CC {crm.cedula || '-'}
                        {p.grupo_familiar ? ` · Grupo ${p.grupo_familiar}` : ''}
                      </div>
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