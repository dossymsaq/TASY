import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const configured = Boolean(url && key)
/** Чем закончился переход по ссылке из письма. Читаем до создания клиента: он убирает эти данные из адреса. */
const hash = new URLSearchParams(location.hash.slice(1))
export const emailLink = { recovery: hash.get('type') === 'recovery', expired: hash.has('error_code') }
export const supabase = createClient(url || 'http://localhost', key || 'missing')

/** Вызов функции базы. Код ошибки (`bad_phone`, `out_of_city`…) переводит `useErrorText`. */
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.code === 'P0001' ? error.message : error.code === '42501' ? 'forbidden' : /fetch/i.test(error.message) ? 'network' : 'unknown', { cause: error })
  return data as T
}
/** Функции, которые отвечают `{ ok, reason }`: отказ превращается в ошибку. */
export async function act(fn: string, args: Record<string, unknown> = {}) {
  const r = await rpc<{ ok: boolean; reason?: string }>(fn, args)
  if (!r.ok) throw new Error(r.reason ?? 'unknown')
}

export type LatLng = { lat: number; lng: number }
export type Role = 'client' | 'courier' | 'admin'
export type Transport = 'foot' | 'bicycle' | 'moto' | 'car'
export type ParcelType = 'documents' | 'package' | 'box' | 'clothes' | 'food' | 'other'
export type Size = 's' | 'm' | 'l'
export type Status = 'new' | 'searching' | 'assigned' | 'to_pickup' | 'at_pickup' | 'picked_up' | 'to_dropoff' | 'at_dropoff'
  | 'delivered' | 'completed' | 'cancelled' | 'no_courier'
export const FLOW: Status[] = ['new', 'searching', 'assigned', 'to_pickup', 'at_pickup', 'picked_up', 'to_dropoff', 'at_dropoff', 'delivered', 'completed']
export const isDone = (s: Status) => s === 'completed' || s === 'cancelled'
export const canCancel = (s: Status) => ['new', 'searching', 'no_courier', 'assigned', 'to_pickup', 'at_pickup'].includes(s)
export const isCarrying = (s: Status) => ['assigned', 'to_pickup', 'at_pickup', 'picked_up', 'to_dropoff', 'at_dropoff', 'delivered'].includes(s)

export type Profile = { id: string; role: Role; full_name: string; phone: string | null; photo_url: string | null; lang: 'ru' | 'kk'; city_id: string | null; is_blocked: boolean }
export type City = { id: string; slug: string; name_ru: string; name_kk: string; lat: number; lng: number; service_radius_m: number; is_active: boolean
  radius_steps_m: number[]; step_seconds: number; search_timeout_s: number; location_ttl_s: number; max_online_couriers: number | null; parcel_types: ParcelType[] }
export type Tariff = { id: string; city_id: string; kind: 'standard' | 'oversized' | 'intercity'; name: string; sender_price: number; recipient_price: number
  total_price: number; platform_fee: number; max_weight_kg: number; max_size: Size; is_active: boolean }
export type Courier = { user_id: string; city_id: string; status: 'pending' | 'approved' | 'rejected' | 'suspended'; status_reason: string | null; transport: Transport
  max_weight_kg: number; max_size: Size; is_online: boolean; rating: number | null; reviews_count: number; created_at: string }
export type OrderRow = { id: string; number: number; status: Status; client_id: string; courier_id: string | null; pickup_address: string; pickup_lat: number; pickup_lng: number
  dropoff_address: string; dropoff_lat: number; dropoff_lng: number; recipient_name: string; recipient_phone: string; parcel_type: ParcelType; weight_kg: number; size: Size
  comment: string; sender_price: number; recipient_price: number; total_price: number; platform_fee: number; search_radius_m: number | null; search_started_at: string | null
  created_at: string; completed_at: string | null; cancel_reason: string | null }
export type CourierCard = { name: string; photo_url: string | null; transport: Transport; rating: number | null; reviews_count: number; phone?: string } & Partial<LatLng & { distance_m: number; eta_min: number; location_at: string }>
export type PayInfo = { amount: number; status: 'pending' | 'paid' | 'refunded' | 'cancelled'; provider: string | null }
export type OrderDetails = OrderRow & { route_m: number; server_time: string; notified: number
  search: { radius_steps_m: number[]; step_seconds: number; timeout_s: number }
  courier: CourierCard | null; client: { name: string; phone: string }; payments: { sender: PayInfo; recipient: PayInfo }; payments_test_mode: boolean
  history: { status: Status; at: string }[]; review: { rating: number } | null; pickup_code?: string; tracking_token?: string }
export type Offer = { order_id: string; number: number; pickup_address: string; pickup_lat: number; pickup_lng: number; dropoff_address: string; dropoff_lat: number; dropoff_lng: number
  parcel_type: ParcelType; weight_kg: number; size: Size; comment: string; total_price: number; earning: number; distance_m: number; route_m: number }
