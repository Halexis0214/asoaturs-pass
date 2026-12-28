import { QRCodeSVG } from 'qrcode.react'
import QRCodeLib from 'qrcode'
import JSZip from 'jszip'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import ModalEditarPasajero from './ModalEditarPasajero'
import {
  ArrowLeft,
  Bus,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  DollarSign,
  Download,
  FolderArchive,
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

function generarRangoFechas(inicio, fin) {
  if (!inicio || !fin) return []
  const fechas = []
  const actual = new Date(`${inicio}T12:00:00`)
  const limite = new Date(`${fin}T12:00:00`)
  let guard = 0
  while (actual <= limite && guard < 60) {
    fechas.push(actual.toISOString().slice(0, 10))
    actual.setDate(actual.getDate() + 1)
    guard += 1
  }
  return fechas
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

function clavePreciosStorage(viajeId) {
  return `asoaturs_precios_${viajeId}`
}

function formatoPesos(valor) {
  return `$${Number(valor || 0).toLocaleString('es-CO')}`
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function slugCarpeta(raw, fallback = 'escarapelas') {
  return (
    String(raw || fallback)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || fallback
  )
}

function cargarImagenSegura(src) {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function trazarRectRedondeado(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

async function generarPngEscarapela(pasajero, nombreViaje) {
  const crm = pasajero.clients_crm || {}
  const codigo = String(crm.cedula || pasajero.id)
  const qrDataUrl = await QRCodeLib.toDataURL(codigo, { width: 260, margin: 1 })

  const [logoImg, qrImg] = await Promise.all([
    cargarImagenSegura('/logo.png'),
    cargarImagenSegura(qrDataUrl)
  ])

  const canvas = document.createElement('canvas')
  canvas.width = 820
  canvas.height = 440
  const ctx = canvas.getContext('2d')

  ctx.fillStyle = '#F1F5F9'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  ctx.save()
  trazarRectRedondeado(ctx, 18, 18, canvas.width - 36, canvas.height - 36, 24)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = '#CBD5E1'
  ctx.stroke()
  ctx.clip()

  const grad = ctx.createLinearGradient(18, 18, canvas.width - 18, 112)
  grad.addColorStop(0, '#0A1156')
  grad.addColorStop(1, '#4C1D95')
  ctx.fillStyle = grad
  ctx.fillRect(18, 18, canvas.width - 36, 94)

  ctx.fillStyle = '#0095C8'
  ctx.fillRect(18, 112, canvas.width - 36, 6)

  if (logoImg) {
    const boxX = 36
    const boxY = 32
    const boxW = 104
    const boxH = 66
    const pad = 8

    ctx.fillStyle = '#FFFFFF'
    trazarRectRedondeado(ctx, boxX, boxY, boxW, boxH, 12)
    ctx.fill()

    const natW = logoImg.naturalWidth || logoImg.width || boxW
    const natH = logoImg.naturalHeight || logoImg.height || boxH
    const escala = Math.min((boxW - pad * 2) / natW, (boxH - pad * 2) / natH)
    const drawW = natW * escala
    const drawH = natH * escala
    const drawX = boxX + (boxW - drawW) / 2
    const drawY = boxY + (boxH - drawH) / 2

    ctx.drawImage(logoImg, drawX, drawY, drawW, drawH)

    ctx.fillStyle = '#FFFFFF'
    ctx.font = 'bold 26px sans-serif'
    ctx.fillText('ASOATURS PASS', boxX + boxW + 16, 62)

    ctx.fillStyle = '#E0E7FF'
    ctx.font = '600 18px sans-serif'
    ctx.fillText(String(nombreViaje || 'Viaje').slice(0, 42), boxX + boxW + 16, 90)
  } else {
    ctx.fillStyle = '#FFFFFF'
    ctx.font = 'bold 26px sans-serif'
    ctx.fillText('ASOATURS PASS', 36, 62)

    ctx.fillStyle = '#E0E7FF'
    ctx.font = '600 18px sans-serif'
    ctx.fillText(String(nombreViaje || 'Viaje').slice(0, 44), 36, 90)
  }

  ctx.fillStyle = '#0A1156'
  ctx.font = 'bold 34px sans-serif'
  ctx.fillText(String(crm.nombre_completo || 'Pasajero').slice(0, 30), 38, 168)

  ctx.fillStyle = '#475569'
  ctx.font = '600 21px sans-serif'
  ctx.fillText(`CC ${crm.cedula || '-'}`, 38, 202)

  const chips = [
    pasajero.bus_asignado || 'Sin bus',
    `Hab ${pasajero.habitacion || 'Por asignar'}`,
    ...(pasajero.grupo_familiar ? [`Fam: ${pasajero.grupo_familiar}`] : [])
  ]
  let chipX = 38
  ctx.font = 'bold 17px sans-serif'
  for (const label of chips) {
    const txt = String(label).slice(0, 24)
    const w = ctx.measureText(txt).width + 26
    trazarRectRedondeado(ctx, chipX, 224, w, 36, 18)
    ctx.fillStyle = '#EEF2FF'
    ctx.fill()
    ctx.fillStyle = '#0A1156'
    ctx.fillText(txt, chipX + 13, 248)
    chipX += w + 10
  }

  const tieneAlergia =
    crm.alergias && String(crm.alergias).trim().toLowerCase() !== 'ninguna'
  trazarRectRedondeado(ctx, 38, 286, 460, 104, 16)
  ctx.fillStyle = tieneAlergia ? '#FEF2F2' : '#F8FAFC'
  ctx.fill()
  ctx.lineWidth = 1.5
  ctx.strokeStyle = tieneAlergia ? '#FCA5A5' : '#E2E8F0'
  ctx.stroke()

  ctx.fillStyle = tieneAlergia ? '#991B1B' : '#0F172A'
  ctx.font = 'bold 19px sans-serif'
  ctx.fillText(`RH: ${crm.rh || '-'}`, 54, 322)
  ctx.fillText(
    `Alergias: ${String(crm.alergias || 'Ninguna').slice(0, 28)}`,
    54,
    354
  )
  ctx.fillStyle = '#64748B'
  ctx.font = '15px sans-serif'
  ctx.fillText(
    `Emergencia: ${String(crm.contacto_emergencia || '-').slice(0, 34)}`,
    54,
    379
  )

  trazarRectRedondeado(ctx, 526, 142, 254, 248, 20)
  ctx.fillStyle = '#F8FAFC'
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = '#0A1156'
  ctx.stroke()

  if (qrImg) {
    ctx.drawImage(qrImg, 558, 158, 190, 190)
  }

  ctx.fillStyle = '#4C1D95'
  ctx.font = 'bold 15px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(`PASE QR · ${codigo}`, 653, 374)
  ctx.textAlign = 'left'

  ctx.restore()

  const safeName = slugCarpeta(crm.nombre_completo, 'escarapela')
  const fileName = `escarapela_${safeName}_${slugCarpeta(codigo, 'qr')}.png`

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve({
        blob,
        fileName,
        file: blob ? new File([blob], fileName, { type: 'image/png' }) : null
      })
    }, 'image/png')
  })
}

async function construirZipEscarapelas(integrantes, nombreCarpeta, nombreViaje) {
  const zip = new JSZip()
  const carpeta = slugCarpeta(nombreCarpeta, 'escarapelas')
  const folder = zip.folder(carpeta)

  for (let i = 0; i < integrantes.length; i += 1) {
    const pax = integrantes[i]
    const { blob, fileName } = await generarPngEscarapela(pax, nombreViaje)
    if (blob && folder) {
      folder.file(`${String(i + 1).padStart(2, '0')}_${fileName}`, blob)
    }
  }

  const blobZip = await zip.generateAsync({ type: 'blob' })
  return { blobZip, fileName: `${carpeta}.zip` }
}

export default function ReportesYControl({ onVolver }) {
  const [pestana, setPestana] = useState('CONSUMOS')
  const [viajes, setViajes] = useState([])
  const [viajeId, setViajeId] = useState('')
  const [pasajeros, setPasajeros] = useState([])
  const [logs, setLogs] = useState([])
  const [tokensUsados, setTokensUsados] = useState([])
  const [cargando, setCargando] = useState(true)
  const [aviso, setAviso] = useState(null)

  const [fechaFiltro, setFechaFiltro] = useState(fechaColombiaIso())
  const [verTodoElViaje, setVerTodoElViaje] = useState(false)
  const [servicioFiltro, setServicioFiltro] = useState('TODOS')
  const [precios, setPrecios] = useState({})

  const [busFiltro, setBusFiltro] = useState('TODOS')
  const [busqueda, setBusqueda] = useState('')
  const [enviosGrupo, setEnviosGrupo] = useState({})
  const [seleccionadosQr, setSeleccionadosQr] = useState([])
  const [pasajeroQr, setPasajeroQr] = useState(null)
  const [pasajeroEditar, setPasajeroEditar] = useState(null)
  const [modalImpresion, setModalImpresion] = useState(false)
  const [modalWhatsApp, setModalWhatsApp] = useState(null)
  const [telefonoDestino, setTelefonoDestino] = useState('')
  const [mensajeWhatsApp, setMensajeWhatsApp] = useState('')
  const [confirmarReenvio, setConfirmarReenvio] = useState(false)
  const [generandoPng, setGenerandoPng] = useState(false)

  const [horarios, setHorarios] = useState(HORARIOS_DEFAULT)
  const [guardandoHorarios, setGuardandoHorarios] = useState(false)
  const [tokenActivo, setTokenActivo] = useState(null)
  const [generandoToken, setGenerandoToken] = useState(false)

  const cargarViajes = useCallback(async () => {
    setCargando(true)
    const { data } = await supabase
      .from('trips')
      .select(
        'id, nombre, fecha_inicio, fecha_fin, horarios_servicios, precios_servicios, excursiones_extras'
      )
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

    if (viajeId) {
      const dbPrecios =
        viajeActual?.precios_servicios && typeof viajeActual.precios_servicios === 'object'
          ? viajeActual.precios_servicios
          : null
      if (dbPrecios && Object.keys(dbPrecios).length > 0) {
        setPrecios(dbPrecios)
      } else {
        try {
          const guardados = JSON.parse(
            localStorage.getItem(clavePreciosStorage(viajeId)) || '{}'
          )
          setPrecios(guardados && typeof guardados === 'object' ? guardados : {})
        } catch (_) {
          setPrecios({})
        }
      }
    }
  }, [viajeActual, viajeId])

  const actualizarPrecioServicio = async (servicio, valorRaw) => {
    const limpio = Number(String(valorRaw || '').replace(/\D/g, '')) || 0
    const siguiente = { ...precios, [servicio]: limpio }
    setPrecios(siguiente)

    try {
      if (viajeId) {
        localStorage.setItem(clavePreciosStorage(viajeId), JSON.stringify(siguiente))
        await supabase
          .from('trips')
          .update({ precios_servicios: siguiente })
          .eq('id', viajeId)
      }
    } catch (_) {}
  }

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

    const { data: logsData } = await supabase
      .from('trip_service_logs')
      .select('id, passenger_id, fecha, categoria, servicio, marcado_por, marcado_at')
      .eq('trip_id', viajeId)
      .order('marcado_at', { ascending: true })

    setLogs(logsData || [])

    const { data: tokData } = await supabase
      .from('override_tokens')
      .select('id, codigo, usado, usado_en_passenger_id, creado_por, created_at')
      .eq('trip_id', viajeId)
      .eq('usado', true)
      .order('created_at', { ascending: false })

    setTokensUsados(tokData || [])
  }, [viajeId])

  useEffect(() => {
    cargarDatosViaje()
    setSeleccionadosQr([])
    setTokenActivo(null)
  }, [cargarDatosViaje])

  const opcionesServicio = useMemo(() => {
    const tours = Array.isArray(viajeActual?.excursiones_extras)
      ? viajeActual.excursiones_extras
          .filter(Boolean)
          .map((t) => String(t).trim().toUpperCase())
      : []
    return [...SERVICIOS_COMIDA, ...tours]
  }, [viajeActual])

  const serviciosActivos = useMemo(
    () => (servicioFiltro === 'TODOS' ? opcionesServicio : [servicioFiltro]),
    [servicioFiltro, opcionesServicio]
  )

  const fechasActivas = useMemo(() => {
    if (!verTodoElViaje) return [fechaFiltro]
    const set = new Set(
      generarRangoFechas(viajeActual?.fecha_inicio, viajeActual?.fecha_fin)
    )
    logs.forEach((l) => {
      if (l.fecha) set.add(l.fecha)
    })
    if (set.size === 0) set.add(fechaFiltro)
    return Array.from(set).sort()
  }, [verTodoElViaje, fechaFiltro, viajeActual, logs])

  const mapaPasajeros = useMemo(() => {
    const m = {}
    pasajeros.forEach((p) => {
      m[p.id] = p
    })
    return m
  }, [pasajeros])

  const reportePorDia = useMemo(() => {
    return fechasActivas.map((fecha) => {
      const bloques = serviciosActivos.map((srv) => {
        const srvUpper = String(srv).toUpperCase()
        const logsBloque = logs.filter(
          (l) => l.fecha === fecha && String(l.servicio).toUpperCase() === srvUpper
        )
        const idsSi = new Set(logsBloque.map((l) => l.passenger_id))
        const noReclamaron = pasajeros.filter((p) => !idsSi.has(p.id))
        return {
          servicio: srvUpper,
          logsBloque,
          noReclamaron
        }
      })
      return { fecha, bloques }
    })
  }, [fechasActivas, serviciosActivos, logs, pasajeros])

  const resumenLiquidacion = useMemo(() => {
    const filas = serviciosActivos.map((srv) => {
      const srvUpper = String(srv).toUpperCase()
      let si = 0
      let no = 0
      reportePorDia.forEach((dia) => {
        const b = dia.bloques.find((item) => item.servicio === srvUpper)
        if (b) {
          si += b.logsBloque.length
          no += b.noReclamaron.length
        }
      })
      const valorUnitario = Number(precios[srvUpper] || 0)
      return {
        servicio: srvUpper,
        valorUnitario,
        si,
        no,
        subtotalPagar: si * valorUnitario,
        subtotalNoComieron: no * valorUnitario
      }
    })
    const totalSi = filas.reduce((acc, f) => acc + f.si, 0)
    const totalNo = filas.reduce((acc, f) => acc + f.no, 0)
    const granTotalPagar = filas.reduce((acc, f) => acc + f.subtotalPagar, 0)
    const granTotalNoComieron = filas.reduce((acc, f) => acc + f.subtotalNoComieron, 0)
    return { filas, totalSi, totalNo, granTotalPagar, granTotalNoComieron }
  }, [serviciosActivos, reportePorDia, precios])

  const imprimirActaPdf = () => {
    const ventana = window.open('', '_blank', 'width=960,height=720')
    if (!ventana) {
      setAviso({
        tipo: 'error',
        texto:
          'Tu navegador bloqueó la ventana de impresión. Permite ventanas emergentes e intenta de nuevo.'
      })
      return
    }

    const tituloPeriodo = verTodoElViaje
      ? `Todo el viaje (${fechasActivas[0]} al ${fechasActivas[fechasActivas.length - 1]})`
      : `Fecha: ${fechaFiltro}`

    const filasResumenHtml = resumenLiquidacion.filas
      .map(
        (f) => `
        <tr>
          <td><strong>${escapeHtml(f.servicio)}</strong></td>
          <td style="text-align:right;">${formatoPesos(f.valorUnitario)}</td>
          <td style="text-align:center;color:#047857;font-weight:bold;">${f.si}</td>
          <td style="text-align:right;color:#047857;font-weight:bold;">${formatoPesos(f.subtotalPagar)}</td>
          <td style="text-align:center;color:#b91c1c;">${f.no}</td>
          <td style="text-align:right;color:#b91c1c;">${formatoPesos(f.subtotalNoComieron)}</td>
        </tr>`
      )
      .join('')

    const detalleDiasHtml = reportePorDia
      .map((dia) => {
        const bloquesHtml = dia.bloques
          .map((b) => {
            const listaSi =
              b.logsBloque.length === 0
                ? '<div style="color:#64748b;font-size:12px;">Ninguno</div>'
                : b.logsBloque
                    .map((l) => {
                      const pax = mapaPasajeros[l.passenger_id]
                      const crm = pax?.clients_crm || {}
                      const hora = new Date(l.marcado_at).toLocaleTimeString('es-CO', {
                        hour: '2-digit',
                        minute: '2-digit'
                      })
                      const tokenTag = l.marcado_por?.includes('TOKEN') ? ' [Permiso]' : ''
                      return `<div style="font-size:12px;padding:2px 0;border-bottom:1px solid #f1f5f9;">
                        <strong>${escapeHtml(crm.nombre_completo || 'Pasajero')}</strong>
                        (CC ${escapeHtml(crm.cedula || '-')}) — ${hora}${tokenTag}
                      </div>`
                    })
                    .join('')

            const listaNo =
              b.noReclamaron.length === 0
                ? '<div style="color:#047857;font-size:12px;">Reclamaron todos</div>'
                : b.noReclamaron
                    .map((p) => {
                      const crm = p.clients_crm || {}
                      return `<div style="font-size:12px;padding:2px 0;border-bottom:1px solid #f1f5f9;">
                        ${escapeHtml(crm.nombre_completo || 'Pasajero')} (CC ${escapeHtml(crm.cedula || '-')})
                      </div>`
                    })
                    .join('')

            return `
              <div style="border:1px solid #cbd5e1;border-radius:8px;padding:10px;margin-bottom:10px;page-break-inside:avoid;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;background:#f8fafc;padding:6px 8px;border-radius:6px;">
                  <strong style="color:#0A1156;">${escapeHtml(b.servicio)}</strong>
                  <span style="font-size:12px;">
                    <strong style="color:#047857;">Sí: ${b.logsBloque.length}</strong> |
                    <strong style="color:#b91c1c;">No: ${b.noReclamaron.length}</strong>
                  </span>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                  <div>
                    <div style="font-size:11px;font-weight:bold;color:#047857;text-transform:uppercase;margin-bottom:4px;">Sí reclamaron</div>
                    ${listaSi}
                  </div>
                  <div>
                    <div style="font-size:11px;font-weight:bold;color:#b91c1c;text-transform:uppercase;margin-bottom:4px;">No reclamaron</div>
                    ${listaNo}
                  </div>
                </div>
              </div>`
          })
          .join('')

        return `
          <div style="margin-top:18px;">
            <h3 style="background:#0A1156;color:#fff;padding:6px 12px;border-radius:6px;font-size:14px;margin:0 0 10px 0;">
              Día: ${escapeHtml(dia.fecha)}
            </h3>
            ${bloquesHtml}
          </div>`
      })
      .join('')

    ventana.document.write(`
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>Acta de Liquidación - ${escapeHtml(viajeActual?.nombre || 'ASOATURS')}</title>
        <style>
          body { font-family: Arial, sans-serif; color: #0f172a; margin: 24px; }
          h1 { margin: 0; color: #0A1156; font-size: 20px; }
          .sub { color: #475569; font-size: 13px; margin: 4px 0 16px 0; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
          th, td { border: 1px solid #cbd5e1; padding: 8px; font-size: 12px; text-align: left; }
          th { background: #f1f5f9; color: #0A1156; }
          .totales { background: #eef2ff; font-weight: bold; font-size: 13px; }
          @media print { body { margin: 12px; } }
        </style>
      </head>
      <body>
        <h1>ASOATURS Pass — Acta de Consumos y Liquidación</h1>
        <div class="sub">
          <strong>Viaje:</strong> ${escapeHtml(viajeActual?.nombre || '-')} &nbsp;|&nbsp;
          <strong>Periodo:</strong> ${escapeHtml(tituloPeriodo)} &nbsp;|&nbsp;
          <strong>Pasajeros en viaje:</strong> ${pasajeros.length}
        </div>

        <table>
          <thead>
            <tr>
              <th>Servicio</th>
              <th style="text-align:right;">Valor Unit.</th>
              <th style="text-align:center;">Sí Comieron</th>
              <th style="text-align:right;">Total a Pagar</th>
              <th style="text-align:center;">No Comieron</th>
              <th style="text-align:right;">Valor No Consumido</th>
            </tr>
          </thead>
          <tbody>
            ${filasResumenHtml}
            <tr class="totales">
              <td colspan="2">GRAN TOTAL</td>
              <td style="text-align:center;color:#047857;">${resumenLiquidacion.totalSi}</td>
              <td style="text-align:right;color:#047857;">${formatoPesos(resumenLiquidacion.granTotalPagar)}</td>
              <td style="text-align:center;color:#b91c1c;">${resumenLiquidacion.totalNo}</td>
              <td style="text-align:right;color:#b91c1c;">${formatoPesos(resumenLiquidacion.granTotalNoComieron)}</td>
            </tr>
          </tbody>
        </table>

        ${detalleDiasHtml}
      </body>
      </html>
    `)
    ventana.document.close()
    ventana.focus()
    setTimeout(() => {
      ventana.print()
    }, 300)
  }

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

  const marcarSaldoPagado = async (pasajero) => {
    const pagado = !pasajero.saldo_pagado
    setPasajeros((prev) =>
      prev.map((p) =>
        p.id === pasajero.id
          ? {
              ...p,
              saldo_pagado: pagado,
              saldo_pendiente: pagado ? 0 : p.saldo_pendiente
            }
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
        const { blob, fileName } = await generarPngEscarapela(pax, viajeActual?.nombre)
        if (!blob) continue
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = fileName
        a.click()
        URL.revokeObjectURL(url)
      }
      setAviso({
        tipo: 'ok',
        texto: `Se descargaron ${integrantes.length} escarapela(s) en PNG.`
      })
    } catch (_) {
      setAviso({ tipo: 'error', texto: 'No se pudo generar la imagen PNG.' })
    } finally {
      setGenerandoPng(false)
    }
  }

  const descargarZip = async (integrantes, nombreCarpeta) => {
    if (!integrantes.length) return
    setGenerandoPng(true)
    try {
      const { blobZip, fileName } = await construirZipEscarapelas(
        integrantes,
        nombreCarpeta,
        viajeActual?.nombre
      )
      const url = URL.createObjectURL(blobZip)
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      a.click()
      URL.revokeObjectURL(url)
      setAviso({
        tipo: 'ok',
        texto: `ZIP listo (${integrantes.length} escarapela(s)): ${fileName}`
      })
    } catch (_) {
      setAviso({ tipo: 'error', texto: 'No se pudo generar el archivo ZIP.' })
    } finally {
      setGenerandoPng(false)
    }
  }

  const compartirEscarapelasNativo = async (integrantes) => {
    if (!navigator.share || !navigator.canShare) {
      await descargarZip(integrantes, modalWhatsApp?.grupo || viajeActual?.nombre)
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
        await descargarZip(integrantes, modalWhatsApp?.grupo || viajeActual?.nombre)
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        await descargarZip(integrantes, modalWhatsApp?.grupo || viajeActual?.nombre)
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
        texto:
          'Este grupo ya fue enviado. Marca "Confirmar reenvío" para enviarlo de nuevo.'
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
  }

  const copiarMensajeWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(mensajeWhatsApp)
      if (modalWhatsApp) {
        await registrarEnvioGrupo(
          modalWhatsApp.keyRegistro,
          normalizarTelefonoCo(telefonoDestino)
        )
      }
      setAviso({ tipo: 'ok', texto: 'Mensaje copiado y envío registrado.' })
    } catch (_) {
      setAviso({ tipo: 'error', texto: 'No se pudo copiar el mensaje.' })
    }
  }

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
    setAviso({
      tipo: 'ok',
      texto: 'Código generado (válido por 5 minutos para 1 solo uso).'
    })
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
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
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

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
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
          className={`px-4 py-3 rounded-xl font-bold text-sm flex items-center gap-2 ${
            aviso.tipo === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-800 border border-red-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{aviso.texto}</span>
        </div>
      )}

      {pestana === 'CONSUMOS' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border-2 border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVerTodoElViaje(false)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border-2 ${
                    !verTodoElViaje
                      ? 'bg-[#0A1156] text-white border-[#0A1156]'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  Por Día
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVerTodoElViaje(true)
                    setServicioFiltro('TODOS')
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border-2 ${
                    verTodoElViaje
                      ? 'bg-[#0A1156] text-white border-[#0A1156]'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  Todo el Viaje
                </button>

                {!verTodoElViaje && (
                  <input
                    type="date"
                    value={fechaFiltro}
                    onChange={(e) => setFechaFiltro(e.target.value)}
                    className="px-3 py-1.5 border-2 border-slate-300 rounded-xl text-sm font-bold text-[#0A1156]"
                  />
                )}
              </div>

              <button
                type="button"
                onClick={imprimirActaPdf}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#4C1D95] hover:bg-purple-900 text-white font-extrabold rounded-xl text-sm shadow-sm"
              >
                <Printer className="w-4 h-4" />
                Generar Acta / PDF
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setServicioFiltro('TODOS')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition ${
                  servicioFiltro === 'TODOS'
                    ? 'bg-[#4C1D95] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                TODOS LOS SERVICIOS
              </button>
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

          <div className="bg-white rounded-2xl border-2 border-slate-200 overflow-hidden">
            <div className="bg-slate-100 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-extrabold text-[#0A1156] text-sm">
                Liquidación Restaurante — {verTodoElViaje ? 'Todo el viaje' : fechaFiltro}
              </span>
              <span className="text-xs text-slate-500 font-semibold">
                Precios guardados en Supabase por viaje
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm min-w-[660px]">
                <thead className="border-b bg-slate-50 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="p-3">Servicio</th>
                    <th className="p-3">Valor por Plato ($)</th>
                    <th className="p-3 text-center">🟢 Sí Comieron</th>
                    <th className="p-3 text-right">Total a Pagar</th>
                    <th className="p-3 text-center">🔴 No Comieron</th>
                    <th className="p-3 text-right">Valor No Consumido</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {resumenLiquidacion.filas.map((f) => (
                    <tr key={f.servicio}>
                      <td className="p-3 font-bold text-[#0A1156]">{f.servicio}</td>
                      <td className="p-3">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={f.valorUnitario ? String(f.valorUnitario) : ''}
                          onChange={(e) =>
                            actualizarPrecioServicio(f.servicio, e.target.value)
                          }
                          placeholder="Ej: 18000"
                          className="w-28 px-2.5 py-1.5 border-2 border-slate-300 rounded-lg text-sm font-bold text-[#0A1156]"
                        />
                      </td>
                      <td className="p-3 text-center font-extrabold text-emerald-700">
                        {f.si}
                      </td>
                      <td className="p-3 text-right font-extrabold text-emerald-800">
                        {formatoPesos(f.subtotalPagar)}
                      </td>
                      <td className="p-3 text-center font-bold text-red-700">{f.no}</td>
                      <td className="p-3 text-right font-bold text-red-700">
                        {formatoPesos(f.subtotalNoComieron)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-purple-50 font-black">
                    <td colSpan={2} className="p-3 text-[#0A1156]">
                      GRAN TOTAL
                    </td>
                    <td className="p-3 text-center text-emerald-800 text-base">
                      {resumenLiquidacion.totalSi}
                    </td>
                    <td className="p-3 text-right text-emerald-800 text-base">
                      {formatoPesos(resumenLiquidacion.granTotalPagar)}
                    </td>
                    <td className="p-3 text-center text-red-800 text-base">
                      {resumenLiquidacion.totalNo}
                    </td>
                    <td className="p-3 text-right text-red-800 text-base">
                      {formatoPesos(resumenLiquidacion.granTotalNoComieron)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {tokensUsados.length > 0 && (
            <div className="bg-white rounded-2xl border-2 border-amber-200 p-4 space-y-2">
              <h3 className="font-extrabold text-amber-900 text-sm">
                🔓 Auditoría de Códigos de Permiso Usados ({tokensUsados.length})
              </h3>
              <div className="divide-y text-xs">
                {tokensUsados.map((t) => {
                  const pax = mapaPasajeros[t.usado_en_passenger_id]
                  return (
                    <div
                      key={t.id}
                      className="py-2 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-black text-[#0A1156]">
                          Código {t.codigo}
                        </span>{' '}
                        · Pasajero:{' '}
                        <strong>{pax?.clients_crm?.nombre_completo || 'Sin asignar'}</strong>
                      </div>
                      <div className="text-slate-500">
                        Creado por {t.creado_por || 'admin'} ·{' '}
                        {new Date(t.created_at).toLocaleString('es-CO')}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          <div className="space-y-4">
            {reportePorDia.map((dia) => (
              <div
                key={dia.fecha}
                className="bg-white rounded-2xl border-2 border-slate-200 overflow-hidden"
              >
                <div className="bg-[#0A1156] text-white px-4 py-2.5 font-extrabold text-sm">
                  📅 Día: {dia.fecha}
                </div>

                <div className="p-4 space-y-4">
                  {dia.bloques.map((b) => (
                    <div
                      key={`${dia.fecha}-${b.servicio}`}
                      className="border-2 border-slate-100 rounded-xl p-3 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b">
                        <span className="font-extrabold text-[#0A1156] text-sm">
                          {b.servicio}
                        </span>
                        <div className="flex gap-2 text-xs font-extrabold">
                          <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                            🟢 Sí: {b.logsBloque.length}
                          </span>
                          <span className="px-2.5 py-1 rounded-full bg-red-100 text-red-800">
                            🔴 No: {b.noReclamaron.length}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                        <div>
                          <div className="text-xs font-extrabold text-emerald-800 uppercase mb-1.5">
                            Sí reclamaron ({b.logsBloque.length})
                          </div>
                          {b.logsBloque.length === 0 ? (
                            <p className="text-xs text-slate-400">Ninguno registrado.</p>
                          ) : (
                            <div className="divide-y max-h-48 overflow-y-auto pr-1">
                              {b.logsBloque.map((log) => {
                                const pax = mapaPasajeros[log.passenger_id]
                                const crm = pax?.clients_crm || {}
                                return (
                                  <div
                                    key={log.id}
                                    className="py-1.5 flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <div className="font-bold text-slate-900 truncate">
                                        {crm.nombre_completo || 'Pasajero'}
                                      </div>
                                      <div className="text-[11px] text-slate-500">
                                        CC {crm.cedula || '-'}
                                        {log.marcado_por?.includes('TOKEN')
                                          ? ' · 🔓 Permiso'
                                          : ''}
                                      </div>
                                    </div>
                                    <span className="text-xs font-bold text-emerald-700 shrink-0">
                                      {new Date(log.marcado_at).toLocaleTimeString('es-CO', {
                                        hour: '2-digit',
                                        minute: '2-digit'
                                      })}
                                    </span>
                                  </div>
                                )
                              })}
                            </div>
                          )}
                        </div>

                        <div>
                          <div className="text-xs font-extrabold text-red-800 uppercase mb-1.5">
                            No reclamaron ({b.noReclamaron.length})
                          </div>
                          {b.noReclamaron.length === 0 ? (
                            <p className="text-xs text-emerald-700 font-bold">
                              ¡Reclamaron todos!
                            </p>
                          ) : (
                            <div className="divide-y max-h-48 overflow-y-auto pr-1">
                              {b.noReclamaron.map((p) => (
                                <div key={p.id} className="py-1.5">
                                  <div className="font-semibold text-slate-800 truncate">
                                    {p.clients_crm?.nombre_completo}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    CC {p.clients_crm?.cedula} ·{' '}
                                    {p.bus_asignado || 'Sin bus'}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {pestana === 'PASAJEROS' && (
        <div className="space-y-4">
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
                  disabled={pasajerosParaImprimir.length === 0 || generandoPng}
                  onClick={() =>
                    descargarZip(
                      pasajerosParaImprimir,
                      viajeActual?.nombre || 'escarapelas'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#4C1D95] disabled:opacity-50 text-white"
                >
                  <FolderArchive className="w-3.5 h-3.5" />
                  ZIP ({pasajerosParaImprimir.length})
                </button>
                <button
                  type="button"
                  disabled={pasajerosParaImprimir.length === 0}
                  onClick={() => setModalImpresion(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#0A1156] disabled:opacity-50 text-white"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Imprimir ({pasajerosParaImprimir.length})
                </button>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border-2 border-slate-200 overflow-hidden">
            {cargando ? (
              <p className="p-6 text-slate-500">Cargando pasajeros...</p>
            ) : pasajerosFiltrados.length === 0 ? (
              <p className="p-6 text-slate-500">
                No hay pasajeros que coincidan con el filtro.
              </p>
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
                      <th className="p-3 text-center">Acciones</th>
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
                            <div className="font-bold text-slate-900">
                              {crm.nombre_completo}
                            </div>
                            <div className="text-xs text-slate-500">
                              CC {crm.cedula}
                              {grupo ? ` · Familia ${grupo}` : ''}
                            </div>
                          </td>
                          <td className="p-3">
                            <div className="font-semibold">
                              {p.bus_asignado || 'Sin bus'}
                            </div>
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
                                onClick={() => setPasajeroEditar(p)}
                                className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-200 hover:bg-slate-300 text-slate-800"
                              >
                                Editar
                              </button>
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

      {pestana === 'HORARIOS' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border-2 border-purple-200 p-5 space-y-4">
            <div>
              <h3 className="text-lg font-extrabold text-[#0A1156] flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#4C1D95]" />
                Código de Permiso (Fuera de horario)
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Si un pasajero llega tarde a comer y la cocina te llama, genera este código
                de 6 dígitos. Sirve para <strong>1 solo plato</strong> y vence en 5 minutos.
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
                Si el bus se retrasa, ajusta la hora aquí y el escáner de la cocina se
                actualiza al instante.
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

      {pasajeroEditar && (
        <ModalEditarPasajero
          pasajero={pasajeroEditar}
          toursViaje={
            Array.isArray(viajeActual?.excursiones_extras)
              ? viajeActual.excursiones_extras.filter(Boolean)
              : []
          }
          onCerrar={() => setPasajeroEditar(null)}
          onGuardado={async () => {
            setPasajeroEditar(null)
            await cargarDatosViaje()
            setAviso({
              tipo: 'ok',
              texto: 'Datos del pasajero actualizados en CRM y en el viaje.'
            })
          }}
        />
      )}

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

      {modalWhatsApp && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl p-5 max-w-lg w-full max-h-[90vh] overflow-y-auto space-y-4 shadow-xl">
            <h3 className="text-xl font-extrabold text-[#0A1156]">
              Enviar pases por WhatsApp
            </h3>
            {modalWhatsApp.logPrevio && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                <div className="font-bold">
                  Enviado:{' '}
                  {new Date(modalWhatsApp.logPrevio.enviado_at).toLocaleString('es-CO')}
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
                onClick={() =>
                  descargarZip(
                    modalWhatsApp.integrantes,
                    modalWhatsApp.grupo || 'grupo_familiar'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-amber-600 text-white font-bold rounded-xl text-sm"
              >
                <FolderArchive className="w-4 h-4" />
                ZIP Grupo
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

      {modalImpresion && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50 modal-impresion-escarapelas">
          <div className="bg-white rounded-2xl p-6 max-w-5xl w-full max-h-[92vh] overflow-y-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3 no-imprimir">
              <h3 className="text-xl font-extrabold text-[#0A1156]">
                Escarapelas ({pasajerosParaImprimir.length})
              </h3>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={generandoPng}
                  onClick={() =>
                    descargarZip(
                      pasajerosParaImprimir,
                      viajeActual?.nombre || 'escarapelas'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 text-white font-bold rounded-xl"
                >
                  <FolderArchive className="w-4 h-4" />
                  Descargar ZIP
                </button>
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
                const tieneAlergia =
                  crm.alergias && String(crm.alergias).trim().toLowerCase() !== 'ninguna'
                return (
                  <div
                    key={p.id}
                    className="border-2 border-[#0A1156]/30 rounded-2xl overflow-hidden bg-white escarapela-item flex flex-col"
                  >
                    <div
                      className="px-3 py-2 text-white flex items-center justify-between gap-2"
                      style={{
                        background: 'linear-gradient(90deg, #0A1156 0%, #4C1D95 100%)',
                        borderBottom: '3px solid #0095C8'
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src="/logo.png"
                          alt="ASOATURS"
                          className="w-6 h-6 rounded bg-white p-0.5 object-contain shrink-0"
                        />
                        <span className="text-[11px] font-extrabold uppercase truncate">
                          {viajeActual?.nombre || 'ASOATURS Pass'}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold bg-white/15 px-1.5 py-0.5 rounded shrink-0">
                        QR
                      </span>
                    </div>
                    <div className="p-3 flex items-center justify-between gap-3">
                      <div className="space-y-0.5 text-xs min-w-0">
                        <div className="font-extrabold text-[#0A1156] truncate">
                          {crm.nombre_completo}
                        </div>
                        <div className="text-slate-600 font-semibold">
                          CC {crm.cedula || '-'}
                        </div>
                        <div className="text-slate-700">
                          {p.bus_asignado || 'Sin bus'} · Hab {p.habitacion || '-'}
                        </div>
                        {p.grupo_familiar && (
                          <div className="text-[11px] text-[#4C1D95] font-bold truncate">
                            Fam: {p.grupo_familiar}
                          </div>
                        )}
                        <div
                          className={`text-[11px] font-semibold ${
                            tieneAlergia ? 'text-red-700' : 'text-slate-600'
                          }`}
                        >
                          RH {crm.rh || '-'} · {crm.alergias || 'Sin alergias'}
                        </div>
                      </div>
                      <div className="shrink-0 bg-slate-50 p-1.5 border border-[#0A1156]/20 rounded-xl">
                        <QRCodeSVG value={codigo} size={82} />
                      </div>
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