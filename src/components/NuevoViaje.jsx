import { useState, useEffect, useCallback } from 'react'
import ExcelJS from 'exceljs'
import { supabase } from '../lib/supabase'
import {
  ArrowLeft,
  Calendar,
  Download,
  Upload,
  CheckCircle2,
  Save,
  Users,
  AlertCircle,
  Plus,
  X,
  Trash2,
  Edit3,
  UserPlus
} from 'lucide-react'

const CAMPOS_BASE_EXCEL = [
  { header: 'Cedula', key: 'cedula', width: 16 },
  { header: 'Nombre Completo', key: 'nombre_completo', width: 28 },
  { header: 'Telefono', key: 'telefono', width: 16 },
  { header: 'Email', key: 'email', width: 24 },
  { header: 'RH', key: 'rh', width: 8 },
  { header: 'Alergias', key: 'alergias', width: 20 },
  { header: 'Contacto Emergencia', key: 'contacto_emergencia', width: 26 },
  { header: 'Poliza Medica', key: 'poliza_medica', width: 18 },
  { header: 'Bus', key: 'bus_asignado', width: 12 },
  { header: 'Grupo Familiar', key: 'grupo_familiar', width: 20 },
  { header: 'Habitacion', key: 'habitacion', width: 14 },
  { header: 'Saldo Pendiente', key: 'saldo_pendiente', width: 16 }
]

