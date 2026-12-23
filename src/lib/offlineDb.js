import Dexie from 'dexie'

export const offlineDb = new Dexie('AsoatursPassOfflineDB')

offlineDb.version(1).stores({
  // Viaje descargado para trabajar sin señal
  trips: 'id, nombre, estado',
  // Pasajeros descargados en el celular
  passengers: 'id, trip_id, qr_token, cedula, bus_asignado',
  // Escaneos hechos sin señal pendientes por subir a Supabase
  pending_scans: '++local_id, trip_id, passenger_id, tipo_servicio, sincronizado'
})