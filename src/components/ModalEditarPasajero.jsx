import { useEffect, useState } from 'react'
import { Save, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

export default function ModalEditarPasajero({
  pasajero,
  toursViaje = [],
  onCerrar,
  onGuardado
}) {
  const crm = pasajero?.clients_crm || {}

  const [form, setForm] = useState({
    nombre_completo: '',
    cedula: '',
    telefono: '',
    email: '',
    rh: '',
    alergias: 'Ninguna',
    contacto_emergencia: '',
    poliza_medica: '',
    bus_asignado: 'Bus 1',
    grupo_familiar: '',
    habitacion: '',
    saldo_pendiente: 0,
    excursiones_asignadas: []
  })
  const [guardando, setGuardando] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    if (!pasajero) return
    const datosCrm = pasajero.clients_crm || {}
    setForm({
      nombre_completo: datosCrm.nombre_completo || '',
      cedula: datosCrm.cedula || '',
      telefono: datosCrm.telefono || '',
      email: datosCrm.email || '',
      rh: datosCrm.rh || '',
      alergias: datosCrm.alergias || 'Ninguna',
      contacto_emergencia: datosCrm.contacto_emergencia || '',
      poliza_medica: datosCrm.poliza_medica || '',
      bus_asignado: pasajero.bus_asignado || 'Bus 1',
      grupo_familiar: pasajero.grupo_familiar || '',
      habitacion: pasajero.habitacion || '',
      saldo_pendiente: Number(pasajero.saldo_pendiente || 0),
      excursiones_asignadas: Array.isArray(pasajero.excursiones_asignadas)
        ? [...pasajero.excursiones_asignadas]
        : []
    })
    setErrorMsg('')
  }, [pasajero])

  if (!pasajero) return null

  const toggleTour = (tour) => {
    setForm((prev) => {
      const actuales = prev.excursiones_asignadas || []
      const existe = actuales.includes(tour)
      return {
        ...prev,
        excursiones_asignadas: existe
          ? actuales.filter((item) => item !== tour)
          : [...actuales, tour]
      }
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorMsg('')

    const nombreLimpio = form.nombre_completo.trim()
    const cedulaLimpia = form.cedula.trim()
    if (!nombreLimpio || !cedulaLimpia) {
      setErrorMsg('Nombre completo y cédula son obligatorios.')
      return
    }

    setGuardando(true)
    try {
      if (crm.id) {
        const { error: errCrm } = await supabase
          .from('clients_crm')
          .update({
            nombre_completo: nombreLimpio,
            cedula: cedulaLimpia,
            telefono: form.telefono.trim(),
            email: form.email.trim(),
            rh: form.rh.trim(),
            alergias: form.alergias.trim() || 'Ninguna',
            contacto_emergencia: form.contacto_emergencia.trim(),
            poliza_medica: form.poliza_medica.trim(),
            updated_at: new Date().toISOString()
          })
          .eq('id', crm.id)

        if (errCrm) throw errCrm
      }

      const saldoNum = Number(form.saldo_pendiente || 0)
      const { error: errPax } = await supabase
        .from('trip_passengers')
        .update({
          bus_asignado: form.bus_asignado.trim() || 'Bus 1',
          grupo_familiar: form.grupo_familiar.trim(),
          habitacion: form.habitacion.trim(),
          saldo_pendiente: saldoNum,
          saldo_pagado: saldoNum <= 0,
          excursiones_asignadas: form.excursiones_asignadas || []
        })
        .eq('id', pasajero.id)

      if (errPax) throw errPax

      await onGuardado?.()
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo actualizar el pasajero.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl p-6 max-w-lg w-full max-h-[92vh] overflow-y-auto space-y-4 shadow-xl"
      >
        <div className="flex items-center justify-between border-b pb-3">
          <h3 className="text-xl font-extrabold text-[#0A1156]">Editar Pasajero</h3>
          <button
            type="button"
            onClick={onCerrar}
            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-bold">
            {errorMsg}
          </div>
        )}

        <div className="space-y-3">
          <div className="text-xs font-extrabold uppercase text-[#4C1D95]">
            Datos personales (CRM)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Nombre completo *
              </label>
              <input
                type="text"
                required
                value={form.nombre_completo}
                onChange={(e) => setForm({ ...form, nombre_completo: e.target.value })}
                className="w-full px-3 py-2 border-2 border-slate-200 rounded-xl text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Cédula *</label>
              <input
                type="text"
                required
                value={form.cedula}
                onChange={(e) => setForm({ ...form, cedula: e.target.value })}
                className="w-full px-3 py-2 border-2 border-slate-200 rounded-xl text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Teléfono</label>
              <input
                type="text"
                value={form.telefono}
                onChange={(e) => setForm({ ...form, telefono: e.target.value })}
                className="w-full px-3 py-2 border-2 border-slate-200 rounded-xl text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 border-2 border-slate-200 rounded-xl text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">RH</label>
              <input
                type="text"
                value={form.rh}
                onChange={(e) => setForm({ ...form, rh: e.target.value })}
                className="w-full px-3 py-2 border-2 border-slate-200 rounded-xl text-sm font-semibold"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-600 mb-1">Alergias</label>
              <input
                type="text"
                value={form.alergias}
                onChange={(e) => setForm({ ...form, alergias: e.target.value })}
                className="w-full px-3 py-2 border-2 border-slate-200 rounded-xl text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Contacto emergencia
              </label>
              <input
                type="text"
                value={form.contacto_emergencia}
                onChange={(e) => setForm({ ...form, contacto_emergencia: e.target.value })}
                className="w-full px-3 py-2 border-2 border-slate-200 rounded-xl text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Póliza médica
              </label>
              <input
                type="text"
                value={form.poliza_medica}
                onChange={(e) => setForm({ ...form, poliza_medica: e.target.value })}
                className="w-full px-3 py-2 border-2 border-slate-200 rounded-xl text-sm font-semibold"
              />
            </div>
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t">
          <div className="text-xs font-extrabold uppercase text-[#0A1156]">
            Datos de este viaje
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Bus</label>
              <input
                type="text"
                value={form.bus_asignado}
                onChange={(e) => setForm({ ...form, bus_asignado: e.target.value })}
                className="w-full px-3 py-2 border-2 border-slate-200 rounded-xl text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Habitación</label>
              <input
                type="text"
                value={form.habitacion}
                onChange={(e) => setForm({ ...form, habitacion: e.target.value })}
                className="w-full px-3 py-2 border-2 border-slate-200 rounded-xl text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Grupo familiar
              </label>
              <input
                type="text"
                value={form.grupo_familiar}
                onChange={(e) => setForm({ ...form, grupo_familiar: e.target.value })}
                className="w-full px-3 py-2 border-2 border-slate-200 rounded-xl text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Saldo pendiente ($)
              </label>
              <input
                type="number"
                min="0"
                value={form.saldo_pendiente}
                onChange={(e) => setForm({ ...form, saldo_pendiente: e.target.value })}
                className="w-full px-3 py-2 border-2 border-slate-200 rounded-xl text-sm font-semibold"
              />
            </div>
          </div>

          {toursViaje.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1.5">
                Excursiones asignadas
              </label>
              <div className="flex flex-wrap gap-2">
                {toursViaje.map((tour) => {
                  const activo = (form.excursiones_asignadas || []).includes(tour)
                  return (
                    <button
                      key={tour}
                      type="button"
                      onClick={() => toggleTour(tour)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border-2 ${
                        activo
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {activo ? '✓ ' : '+ '}
                      {tour}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-2 pt-2">
          <button
            type="button"
            onClick={onCerrar}
            className="flex-1 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-xl text-sm"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando}
            className="flex-1 py-2.5 bg-[#4C1D95] hover:bg-purple-900 disabled:opacity-50 text-white font-extrabold rounded-xl text-sm inline-flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4" />
            {guardando ? 'Guardando...' : 'Guardar Cambios'}
          </button>
        </div>
      </form>
    </div>
  )
}