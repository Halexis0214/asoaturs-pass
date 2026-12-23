import { useEffect, useState, useCallback, useMemo } from 'react'
import ExcelJS from 'exceljs'
import { supabase } from '../lib/supabase'
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  HeartPulse,
  MapPin,
  Phone,
  Search,
  UserCheck,
  Users,
  X
} from 'lucide-react'

export default function ClientesCrm({ onVolver }) {
  const [clientes, setClientes] = useState([])
  const [historialPorCliente, setHistorialPorCliente] = useState({})
  const [busqueda, setBusqueda] = useState('')
  const [soloAlertasMedicas, setSoloAlertasMedicas] = useState(false)
  const [clienteSeleccionado, setClienteSeleccionado] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [errorMsg, setErrorMsg] = useState(null)

  const cargarDatosCrm = useCallback(async () => {
    setCargando(true)
    setErrorMsg(null)

    try {
      const { data: crmData, error: crmError } = await supabase
        .from('clients_crm')
        .select(
          `
          id,
          cedula,
          nombre_completo,
          telefono,
          email,
          rh,
          alergias,
          contacto_emergencia,
          poliza_medica,
          updated_at
        `
        )
        .order('nombre_completo', { ascending: true })

      if (crmError) throw crmError

      const { data: paxData, error: paxError } = await supabase
        .from('trip_passengers')
        .select(
          `
          client_id,
          bus_asignado,
          habitacion,
          saldo_pendiente,
          saldo_pagado,
          check_in,
          trips (
            id,
            nombre,
            fecha_inicio,
            fecha_fin
          )
        `
        )

      if (paxError) throw paxError

      const mapaHistorial = {}
      ;(paxData || []).forEach((row) => {
        if (!row.client_id) return
        if (!mapaHistorial[row.client_id]) {
          mapaHistorial[row.client_id] = []
        }
        mapaHistorial[row.client_id].push(row)
      })

      setClientes(crmData || [])
      setHistorialPorCliente(mapaHistorial)
    } catch (err) {
      console.error(err)
      setErrorMsg(`No se pudo cargar el CRM: ${err.message}`)
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    cargarDatosCrm()
  }, [cargarDatosCrm])

  const tieneAlertaMedica = (cliente) => {
    const alergia = String(cliente.alergias || '').trim().toLowerCase()
    return Boolean(alergia && alergia !== 'ninguna' && alergia !== 'no' && alergia !== 'na')
  }

  const clientesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return clientes.filter((c) => {
      if (soloAlertasMedicas && !tieneAlertaMedica(c)) return false
      if (!q) return true
      const nombre = String(c.nombre_completo || '').toLowerCase()
      const cedula = String(c.cedula || '').toLowerCase()
      const tel = String(c.telefono || '').toLowerCase()
      const alergias = String(c.alergias || '').toLowerCase()
      return nombre.includes(q) || cedula.includes(q) || tel.includes(q) || alergias.includes(q)
    })
  }, [clientes, busqueda, soloAlertasMedicas])

  const metricas = useMemo(() => {
    const totalClientes = clientes.length
    const conAlertas = clientes.filter(tieneAlertaMedica).length
    const conPoliza = clientes.filter((c) => Boolean(String(c.poliza_medica || '').trim())).length
    const viajesTotales = Object.values(historialPorCliente).reduce(
      (acc, arr) => acc + arr.length,
      0
    )
    return { totalClientes, conAlertas, conPoliza, viajesTotales }
  }, [clientes, historialPorCliente])

  const exportarExcelCrm = async () => {
    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet('CRM Clientes ASOATURS')

    sheet.columns = [
      { header: 'Cédula', key: 'cedula', width: 16 },
      { header: 'Nombre Completo', key: 'nombre_completo', width: 28 },
      { header: 'Teléfono', key: 'telefono', width: 16 },
      { header: 'Email', key: 'email', width: 24 },
      { header: 'RH', key: 'rh', width: 8 },
      { header: 'Alergias', key: 'alergias', width: 24 },
      { header: 'Contacto Emergencia', key: 'contacto_emergencia', width: 28 },
      { header: 'Póliza Médica', key: 'poliza_medica', width: 20 },
      { header: 'Viajes Realizados', key: 'viajes_count', width: 18 }
    ]

    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
    sheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0A1156' }
    }

    clientesFiltrados.forEach((c) => {
      sheet.addRow({
        cedula: c.cedula || '',
        nombre_completo: c.nombre_completo || '',
        telefono: c.telefono || '',
        email: c.email || '',
        rh: c.rh || '',
        alergias: c.alergias || 'Ninguna',
        contacto_emergencia: c.contacto_emergencia || '',
        poliza_medica: c.poliza_medica || '',
        viajes_count: (historialPorCliente[c.id] || []).length
      })
    })

    const buffer = await workbook.xlsx.writeBuffer()
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `CRM_Clientes_ASOATURS_${new Date().toISOString().slice(0, 10)}.xlsx`
    a.click()
    URL.revokeObjectURL(url)
  }

  const historialSeleccionado = clienteSeleccionado
    ? historialPorCliente[clienteSeleccionado.id] || []
    : []

  return (
    <div className="space-y-6">
      {/* Barra superior */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={onVolver}
          className="inline-flex items-center gap-2 px-5 py-3 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-xl text-lg transition"
        >
          <ArrowLeft className="w-5 h-5" />
          Volver al Menú Principal
        </button>

        <button
          type="button"
          onClick={exportarExcelCrm}
          className="inline-flex items-center gap-2 px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition"
        >
          <Download className="w-5 h-5" />
          Exportar CRM (.xlsx)
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border-2 border-slate-200">
          <div className="flex items-center gap-2 text-slate-500 text-sm font-bold">
            <Users className="w-4 h-4 text-[#0A1156]" />
            Clientes Registrados
          </div>
          <div className="text-3xl font-extrabold text-[#0A1156] mt-1">
            {metricas.totalClientes}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border-2 border-slate-200">
          <div className="flex items-center gap-2 text-slate-500 text-sm font-bold">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            Alertas Médicas
          </div>
          <div className="text-3xl font-extrabold text-amber-600 mt-1">
            {metricas.conAlertas}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border-2 border-slate-200">
          <div className="flex items-center gap-2 text-slate-500 text-sm font-bold">
            <HeartPulse className="w-4 h-4 text-rose-600" />
            Con Póliza Médica
          </div>
          <div className="text-3xl font-extrabold text-[#0A1156] mt-1">
            {metricas.conPoliza}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border-2 border-slate-200">
          <div className="flex items-center gap-2 text-slate-500 text-sm font-bold">
            <MapPin className="w-4 h-4 text-[#4C1D95]" />
            Participaciones
          </div>
          <div className="text-3xl font-extrabold text-[#4C1D95] mt-1">
            {metricas.viajesTotales}
          </div>
        </div>
      </div>

      {/* Buscador y filtros */}
      <div className="bg-white p-6 rounded-2xl border-2 border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, cédula, teléfono o alergia..."
            className="w-full pl-11 pr-4 py-2.5 border-2 border-slate-300 rounded-xl font-medium"
          />
        </div>

        <label className="inline-flex items-center gap-2.5 cursor-pointer select-none font-bold text-slate-700">
          <input
            type="checkbox"
            checked={soloAlertasMedicas}
            onChange={(e) => setSoloAlertasMedicas(e.target.checked)}
            className="w-5 h-5 accent-amber-600"
          />
          Solo alertas médicas
        </label>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-50 border-2 border-red-200 text-red-800 font-bold">
          {errorMsg}
        </div>
      )}

      {/* Tabla de clientes */}
      <div className="bg-white rounded-2xl border-2 border-slate-200 overflow-hidden">
        {cargando ? (
          <p className="p-6 text-slate-500">Cargando base de clientes...</p>
        ) : clientesFiltrados.length === 0 ? (
          <p className="p-6 text-slate-500">No hay clientes que coincidan con el filtro.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100 text-[#0A1156]">
                <tr>
                  <th className="p-3">Pasajero</th>
                  <th className="p-3">Contacto</th>
                  <th className="p-3">Ficha Médica</th>
                  <th className="p-3 text-center">Viajes</th>
                  <th className="p-3 text-center">Historial</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {clientesFiltrados.map((c) => {
                  const alerta = tieneAlertaMedica(c)
                  const viajesCliente = historialPorCliente[c.id] || []
                  return (
                    <tr key={c.id} className={alerta ? 'bg-amber-50/40' : ''}>
                      <td className="p-3">
                        <div className="font-bold text-slate-900 flex items-center gap-2">
                          {c.nombre_completo}
                          {alerta && (
                            <span className="px-2 py-0.5 text-[11px] font-extrabold rounded-full bg-amber-100 text-amber-800">
                              Alerta
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">CC {c.cedula}</div>
                      </td>
                      <td className="p-3 text-xs">
                        <div className="font-semibold text-slate-800">{c.telefono || '-'}</div>
                        <div className="text-slate-500">{c.email || 'Sin correo'}</div>
                      </td>
                      <td className="p-3 text-xs">
                        <div>
                          <span className="font-bold">RH:</span> {c.rh || '-'} ·{' '}
                          <span className="font-bold">Alergias:</span> {c.alergias || 'Ninguna'}
                        </div>
                        <div className="text-slate-500">
                          Emergencia: {c.contacto_emergencia || '-'}
                        </div>
                      </td>
                      <td className="p-3 text-center font-extrabold text-[#4C1D95]">
                        {viajesCliente.length}
                      </td>
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => setClienteSeleccionado(c)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-sky-100 text-[#0A1156] hover:bg-sky-200"
                        >
                          <UserCheck className="w-4 h-4" />
                          Ver ficha
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal de ficha e historial */}
      {clienteSeleccionado && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 max-w-xl w-full space-y-5 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b pb-3">
              <div>
                <h3 className="text-2xl font-extrabold text-[#0A1156]">
                  {clienteSeleccionado.nombre_completo}
                </h3>
                <p className="text-sm text-slate-500">CC {clienteSeleccionado.cedula}</p>
              </div>
              <button
                type="button"
                onClick={() => setClienteSeleccionado(null)}
                className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="p-3 rounded-xl bg-slate-50 border">
                <div className="text-xs font-bold text-slate-500 flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5" /> Teléfono / Correo
                </div>
                <div className="font-bold text-slate-900 mt-1">
                  {clienteSeleccionado.telefono || '-'}
                </div>
                <div className="text-xs text-slate-600">
                  {clienteSeleccionado.email || 'Sin correo'}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                <div className="text-xs font-bold text-amber-800 flex items-center gap-1">
                  <HeartPulse className="w-3.5 h-3.5" /> Datos Médicos
                </div>
                <div className="font-bold text-slate-900 mt-1">
                  RH: {clienteSeleccionado.rh || '-'} · Póliza:{' '}
                  {clienteSeleccionado.poliza_medica || '-'}
                </div>
                <div className="text-xs text-amber-900">
                  Alergias: {clienteSeleccionado.alergias || 'Ninguna'}
                </div>
              </div>

              <div className="sm:col-span-2 p-3 rounded-xl bg-slate-50 border">
                <div className="text-xs font-bold text-slate-500">Contacto de Emergencia</div>
                <div className="font-bold text-slate-900 mt-1">
                  {clienteSeleccionado.contacto_emergencia || 'No registrado'}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-extrabold text-[#0A1156]">
                Historial de Viajes ({historialSeleccionado.length})
              </h4>
              {historialSeleccionado.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Este cliente aún no tiene viajes asociados.
                </p>
              ) : (
                <div className="divide-y border rounded-xl">
                  {historialSeleccionado.map((h, i) => (
                    <div
                      key={`${h.trips?.id || i}-${i}`}
                      className="p-3 flex flex-wrap items-center justify-between gap-2 text-sm"
                    >
                      <div>
                        <div className="font-bold text-slate-900">
                          {h.trips?.nombre || 'Destino'}
                        </div>
                        <div className="text-xs text-slate-500">
                          {h.trips?.fecha_inicio} → {h.trips?.fecha_fin} ·{' '}
                          {h.bus_asignado || 'Sin bus'}
                          {h.habitacion ? ` · Hab ${h.habitacion}` : ''}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                          h.check_in
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {h.check_in ? 'A bordo' : 'Registrado'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setClienteSeleccionado(null)}
              className="w-full py-2.5 bg-[#0A1156] hover:bg-slate-900 text-white font-bold rounded-xl"
            >
              Cerrar Ficha
            </button>
          </div>
        </div>
      )}
    </div>
  )
}