const normalizarTexto = (v) =>
  String(v || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

const normalizarDias = (rows = []) => {
  const porFecha = new Map()
  rows.forEach((r) => {
    if (!r?.fecha_dia) return
    const fechaIso = String(r.fecha_dia).slice(0, 10)
    porFecha.set(fechaIso, {
      dia_numero: Number(r.dia_numero) || 1,
      fecha_dia: fechaIso,
      desayuno: Boolean(r.desayuno),
      refrigerio: Boolean(r.refrigerio),
      almuerzo: Boolean(r.almuerzo),
      cena: Boolean(r.cena)
    })
  })
  return Array.from(porFecha.values())
    .sort((a, b) => a.fecha_dia.localeCompare(b.fecha_dia))
    .map((d, idx) => ({ ...d, dia_numero: idx + 1 }))
}

export default function NuevoViaje({ onVolver }) {
  const [destinos, setDestinos] = useState([])
  const [cargandoDestinos, setCargandoDestinos] = useState(false)
  const [editandoId, setEditandoId] = useState(null)

  const [nombre, setNombre] = useState('')
  const [tipo, setTipo] = useState('viaje')
  const [fechaInicio, setFechaInicio] = useState('')
  const [fechaFin, setFechaFin] = useState('')
  const [controlSaldos, setControlSaldos] = useState(true)
  const [diasComidas, setDiasComidas] = useState([])

  const [excursiones, setExcursiones] = useState(['Tour', 'Acuario'])
  const [nuevaExcursion, setNuevaExcursion] = useState('')

  const [pasajeros, setPasajeros] = useState([])
  const [nombreArchivo, setNombreArchivo] = useState('')

  const [nuevoPasajero, setNuevoPasajero] = useState({
    cedula: '',
    nombre_completo: '',
    telefono: '',
    rh: '',
    alergias: 'Ninguna',
    bus_asignado: 'Bus 1',
    habitacion: '',
    saldo_pendiente: 0,
    excursiones_asignadas: []
  })

  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState(null)

  const cargarDestinos = useCallback(async () => {
    setCargandoDestinos(true)
    const { data, error } = await supabase
      .from('trips')
      .select('id, nombre, tipo, fecha_inicio, fecha_fin, control_saldos, excursiones_extras')
      .order('fecha_inicio', { ascending: false })

    if (!error && data) {
      setDestinos(data)
    }
    setCargandoDestinos(false)
  }, [])

  useEffect(() => {
    cargarDestinos()
  }, [cargarDestinos])

  useEffect(() => {
    if (!fechaInicio || !fechaFin) {
      setDiasComidas([])
      return
    }
    const inicio = new Date(fechaInicio + 'T00:00:00')
    const fin = new Date(fechaFin + 'T00:00:00')
    if (fin < inicio) {
      setDiasComidas([])
      return
    }

    setDiasComidas((prev) => {
      const mapaPrevio = new Map(prev.map((d) => [d.fecha_dia, d]))
      const lista = []
      const actual = new Date(inicio)
      let diaNum = 1

      while (actual <= fin && diaNum <= 30) {
        const iso = actual.toISOString().split('T')[0]
        const existente = mapaPrevio.get(iso)
        lista.push(
          existente
            ? { ...existente, dia_numero: diaNum }
            : {
                dia_numero: diaNum,
                fecha_dia: iso,
                desayuno: diaNum > 1,
                refrigerio: true,
                almuerzo: true,
                cena: actual < fin
              }
        )
        actual.setDate(actual.getDate() + 1)
        diaNum++
      }
      return normalizarDias(lista)
    })
  }, [fechaInicio, fechaFin])

  const limpiarFormulario = () => {
    setEditandoId(null)
    setNombre('')
    setTipo('viaje')
    setFechaInicio('')
    setFechaFin('')
    setControlSaldos(true)
    setDiasComidas([])
    setExcursiones(['Tour', 'Acuario'])
    setNuevaExcursion('')
    setPasajeros([])
    setNombreArchivo('')
  }

  const cargarDestinoParaEditar = async (trip) => {
    setMensaje(null)
    setEditandoId(trip.id)
    setNombre(trip.nombre || '')
    setTipo(trip.tipo || 'viaje')
    setFechaInicio(trip.fecha_inicio || '')
    setFechaFin(trip.fecha_fin || '')
    setControlSaldos(trip.control_saldos ?? true)

    const extras = Array.isArray(trip.excursiones_extras) ? trip.excursiones_extras : []
    setExcursiones(extras)

    const { data: sched } = await supabase
      .from('trip_schedule')
      .select('dia_numero, fecha_dia, desayuno, refrigerio, almuerzo, cena')
      .eq('trip_id', trip.id)
      .order('fecha_dia', { ascending: true })

    if (sched && sched.length > 0) {
      setDiasComidas(normalizarDias(sched))
    }

    const { data: pax } = await supabase
      .from('trip_passengers')
      .select(
        `
        bus_asignado,
        grupo_familiar,
        habitacion,
        saldo_pendiente,
        excursiones_asignadas,
        clients_crm (
          cedula,
          nombre_completo,
          telefono,
          email,
          rh,
          alergias,
          contacto_emergencia,
          poliza_medica
        )
      `
      )
      .eq('trip_id', trip.id)

    if (pax) {
      setPasajeros(
        pax.map((row) => ({
          cedula: row.clients_crm?.cedula || '',
          nombre_completo: row.clients_crm?.nombre_completo || '',
          telefono: row.clients_crm?.telefono || '',
          email: row.clients_crm?.email || '',
          rh: row.clients_crm?.rh || '',
          alergias: row.clients_crm?.alergias || 'Ninguna',
          contacto_emergencia: row.clients_crm?.contacto_emergencia || '',
          poliza_medica: row.clients_crm?.poliza_medica || '',
          bus_asignado: row.bus_asignado || 'Bus 1',
          grupo_familiar: row.grupo_familiar || '',
          habitacion: row.habitacion || '',
          saldo_pendiente: Number(row.saldo_pendiente || 0),
          excursiones_asignadas: Array.isArray(row.excursiones_asignadas)
            ? row.excursiones_asignadas
            : []
        }))
      )
    }
  }

  const eliminarDestino = async (trip) => {
    const ok = window.confirm(
      `¿Seguro que deseas eliminar el destino "${trip.nombre}"? Se borrarán su programación y pasajeros asociados.`
    )
    if (!ok) return

    setMensaje(null)
    try {
      await supabase.from('trip_passengers').delete().eq('trip_id', trip.id)
      await supabase.from('trip_schedule').delete().eq('trip_id', trip.id)
      const { error } = await supabase.from('trips').delete().eq('id', trip.id)
      if (error) throw error

      if (editandoId === trip.id) limpiarFormulario()
      await cargarDestinos()
      setMensaje({ tipo: 'ok', texto: `Destino "${trip.nombre}" eliminado.` })
    } catch (err) {
      setMensaje({ tipo: 'error', texto: `No se pudo eliminar: ${err.message}` })
    }
  }

  const agregarExcursion = () => {
    const limpia = nuevaExcursion.trim()
    if (!limpia) return
    const existe = excursiones.some((e) => normalizarTexto(e) === normalizarTexto(limpia))
    if (!existe) {
      setExcursiones((prev) => [...prev, limpia])
    }
    setNuevaExcursion('')
  }

  const quitarExcursion = (item) => {
    setExcursiones((prev) => prev.filter((e) => e !== item))
    setPasajeros((prev) =>
      prev.map((p) => ({
        ...p,
        excursiones_asignadas: (p.excursiones_asignadas || []).filter((x) => x !== item)
      }))
    )
  }

  const toggleComida = (fechaIso, campo, checked) => {
    setDiasComidas((prev) =>
      prev.map((dia) => (dia.fecha_dia === fechaIso ? { ...dia, [campo]: checked } : dia))
    )
  }

  const descargarPlantillaExcel = async () => {
    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet('Pasajeros ASOATURS')

    const columnasExtras = excursiones.map((exc, idx) => ({
      header: `Extra: ${exc}`,
      key: `extra_${idx}`,
      width: 16
    }))

    sheet.columns = [...CAMPOS_BASE_EXCEL, ...columnasExtras]

    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
    sheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF4C1D95' }
    }

    const filaEjemplo = {
      cedula: '1037600123',
      nombre_completo: 'María Fernanda Gómez',
      telefono: '3001234567',
      email: 'maria@ejemplo.com',
      rh: 'O+',
      alergias: 'Ninguna',
      contacto_emergencia: 'Carlos Gómez - 3109876543',
      poliza_medica: 'Colasistencia',
      bus_asignado: 'Bus 1',
      grupo_familiar: 'Familia Gómez',
      habitacion: '204',
      saldo_pendiente: 150000
    }
    columnasExtras.forEach((col, idx) => {
      filaEjemplo[col.key] = idx === 0 ? 'SI' : 'NO'
    })

    sheet.addRow(filaEjemplo)

    const buffer = await workbook.xlsx.writeBuffer()
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Plantilla_${(nombre || 'ASOATURS').replace(/\s+/g, '_')}.xlsx`
    a.click()
    URL.revokeObjectURL(url)
  }

  const manejarSubidaExcel = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    setMensaje(null)
    setNombreArchivo(file.name)

    try {
      const buffer = await file.arrayBuffer()
      const workbook = new ExcelJS.Workbook()
      await workbook.xlsx.load(buffer)
      const sheet = workbook.worksheets[0]

      const headers = []
      sheet.getRow(1).eachCell((cell, colNumber) => {
        headers[colNumber] = String(cell.text || '').trim()
      })

      const columnasExtraDetectadas = []
      const lista = []

      sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return

        const cedula = String(row.getCell(1).text || '').trim()
        const nombreCompleto = String(row.getCell(2).text || '').trim()
        if (!cedula || !nombreCompleto) return

        const saldoNum =
          Number(String(row.getCell(12).value || '0').replace(/[^0-9.-]/g, '')) || 0

        const asignadas = []
        headers.forEach((h, colNumber) => {
          if (colNumber <= 12 || !h) return
          const nombreExtra = h.replace(/^extra:\s*/i, '').trim()
          const valor = normalizarTexto(row.getCell(colNumber).text)
          if (['si', 'sí', 'x', '1', 'true', 'yes'].includes(valor)) {
            asignadas.push(nombreExtra)
            if (!columnasExtraDetectadas.includes(nombreExtra)) {
              columnasExtraDetectadas.push(nombreExtra)
            }
          }
        })

        lista.push({
          cedula,
          nombre_completo: nombreCompleto,
          telefono: String(row.getCell(3).text || '').trim(),
          email: String(row.getCell(4).text || '').trim(),
          rh: String(row.getCell(5).text || '').trim(),
          alergias: String(row.getCell(6).text || 'Ninguna').trim() || 'Ninguna',
          contacto_emergencia: String(row.getCell(7).text || '').trim(),
          poliza_medica: String(row.getCell(8).text || '').trim(),
          bus_asignado: String(row.getCell(9).text || 'Bus 1').trim() || 'Bus 1',
          grupo_familiar: String(row.getCell(10).text || '').trim(),
          habitacion: String(row.getCell(11).text || '').trim(),
          saldo_pendiente: saldoNum,
          excursiones_asignadas: asignadas
        })
      })

      if (columnasExtraDetectadas.length > 0) {
        setExcursiones((prev) => {
          const set = new Set(prev)
          columnasExtraDetectadas.forEach((c) => set.add(c))
          return Array.from(set)
        })
      }

      setPasajeros((prev) => {
        const mapa = new Map(prev.map((p) => [p.cedula, p]))
        lista.forEach((p) => mapa.set(p.cedula, p))
        return Array.from(mapa.values())
      })
    } catch (err) {
      console.error(err)
      setMensaje({
        tipo: 'error',
        texto: 'No se pudo leer el Excel. Verifica que sea un archivo .xlsx válido.'
      })
    }
  }

  const toggleExcursionPasajero = (index, exc) => {
    setPasajeros((prev) =>
      prev.map((p, i) => {
        if (i !== index) return p
        const actuales = p.excursiones_asignadas || []
        const tiene = actuales.includes(exc)
        return {
          ...p,
          excursiones_asignadas: tiene
            ? actuales.filter((x) => x !== exc)
            : [...actuales, exc]
        }
      })
    )
  }

  const agregarPasajeroUltimoMomento = () => {
    if (!nuevoPasajero.cedula.trim() || !nuevoPasajero.nombre_completo.trim()) {
      setMensaje({
        tipo: 'error',
        texto: 'Para agregar un pasajero de último momento necesitas al menos Cédula y Nombre.'
      })
      return
    }

    const item = {
      ...nuevoPasajero,
      cedula: nuevoPasajero.cedula.trim(),
      nombre_completo: nuevoPasajero.nombre_completo.trim(),
      saldo_pendiente: Number(nuevoPasajero.saldo_pendiente || 0)
    }

    setPasajeros((prev) => {
      const sinDuplicado = prev.filter((p) => p.cedula !== item.cedula)
      return [...sinDuplicado, item]
    })

    setNuevoPasajero({
      cedula: '',
      nombre_completo: '',
      telefono: '',
      rh: '',
      alergias: 'Ninguna',
      bus_asignado: 'Bus 1',
      habitacion: '',
      saldo_pendiente: 0,
      excursiones_asignadas: []
    })
  }

  const eliminarPasajeroLista = (cedula) => {
    setPasajeros((prev) => prev.filter((p) => p.cedula !== cedula))
  }

  const guardarViaje = async (e) => {
    e.preventDefault()
    setMensaje(null)

    const diasLimpios = normalizarDias(diasComidas)
    if (!nombre.trim() || !fechaInicio || !fechaFin || diasLimpios.length === 0) {
      setMensaje({
        tipo: 'error',
        texto: 'Completa el nombre del destino y unas fechas válidas.'
      })
      return
    }

    setGuardando(true)
    try {
      let tripId = editandoId

      if (editandoId) {
        const { error: updError } = await supabase
          .from('trips')
          .update({
            nombre: nombre.trim(),
            tipo,
            fecha_inicio: fechaInicio,
            fecha_fin: fechaFin,
            dias_duracion: diasLimpios.length,
            control_saldos: controlSaldos,
            excursiones_extras: excursiones
          })
          .eq('id', editandoId)

        if (updError) throw updError

        const { error: delSchedError } = await supabase
          .from('trip_schedule')
          .delete()
          .eq('trip_id', editandoId)
        if (delSchedError) throw delSchedError
      } else {
        const { data: trip, error: tripError } = await supabase
          .from('trips')
          .insert({
            nombre: nombre.trim(),
            tipo,
            fecha_inicio: fechaInicio,
            fecha_fin: fechaFin,
            dias_duracion: diasLimpios.length,
            control_saldos: controlSaldos,
            excursiones_extras: excursiones,
            estado: 'activo'
          })
          .select()
          .single()

        if (tripError) throw tripError
        tripId = trip.id
      }

      const scheduleRows = diasLimpios.map((d) => ({
        trip_id: tripId,
        dia_numero: d.dia_numero,
        fecha_dia: d.fecha_dia,
        desayuno: d.desayuno,
        refrigerio: d.refrigerio,
        almuerzo: d.almuerzo,
        cena: d.cena
      }))

      const { error: schedError } = await supabase.from('trip_schedule').insert(scheduleRows)
      if (schedError) throw schedError

      if (pasajeros.length > 0) {
        const crmRows = pasajeros.map((p) => ({
          cedula: p.cedula,
          nombre_completo: p.nombre_completo,
          telefono: p.telefono || '',
          email: p.email || '',
          rh: p.rh || '',
          alergias: p.alergias || 'Ninguna',
          contacto_emergencia: p.contacto_emergencia || '',
          poliza_medica: p.poliza_medica || '',
          updated_at: new Date().toISOString()
        }))

        const { data: clientesGuardados, error: crmError } = await supabase
          .from('clients_crm')
          .upsert(crmRows, { onConflict: 'cedula' })
          .select('id, cedula')

        if (crmError) throw crmError

        const mapaClientes = new Map(clientesGuardados.map((c) => [c.cedula, c.id]))

        const { error: delPaxError } = await supabase
          .from('trip_passengers')
          .delete()
          .eq('trip_id', tripId)
        if (delPaxError) throw delPaxError

        const pasajerosViajeRows = pasajeros
          .filter((p) => mapaClientes.has(p.cedula))
          .map((p) => ({
            trip_id: tripId,
            client_id: mapaClientes.get(p.cedula),
            bus_asignado: p.bus_asignado || 'Bus 1',
            grupo_familiar: p.grupo_familiar || '',
            habitacion: p.habitacion || '',
            saldo_pendiente: Number(p.saldo_pendiente || 0),
            saldo_pagado: Number(p.saldo_pendiente || 0) <= 0,
            excursiones_asignadas: p.excursiones_asignadas || []
          }))

        const { error: passError } = await supabase
          .from('trip_passengers')
          .insert(pasajerosViajeRows)
        if (passError) throw passError
      }

      setDiasComidas(diasLimpios)
      await cargarDestinos()
      setMensaje({
        tipo: 'ok',
        texto: editandoId
          ? `Destino "${nombre.trim()}" actualizado con ${pasajeros.length} pasajeros.`
          : `Destino "${nombre.trim()}" creado con ${diasLimpios.length} días y ${pasajeros.length} pasajeros.`
      })
    } catch (err) {
      console.error(err)
      setMensaje({ tipo: 'error', texto: `Error al guardar: ${err.message}` })
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={onVolver}
          className="inline-flex items-center gap-2 px-5 py-3 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-xl text-lg transition"
        >
          <ArrowLeft className="w-5 h-5" />
          Volver al Menú Principal
        </button>

        {editandoId && (
          <button
            type="button"
            onClick={limpiarFormulario}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-purple-100 hover:bg-purple-200 text-[#4C1D95] font-bold rounded-xl transition"
          >
            <Plus className="w-5 h-5" />
            Crear Destino Nuevo
          </button>
        )}
      </div>

      {/* DESTINOS GUARDADOS */}
      <div className="bg-white p-6 rounded-2xl border-2 border-slate-200 shadow-sm space-y-3">
        <h3 className="text-xl font-extrabold text-[#0A1156]">
          Destinos Guardados (Modificar, Agregar Pasajeros o Eliminar)
        </h3>
        {cargandoDestinos ? (
          <p className="text-slate-500">Cargando destinos...</p>
        ) : destinos.length === 0 ? (
          <p className="text-slate-500">Aún no hay destinos creados.</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {destinos.map((d) => (
              <div
                key={d.id}
                className="py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <span className="font-bold text-lg text-[#0A1156]">{d.nombre}</span>
                  <span className="ml-3 text-sm text-slate-500">
                    {d.fecha_inicio} → {d.fecha_fin}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => cargarDestinoParaEditar(d)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-sky-100 hover:bg-sky-200 text-[#0A1156] font-bold rounded-lg text-sm"
                  >
                    <Edit3 className="w-4 h-4" />
                    Modificar
                  </button>
                  <button
                    type="button"
                    onClick={() => eliminarDestino(d)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-red-100 hover:bg-red-200 text-red-700 font-bold rounded-lg text-sm"
                  >
                    <Trash2 className="w-4 h-4" />
                    Eliminar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <form onSubmit={guardarViaje} className="space-y-6">
        {/* 1. DATOS DEL DESTINO */}
        <div className="bg-white p-6 md:p-8 rounded-2xl border-2 border-slate-200 shadow-sm space-y-5">
          <div className="flex items-center gap-3 border-b pb-4">
            <Calendar className="w-7 h-7 text-[#4C1D95]" />
            <h2 className="text-2xl font-extrabold text-[#0A1156]">
              {editandoId ? 'Editando Destino Existente' : '1. Nuevo Viaje / Evento'}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="md:col-span-2">
              <label className="block text-base font-bold text-slate-700 mb-2">
                Nombre del Destino o Evento
              </label>
              <input
                type="text"
                required
                placeholder="Ej: Excursión Tolú y Coveñas"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className="w-full px-4 py-3 text-lg border-2 border-slate-300 rounded-xl focus:border-[#4C1D95] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-base font-bold text-slate-700 mb-2">Tipo</label>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value)}
                className="w-full px-4 py-3 text-lg border-2 border-slate-300 rounded-xl bg-white"
              >
                <option value="viaje">Viaje / Excursión</option>
                <option value="evento">Evento / Pasadía</option>
              </select>
            </div>

            <div className="flex items-center pt-6">
              <label className="flex items-center gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={controlSaldos}
                  onChange={(e) => setControlSaldos(e.target.checked)}
                  className="w-6 h-6 accent-[#4C1D95]"
                />
                <span className="text-lg font-bold text-slate-700">
                  Activar control de saldos pendientes
                </span>
              </label>
            </div>

            <div>
              <label className="block text-base font-bold text-slate-700 mb-2">
                Fecha de Inicio
              </label>
              <input
                type="date"
                required
                value={fechaInicio}
                onChange={(e) => setFechaInicio(e.target.value)}
                className="w-full px-4 py-3 text-lg border-2 border-slate-300 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-base font-bold text-slate-700 mb-2">
                Fecha de Fin
              </label>
              <input
                type="date"
                required
                min={fechaInicio}
                value={fechaFin}
                onChange={(e) => setFechaFin(e.target.value)}
                className="w-full px-4 py-3 text-lg border-2 border-slate-300 rounded-xl"
              />
            </div>
          </div>

          {/* EXCURSIONES ADICIONALES */}
          <div className="pt-4 border-t space-y-3">
            <label className="block text-base font-bold text-[#0A1156]">
              Excursiones o Eventos Adicionales (se agregan a la plantilla Excel)
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={nuevaExcursion}
                onChange={(e) => setNuevaExcursion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    agregarExcursion()
                  }
                }}
                placeholder="Ej: Tour Islas, Acuario, Chiva, Canopy..."
                className="flex-1 min-w-[220px] px-4 py-2.5 border-2 border-slate-300 rounded-xl text-base"
              />
              <button
                type="button"
                onClick={agregarExcursion}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#4C1D95] hover:bg-purple-900 text-white font-bold rounded-xl"
              >
                <Plus className="w-5 h-5" />
                Agregar
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {excursiones.map((exc) => (
                <span
                  key={exc}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-purple-100 text-[#4C1D95] font-bold rounded-full text-sm"
                >
                  {exc}
                  <button
                    type="button"
                    onClick={() => quitarExcursion(exc)}
                    aria-label={`Quitar ${exc}`}
                    className="hover:text-red-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* 2. COMIDAS POR DÍA */}
        {diasComidas.length > 0 && (
          <div className="bg-white p-6 md:p-8 rounded-2xl border-2 border-slate-200 shadow-sm space-y-4">
            <h2 className="text-2xl font-extrabold text-[#0A1156]">
              2. Alimentación Incluida ({diasComidas.length}{' '}
              {diasComidas.length === 1 ? 'día' : 'días'})
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-[#0A1156]">
                    <th className="p-3 rounded-tl-xl">Día / Fecha</th>
                    <th className="p-3 text-center">Desayuno</th>
                    <th className="p-3 text-center">Refrigerio</th>
                    <th className="p-3 text-center">Almuerzo</th>
                    <th className="p-3 text-center rounded-tr-xl">Cena</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {diasComidas.map((dia) => (
                    <tr key={dia.fecha_dia}>
                      <td className="p-3 font-bold">
                        Día {dia.dia_numero}{' '}
                        <span className="font-normal text-slate-500 text-sm">({dia.fecha_dia})</span>
                      </td>
                      {['desayuno', 'refrigerio', 'almuerzo', 'cena'].map((campo) => (
                        <td key={campo} className="p-3 text-center">
                          <input
                            type="checkbox"
                            checked={Boolean(dia[campo])}
                            onChange={(e) => toggleComida(dia.fecha_dia, campo, e.target.checked)}
                            className="w-6 h-6 accent-[#4C1D95] cursor-pointer"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 3. EXCEL + PASAJEROS DE ÚLTIMO MOMENTO */}
        <div className="bg-white p-6 md:p-8 rounded-2xl border-2 border-slate-200 shadow-sm space-y-6">
          <div className="flex items-center gap-3 border-b pb-4">
            <Users className="w-7 h-7 text-[#0095C8]" />
            <h2 className="text-2xl font-extrabold text-[#0A1156]">
              3. Pasajeros ({pasajeros.length}) — Excel o Último Momento
            </h2>
          </div>

          <div className="flex flex-wrap gap-4">
            <button
              type="button"
              onClick={descargarPlantillaExcel}
              className="inline-flex items-center gap-2 px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-lg"
            >
              <Download className="w-5 h-5" />
              Descargar Plantilla Excel (.xlsx)
            </button>

            <label className="inline-flex items-center gap-2 px-5 py-3 bg-[#0095C8] hover:bg-sky-700 text-white font-bold rounded-xl text-lg cursor-pointer">
              <Upload className="w-5 h-5" />
              Subir / Fusionar Excel
              <input
                type="file"
                accept=".xlsx"
                onChange={manejarSubidaExcel}
                className="hidden"
              />
            </label>
          </div>

          {nombreArchivo && (
            <p className="text-sm font-semibold text-[#0095C8]">
              Último archivo importado: {nombreArchivo}
            </p>
          )}

          {/* Agregar pasajero de último momento */}
          <div className="p-4 bg-slate-50 border-2 border-slate-200 rounded-2xl space-y-3">
            <div className="flex items-center gap-2 font-bold text-[#0A1156]">
              <UserPlus className="w-5 h-5 text-[#4C1D95]" />
              Agregar Pasajero de Último Momento
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <input
                type="text"
                placeholder="Cédula *"
                value={nuevoPasajero.cedula}
                onChange={(e) => setNuevoPasajero({ ...nuevoPasajero, cedula: e.target.value })}
                className="px-3 py-2 border rounded-xl bg-white"
              />
              <input
                type="text"
                placeholder="Nombre completo *"
                value={nuevoPasajero.nombre_completo}
                onChange={(e) =>
                  setNuevoPasajero({ ...nuevoPasajero, nombre_completo: e.target.value })
                }
                className="px-3 py-2 border rounded-xl bg-white"
              />
              <input
                type="text"
                placeholder="Bus (Ej: Bus 1)"
                value={nuevoPasajero.bus_asignado}
                onChange={(e) =>
                  setNuevoPasajero({ ...nuevoPasajero, bus_asignado: e.target.value })
                }
                className="px-3 py-2 border rounded-xl bg-white"
              />
              <input
                type="text"
                placeholder="Habitación"
                value={nuevoPasajero.habitacion}
                onChange={(e) => setNuevoPasajero({ ...nuevoPasajero, habitacion: e.target.value })}
                className="px-3 py-2 border rounded-xl bg-white"
              />
              <input
                type="text"
                placeholder="Teléfono"
                value={nuevoPasajero.telefono}
                onChange={(e) => setNuevoPasajero({ ...nuevoPasajero, telefono: e.target.value })}
                className="px-3 py-2 border rounded-xl bg-white"
              />
              <input
                type="text"
                placeholder="RH"
                value={nuevoPasajero.rh}
                onChange={(e) => setNuevoPasajero({ ...nuevoPasajero, rh: e.target.value })}
                className="px-3 py-2 border rounded-xl bg-white"
              />
              <input
                type="text"
                placeholder="Alergias"
                value={nuevoPasajero.alergias}
                onChange={(e) => setNuevoPasajero({ ...nuevoPasajero, alergias: e.target.value })}
                className="px-3 py-2 border rounded-xl bg-white"
              />
              <input
                type="number"
                placeholder="Saldo pendiente"
                value={nuevoPasajero.saldo_pendiente}
                onChange={(e) =>
                  setNuevoPasajero({ ...nuevoPasajero, saldo_pendiente: e.target.value })
                }
                className="px-3 py-2 border rounded-xl bg-white"
              />
            </div>

            {excursiones.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <span className="text-sm font-bold text-slate-600">Extras:</span>
                {excursiones.map((exc) => {
                  const marcado = nuevoPasajero.excursiones_asignadas.includes(exc)
                  return (
                    <label
                      key={exc}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={marcado}
                        onChange={() =>
                          setNuevoPasajero((prev) => ({
                            ...prev,
                            excursiones_asignadas: marcado
                              ? prev.excursiones_asignadas.filter((x) => x !== exc)
                              : [...prev.excursiones_asignadas, exc]
                          }))
                        }
                        className="accent-[#4C1D95]"
                      />
                      {exc}
                    </label>
                  )
                })}
              </div>
            )}

            <button
              type="button"
              onClick={agregarPasajeroUltimoMomento}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#4C1D95] hover:bg-purple-900 text-white font-bold rounded-xl text-sm"
            >
              <Plus className="w-4 h-4" />
              Añadir al Listado
            </button>
          </div>

          {pasajeros.length > 0 && (
            <div className="overflow-x-auto border rounded-xl">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-100 text-[#0A1156]">
                  <tr>
                    <th className="p-3">Pasajero</th>
                    <th className="p-3">Bus / Hab.</th>
                    <th className="p-3">Saldo</th>
                    {excursiones.map((exc) => (
                      <th key={exc} className="p-3 text-center">
                        {exc}
                      </th>
                    ))}
                    <th className="p-3 text-center">Quitar</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {pasajeros.map((p, idx) => (
                    <tr key={p.cedula}>
                      <td className="p-3">
                        <div className="font-bold text-slate-900">{p.nombre_completo}</div>
                        <div className="text-xs text-slate-500">CC {p.cedula}</div>
                      </td>
                      <td className="p-3">
                        {p.bus_asignado} {p.habitacion ? `· Hab ${p.habitacion}` : ''}
                      </td>
                      <td className="p-3">
                        ${Number(p.saldo_pendiente || 0).toLocaleString('es-CO')}
                      </td>
                      {excursiones.map((exc) => (
                        <td key={exc} className="p-3 text-center">
                          <input
                            type="checkbox"
                            checked={(p.excursiones_asignadas || []).includes(exc)}
                            onChange={() => toggleExcursionPasajero(idx, exc)}
                            className="w-4 h-4 accent-[#4C1D95] cursor-pointer"
                          />
                        </td>
                      ))}
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => eliminarPasajeroLista(p.cedula)}
                          className="text-red-600 hover:text-red-800"
                        >
                          <Trash2 className="w-4 h-4 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {mensaje && (
          <div
            className={`p-5 rounded-2xl border-2 flex items-center gap-3 text-lg font-bold ${
              mensaje.tipo === 'ok'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-red-50 border-red-300 text-red-800'
            }`}
          >
            {mensaje.tipo === 'ok' ? (
              <CheckCircle2 className="w-7 h-7 shrink-0" />
            ) : (
              <AlertCircle className="w-7 h-7 shrink-0" />
            )}
            <span>{mensaje.texto}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={guardando}
          className="w-full py-5 bg-[#4C1D95] hover:bg-purple-900 disabled:opacity-50 text-white text-2xl font-extrabold rounded-2xl shadow-md flex items-center justify-center gap-3 transition"
        >
          <Save className="w-7 h-7" />
          {guardando
            ? 'Guardando en Supabase...'
            : editandoId
              ? 'Guardar Cambios del Destino'
              : 'Guardar Viaje y Pasajeros'}
        </button>
      </form>
    </div>
  )
}