import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import {
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Mail,
  ShieldCheck,
  UserPlus,
  Trash2
} from 'lucide-react'

const PERMISOS_DEFAULT = {
  viajes: true,
  nuevo_viaje: false,
  crm: false,
  equipo: false
}

const PERMISOS_ADMIN = {
  viajes: true,
  nuevo_viaje: true,
  crm: true,
  equipo: true
}

export default function MiEquipo({ onVolver, usuarioActual }) {
  const [miembros, setMiembros] = useState([])
  const [cargando, setCargando] = useState(true)
  const [aviso, setAviso] = useState(null)

  const [nombre, setNombre] = useState('')
  const [email, setEmail] = useState('')
  const [rol, setRol] = useState('guia')
  const [permisos, setPermisos] = useState(PERMISOS_DEFAULT)
  const [guardando, setGuardando] = useState(false)

  const [nuevaClave, setNuevaClave] = useState('')
  const [cambiandoClave, setCambiandoClave] = useState(false)

  const cargarEquipo = useCallback(async () => {
    setCargando(true)
    const { data, error } = await supabase
      .from('team_members')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      setAviso({ tipo: 'error', texto: `Error cargando equipo: ${error.message}` })
    } else {
      setMiembros(data || [])
    }
    setCargando(false)
  }, [])

  useEffect(() => {
    cargarEquipo()
  }, [cargarEquipo])

  const aplicarRol = (nuevoRol) => {
    setRol(nuevoRol)
    if (nuevoRol === 'admin') {
      setPermisos(PERMISOS_ADMIN)
    } else if (nuevoRol === 'coordinador') {
      setPermisos({ viajes: true, nuevo_viaje: true, crm: true, equipo: false })
    } else {
      setPermisos(PERMISOS_DEFAULT)
    }
  }

  const crearMiembro = async (e) => {
    e.preventDefault()
    setAviso(null)
    if (!nombre.trim() || !email.trim()) return

    setGuardando(true)
    try {
      const correo = email.trim().toLowerCase()
      const { error } = await supabase.from('team_members').upsert(
        {
          nombre_completo: nombre.trim(),
          email: correo,
          rol,
          activo: true,
          permisos,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'email' }
      )
      if (error) throw error

      // Envía invitación/enlace inicial si el usuario aún no tiene clave en Auth
      await supabase.auth.resetPasswordForEmail(correo, {
        redirectTo: window.location.origin
      })

      setNombre('')
      setEmail('')
      aplicarRol('guia')
      await cargarEquipo()
      setAviso({
        tipo: 'ok',
        texto: `Miembro guardado. Se envió enlace de acceso/contraseña a ${correo}.`
      })
    } catch (err) {
      setAviso({ tipo: 'error', texto: err.message })
    } finally {
      setGuardando(false)
    }
  }

  const toggleActivo = async (miembro) => {
    const { error } = await supabase
      .from('team_members')
      .update({ activo: !miembro.activo, updated_at: new Date().toISOString() })
      .eq('id', miembro.id)

    if (error) {
      setAviso({ tipo: 'error', texto: error.message })
      return
    }
    await cargarEquipo()
  }

  const togglePermiso = async (miembro, clave) => {
    const actuales = miembro.permisos || PERMISOS_DEFAULT
    const actualizados = { ...actuales, [clave]: !actuales[clave] }
    const { error } = await supabase
      .from('team_members')
      .update({ permisos: actualizados, updated_at: new Date().toISOString() })
      .eq('id', miembro.id)

    if (error) {
      setAviso({ tipo: 'error', texto: error.message })
      return
    }
    await cargarEquipo()
  }

  const enviarResetClave = async (correo) => {
    const { error } = await supabase.auth.resetPasswordForEmail(correo, {
      redirectTo: window.location.origin
    })
    if (error) {
      setAviso({ tipo: 'error', texto: error.message })
    } else {
      setAviso({ tipo: 'ok', texto: `Correo de restablecimiento enviado a ${correo}.` })
    }
  }

  const eliminarMiembro = async (miembro) => {
    if (!window.confirm(`¿Eliminar a ${miembro.nombre_completo} del equipo?`)) return
    const { error } = await supabase.from('team_members').delete().eq('id', miembro.id)
    if (error) {
      setAviso({ tipo: 'error', texto: error.message })
      return
    }
    await cargarEquipo()
  }

  const cambiarMiPassword = async (e) => {
    e.preventDefault()
    setAviso(null)
    if (nuevaClave.length < 8) {
      setAviso({ tipo: 'error', texto: 'La nueva contraseña debe tener al menos 8 caracteres.' })
      return
    }
    setCambiandoClave(true)
    const { error } = await supabase.auth.updateUser({ password: nuevaClave })
    setCambiandoClave(false)
    if (error) {
      setAviso({ tipo: 'error', texto: error.message })
    } else {
      setNuevaClave('')
      setAviso({ tipo: 'ok', texto: 'Tu contraseña se actualizó correctamente.' })
    }
  }

  return (
    <div className="space-y-6">
      <button
        onClick={onVolver}
        className="inline-flex items-center gap-2 px-5 py-3 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-xl text-lg transition"
      >
        <ArrowLeft className="w-5 h-5" />
        Volver al Menú Principal
      </button>

      {aviso && (
        <div
          className={`p-4 rounded-2xl border-2 font-bold flex items-center gap-2 ${
            aviso.tipo === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {aviso.tipo === 'ok' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0" />
          )}
          <span>{aviso.texto}</span>
        </div>
      )}

      {/* Cambiar contraseña de la sesión actual */}
      <form
        onSubmit={cambiarMiPassword}
        className="bg-white p-6 rounded-2xl border-2 border-slate-200 space-y-4"
      >
        <div className="flex items-center gap-2 text-[#0A1156] font-extrabold text-xl">
          <KeyRound className="w-6 h-6 text-amber-600" />
          Cambiar Mi Contraseña ({usuarioActual?.email || 'Sesión activa'})
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            type="password"
            value={nuevaClave}
            onChange={(e) => setNuevaClave(e.target.value)}
            placeholder="Nueva contraseña (mínimo 8 caracteres)"
            className="flex-1 min-w-[240px] px-4 py-2.5 border-2 border-slate-300 rounded-xl"
          />
          <button
            type="submit"
            disabled={cambiandoClave}
            className="px-5 py-2.5 bg-[#0A1156] hover:bg-slate-900 text-white font-bold rounded-xl"
          >
            {cambiandoClave ? 'Guardando...' : 'Actualizar Contraseña'}
          </button>
        </div>
      </form>

      {/* Crear / asignar guía */}
      <form
        onSubmit={crearMiembro}
        className="bg-white p-6 rounded-2xl border-2 border-slate-200 space-y-4"
      >
        <div className="flex items-center gap-2 text-[#0A1156] font-extrabold text-xl">
          <UserPlus className="w-6 h-6 text-[#4C1D95]" />
          Registrar Guía o Miembro del Equipo
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <input
            type="text"
            required
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Nombre completo"
            className="px-4 py-2.5 border-2 border-slate-300 rounded-xl"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="correo@asoaturs.com"
            className="px-4 py-2.5 border-2 border-slate-300 rounded-xl"
          />
          <select
            value={rol}
            onChange={(e) => aplicarRol(e.target.value)}
            className="px-4 py-2.5 border-2 border-slate-300 rounded-xl bg-white font-bold"
          >
            <option value="guia">Guía</option>
            <option value="coordinador">Coordinador</option>
            <option value="admin">Administrador</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-4 pt-1">
          {[
            ['viajes', 'Viajes de Hoy'],
            ['nuevo_viaje', 'Nuevo Viaje'],
            ['crm', 'CRM Clientes'],
            ['equipo', 'Mi Equipo']
          ].map(([clave, etiqueta]) => (
            <label key={clave} className="inline-flex items-center gap-2 font-bold text-sm">
              <input
                type="checkbox"
                checked={Boolean(permisos[clave])}
                onChange={() => setPermisos((prev) => ({ ...prev, [clave]: !prev[clave] }))}
                className="w-4 h-4 accent-[#4C1D95]"
              />
              {etiqueta}
            </label>
          ))}
        </div>

        <button
          type="submit"
          disabled={guardando}
          className="px-6 py-3 bg-[#4C1D95] hover:bg-purple-900 text-white font-bold rounded-xl"
        >
          {guardando ? 'Guardando...' : 'Guardar y Enviar Acceso'}
        </button>
      </form>

      {/* Tabla de equipo */}
      <div className="bg-white rounded-2xl border-2 border-slate-200 overflow-hidden">
        <div className="p-5 border-b flex items-center gap-2 font-extrabold text-[#0A1156] text-lg">
          <ShieldCheck className="w-5 h-5 text-amber-600" />
          Equipo Registrado ({miembros.length})
        </div>

        {cargando ? (
          <p className="p-6 text-slate-500">Cargando equipo...</p>
        ) : miembros.length === 0 ? (
          <p className="p-6 text-slate-500">Aún no hay miembros registrados.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100 text-[#0A1156]">
                <tr>
                  <th className="p-3">Miembro</th>
                  <th className="p-3">Rol</th>
                  <th className="p-3">Permisos</th>
                  <th className="p-3 text-center">Estado</th>
                  <th className="p-3 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {miembros.map((m) => {
                  const perms = m.permisos || PERMISOS_DEFAULT
                  return (
                    <tr key={m.id}>
                      <td className="p-3">
                        <div className="font-bold text-slate-900">{m.nombre_completo}</div>
                        <div className="text-xs text-slate-500">{m.email}</div>
                      </td>
                      <td className="p-3 font-bold uppercase text-xs text-[#4C1D95]">{m.rol}</td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-2">
                          {[
                            ['viajes', 'Viajes'],
                            ['nuevo_viaje', 'Crear'],
                            ['crm', 'CRM'],
                            ['equipo', 'Equipo']
                          ].map(([clave, label]) => (
                            <button
                              key={clave}
                              type="button"
                              onClick={() => togglePermiso(m, clave)}
                              className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                                perms[clave]
                                  ? 'bg-purple-100 text-[#4C1D95]'
                                  : 'bg-slate-100 text-slate-400'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => toggleActivo(m)}
                          className={`px-3 py-1 rounded-full text-xs font-bold ${
                            m.activo
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {m.activo ? 'Activo' : 'Suspendido'}
                        </button>
                      </td>
                      <td className="p-3 text-center space-x-2">
                        <button
                          type="button"
                          onClick={() => enviarResetClave(m.email)}
                          title="Enviar enlace de contraseña"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-100 text-[#0A1156] text-xs font-bold hover:bg-sky-200"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          Clave
                        </button>
                        <button
                          type="button"
                          onClick={() => eliminarMiembro(m)}
                          className="inline-flex items-center p-1.5 rounded-lg bg-red-100 text-red-700 hover:bg-red-200"
                        >
                          <Trash2 className="w-4 h-4" />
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
    </div>
  )
}