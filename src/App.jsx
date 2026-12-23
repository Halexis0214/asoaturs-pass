import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import LoginScreen from './components/LoginScreen'
import NuevoViaje from './components/NuevoViaje'
import ViajesDeHoy from './components/ViajesDeHoy'
import ClientesCrm from './components/ClientesCrm'
import MiEquipo from './components/MiEquipo'
import VistaLinkMagico from './components/VistaLinkMagico'
import ReportesYControl from './components/ReportesYControl'
import {
  Calendar,
  ClipboardList,
  LogOut,
  PlusCircle,
  ShieldCheck,
  Users,
  Wifi,
  WifiOff
} from 'lucide-react'

const PERMISOS_BASE = {
  viajes: true,
  nuevo_viaje: true,
  crm: true,
  equipo: true
}

const ROL_ETIQUETAS = {
  admin: 'Gerencia',
  coordinador: 'Coordinación',
  guia: 'Guía de Ruta'
}

export default function App() {
  // Si viene un Link Mágico (?link=...), abrir directo el escáner ciego sin login
  const params = new URLSearchParams(window.location.search)
  const magicToken = params.get('link')
  if (magicToken) {
    return <VistaLinkMagico token={magicToken} />
  }

  const [session, setSession] = useState(null)
  const [cargandoAuth, setCargandoAuth] = useState(true)
  const [perfilEquipo, setPerfilEquipo] = useState(null)

  const [dbStatus, setDbStatus] = useState('conectando') // 'conectando' | 'ok' | 'error'
  const [vista, setVista] = useState('inicio')
  const esDiciembre = new Date().getMonth() === 11

  // 1. Escuchar sesión real de Supabase Auth
  useEffect(() => {
    let montado = true

    supabase.auth.getSession().then(({ data }) => {
      if (!montado) return
      setSession(data.session ?? null)
      setCargandoAuth(false)
    })

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, nuevaSesion) => {
      if (!montado) return
      setSession(nuevaSesion ?? null)
      setCargandoAuth(false)
      if (!nuevaSesion) {
        setPerfilEquipo(null)
        setVista('inicio')
      }
    })

    return () => {
      montado = false
      subscription.unsubscribe()
    }
  }, [])

  // 2. Probar conexión a Supabase
  useEffect(() => {
    async function probarConexion() {
      const { error } = await supabase.from('trips').select('id').limit(1)
      if (error) {
        console.error('Error conectando a Supabase:', error.message)
        setDbStatus('error')
      } else {
        setDbStatus('ok')
      }
    }
    probarConexion()
  }, [])

  // 3. Cargar rol y permisos del usuario autenticado desde team_members
  useEffect(() => {
    const correo = session?.user?.email?.toLowerCase()
    if (!correo) {
      setPerfilEquipo(null)
      return
    }

    let activo = true
    supabase
      .from('team_members')
      .select('id, nombre_completo, email, rol, activo, permisos')
      .eq('email', correo)
      .maybeSingle()
      .then(({ data }) => {
        if (!activo) return
        setPerfilEquipo(data || null)
      })

    return () => {
      activo = false
    }
  }, [session])

  const cerrarSesion = async () => {
    await supabase.auth.signOut()
    setSession(null)
    setPerfilEquipo(null)
    setVista('inicio')
  }

  if (cargandoAuth) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="bg-white border-2 border-slate-200 rounded-2xl px-8 py-6 text-lg font-bold text-[#0A1156] shadow-sm">
          Verificando sesión de ASOATURS Pass...
        </div>
      </div>
    )
  }

  if (!session) {
    return <LoginScreen onLoginOk={(nuevaSesion) => setSession(nuevaSesion)} />
  }

  const nombreUsuario =
    perfilEquipo?.nombre_completo || session.user.email || 'Héctor Noreña'

  if (perfilEquipo && perfilEquipo.activo === false) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="bg-white max-w-md w-full border-2 border-red-200 rounded-2xl p-8 text-center space-y-4 shadow-md">
          <h2 className="text-2xl font-extrabold text-red-700">Cuenta Suspendida</h2>
          <p className="text-sm text-slate-600">
            {ROL_ETIQUETAS[perfilEquipo?.rol] || 'Operación'} · {nombreUsuario}
          </p>
          <button
            type="button"
            onClick={cerrarSesion}
            className="w-full py-3 bg-[#0A1156] text-white font-bold rounded-xl"
          >
            Cerrar Sesión
          </button>
        </div>
      </div>
    )
  }

  const permisos = perfilEquipo?.permisos
    ? { ...PERMISOS_BASE, ...perfilEquipo.permisos }
    : PERMISOS_BASE

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans flex flex-col">
      {/* Encabezado Principal con Logo 20 Años */}
      <header className="bg-[#0A1156] text-white shadow-md border-b-4 border-[#4C1D95]">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="bg-black px-3 py-1.5 rounded-xl border border-purple-500/40 shadow-sm">
              <div className="relative inline-block scale-110 mr-4 my-1">
                {esDiciembre && (
                  <svg
                    viewBox="0 0 64 64"
                    className="gorro-navidad w-10 h-10 absolute -top-7 left-[21px] z-10 drop-shadow-md pointer-events-none"
                    aria-label="Gorro de Navidad"
                  >
                    <path
                      d="M12 44 C14 20, 32 10, 52 22 C44 26, 40 34, 44 44 Z"
                      fill="#DC2626"
                    />
                    <path
                      d="M16 44 C18 26, 32 18, 48 24 C40 28, 38 36, 41 44 Z"
                      fill="#B91C1C"
                      opacity="0.4"
                    />
                    <rect x="8" y="40" width="40" height="10" rx="5" fill="#FFFFFF" />
                    <circle cx="53" cy="23" r="6" fill="#FFFFFF" />
                  </svg>
                )}

                <img
                  src="/asoaturs.jpg"
                  alt="ASOATURS 20 Años"
                  className="h-16 w-auto object-contain mix-blend-screen"
                  style={{ filter: 'grayscale(1) brightness(7) contrast(2.5)' }}
                />
              </div>
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight leading-tight">
                ASOATURS Pass
              </h1>
              <p className="text-sm text-purple-200">
                {ROL_ETIQUETAS[perfilEquipo?.rol] || 'Operación'} · {nombreUsuario}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 bg-white/10 px-4 py-2 rounded-full text-sm font-semibold">
              {dbStatus === 'conectando' && <span>⏳ Sincronizando...</span>}
              {dbStatus === 'ok' && (
                <>
                  <Wifi className="w-4 h-4 text-emerald-300" />
                  <span className="text-emerald-200">Conexión establecida</span>
                </>
              )}
              {dbStatus === 'error' && (
                <>
                  <WifiOff className="w-4 h-4 text-red-300" />
                  <span className="text-red-200">Sin enlace</span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={cerrarSesion}
              className="inline-flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-full text-sm font-bold transition"
            >
              <LogOut className="w-4 h-4" />
              Salir
            </button>
          </div>
        </div>
      </header>

      {/* Contenido Principal */}
      <main className="max-w-5xl w-full mx-auto px-4 py-8 flex-1">
        {vista === 'inicio' ? (
          <div>
            {/* Tarjeta de Bienvenida */}
            <div className="bg-white border-2 border-slate-200 rounded-2xl p-6 mb-8 flex flex-col sm:flex-row items-center justify-between gap-6 shadow-sm">
              <div>
                <span className="inline-block px-3 py-1 bg-purple-100 text-[#4C1D95] text-xs font-bold rounded-full mb-2">
                  PANEL OPERATIVO
                </span>
                <h2 className="text-3xl font-extrabold text-[#0A1156]">
                  Bienvenido, {nombreUsuario}
                </h2>
                <p className="text-lg text-slate-600 mt-1">
                  Elige una opción grande para gestionar tus viajes y pasajeros:
                </p>
              </div>
              <img
                src="/logo.png"
                alt="Asoaturs"
                className="h-12 w-auto object-contain opacity-90"
              />
            </div>

            {/* Tarjetas del Menú Principal */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {permisos.viajes && (
                <button
                  onClick={() => setVista('viajes')}
                  className="flex items-center gap-5 p-7 bg-white border-2 border-slate-200 hover:border-[#4C1D95] rounded-2xl shadow-sm hover:shadow-md transition text-left"
                >
                  <div className="p-4 bg-purple-100 text-[#4C1D95] rounded-2xl">
                    <Calendar className="w-10 h-10" />
                  </div>
                  <div>
                    <span className="block text-2xl font-bold text-[#0A1156]">Viajes de Hoy</span>
                    <span className="text-base text-slate-600">
                      Escáner en vivo y Links Mágicos para terceros
                    </span>
                  </div>
                </button>
              )}

              {permisos.viajes && (
                <button
                  onClick={() => setVista('reportes')}
                  className="flex items-center gap-5 p-7 bg-white border-2 border-slate-200 hover:border-indigo-600 rounded-2xl shadow-sm hover:shadow-md transition text-left"
                >
                  <div className="p-4 bg-indigo-100 text-indigo-700 rounded-2xl">
                    <ClipboardList className="w-10 h-10" />
                  </div>
                  <div>
                    <span className="block text-2xl font-bold text-[#0A1156]">
                      Reportes y Permisos
                    </span>
                    <span className="text-base text-slate-600">
                      Comidas, pasajeros, saldos, horarios y códigos
                    </span>
                  </div>
                </button>
              )}

              {permisos.nuevo_viaje && (
                <button
                  onClick={() => setVista('nuevo_viaje')}
                  className="flex items-center gap-5 p-7 bg-white border-2 border-slate-200 hover:border-[#0095C8] rounded-2xl shadow-sm hover:shadow-md transition text-left"
                >
                  <div className="p-4 bg-sky-100 text-[#0095C8] rounded-2xl">
                    <PlusCircle className="w-10 h-10" />
                  </div>
                  <div>
                    <span className="block text-2xl font-bold text-[#0A1156]">
                      Nuevo Viaje / Evento
                    </span>
                    <span className="text-base text-slate-600">
                      Crear días, comidas y subir Excel de pasajeros
                    </span>
                  </div>
                </button>
              )}

              {permisos.crm && (
                <button
                  onClick={() => setVista('crm')}
                  className="flex items-center gap-5 p-7 bg-white border-2 border-slate-200 hover:border-emerald-600 rounded-2xl shadow-sm hover:shadow-md transition text-left"
                >
                  <div className="p-4 bg-emerald-100 text-emerald-700 rounded-2xl">
                    <Users className="w-10 h-10" />
                  </div>
                  <div>
                    <span className="block text-2xl font-bold text-[#0A1156]">
                      Mis Clientes (CRM)
                    </span>
                    <span className="text-base text-slate-600">
                      Buscar historial, datos médicos y descargar Excel
                    </span>
                  </div>
                </button>
              )}

              {permisos.equipo && (
                <button
                  onClick={() => setVista('equipo')}
                  className="flex items-center gap-5 p-7 bg-white border-2 border-slate-200 hover:border-amber-600 rounded-2xl shadow-sm hover:shadow-md transition text-left"
                >
                  <div className="p-4 bg-amber-100 text-amber-700 rounded-2xl">
                    <ShieldCheck className="w-10 h-10" />
                  </div>
                  <div>
                    <span className="block text-2xl font-bold text-[#0A1156]">Mi Equipo</span>
                    <span className="text-base text-slate-600">
                      Crear guías, permisos y cambiar contraseñas
                    </span>
                  </div>
                </button>
              )}
            </div>
          </div>
        ) : vista === 'nuevo_viaje' ? (
          <NuevoViaje onVolver={() => setVista('inicio')} />
        ) : vista === 'viajes' ? (
          <ViajesDeHoy onVolver={() => setVista('inicio')} />
        ) : vista === 'crm' ? (
          <ClientesCrm onVolver={() => setVista('inicio')} />
        ) : vista === 'equipo' ? (
          <MiEquipo onVolver={() => setVista('inicio')} usuarioActual={session.user} />
        ) : vista === 'reportes' ? (
          <ReportesYControl onVolver={() => setVista('inicio')} />
        ) : (
          <div className="bg-white p-8 rounded-2xl border-2 border-slate-200">
            <button
              onClick={() => setVista('inicio')}
              className="mb-6 px-5 py-3 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-xl text-lg"
            >
              ← Volver al Menú Principal
            </button>
            <h2 className="text-2xl font-bold text-[#0A1156] capitalize">
              Módulo: {vista.replace('_', ' ')}
            </h2>
          </div>
        )}
      </main>
    </div>
  )
}