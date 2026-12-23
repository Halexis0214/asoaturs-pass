import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { Lock, Mail, KeyRound, AlertCircle, CheckCircle2 } from 'lucide-react'

export default function LoginScreen({ onLoginOk }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [modoRecuperar, setModoRecuperar] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [mensaje, setMensaje] = useState(null)

  const manejarSubmit = async (e) => {
    e.preventDefault()
    setMensaje(null)
    setCargando(true)

    try {
      const correo = email.trim().toLowerCase()
      if (!correo) throw new Error('Ingresa tu correo electrónico.')

      if (modoRecuperar) {
        const { error } = await supabase.auth.resetPasswordForEmail(correo, {
          redirectTo: window.location.origin
        })
        if (error) throw error
        setMensaje({
          tipo: 'ok',
          texto: 'Te enviamos un enlace para restablecer tu contraseña.'
        })
      } else {
        if (!password) throw new Error('Ingresa tu contraseña.')
        const { data, error } = await supabase.auth.signInWithPassword({
          email: correo,
          password
        })
        if (error) throw error
        onLoginOk?.(data.session)
      }
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message || 'No se pudo iniciar sesión.' })
    } finally {
      setCargando(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-3xl border-2 border-slate-200 shadow-xl p-8 space-y-6">
        <div className="text-center space-y-1">
          <span className="inline-block px-3 py-1 bg-purple-100 text-[#4C1D95] text-xs font-extrabold rounded-full">
            ACCESO SEGURO · ASOATURS PASS
          </span>
          <h1 className="text-3xl font-extrabold text-[#0A1156]">
            {modoRecuperar ? 'Recuperar Contraseña' : 'Iniciar Sesión'}
          </h1>
          <p className="text-sm text-slate-500">
            {modoRecuperar
              ? 'Recibirás un correo para crear una clave nueva.'
              : 'Ingresa con tu cuenta asignada de gerencia o guía.'}
          </p>
        </div>

        <form onSubmit={manejarSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">
              Correo electrónico
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="hector@asoaturs.com"
                className="w-full pl-10 pr-4 py-3 border-2 border-slate-300 rounded-xl focus:border-[#4C1D95] focus:outline-none"
              />
            </div>
          </div>

          {!modoRecuperar && (
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-3 border-2 border-slate-300 rounded-xl focus:border-[#4C1D95] focus:outline-none"
                />
              </div>
            </div>
          )}

          {mensaje && (
            <div
              className={`p-3.5 rounded-xl text-sm font-bold flex items-center gap-2 ${
                mensaje.tipo === 'ok'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-red-50 text-red-800 border border-red-200'
              }`}
            >
              {mensaje.tipo === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{mensaje.texto}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={cargando}
            className="w-full py-3.5 bg-[#0A1156] hover:bg-slate-900 disabled:opacity-50 text-white font-extrabold rounded-xl flex items-center justify-center gap-2 transition"
          >
            <KeyRound className="w-5 h-5" />
            {cargando
              ? 'Procesando...'
              : modoRecuperar
                ? 'Enviar enlace'
                : 'Entrar al Panel'}
          </button>
        </form>

        <div className="text-center">
          <button
            type="button"
            onClick={() => {
              setModoRecuperar((prev) => !prev)
              setMensaje(null)
            }}
            className="text-sm font-bold text-[#4C1D95] hover:underline"
          >
            {modoRecuperar ? 'Volver al inicio de sesión' : '¿Olvidaste tu contraseña?'}
          </button>
        </div>
      </div>
    </div>
  )
}