// Отправка очереди `outbox`: push через Firebase Cloud Messaging (HTTP v1), SMS через Mobizon.
// Вызывается самой базой сразу после появления сообщения и раз в 10 секунд для повторов.
//
// Секреты функции:
//   FIREBASE_SERVICE_ACCOUNT  — JSON сервисного аккаунта Firebase
//   MOBIZON_API_KEY           — ключ SMS-провайдера
//   NOTIFY_SECRET, PUBLIC_URL — необязательны: без них общий с базой ключ и адрес приложения берутся из базы
// Канал без ключа не опрашивается: его сообщения остаются в очереди.
// Без внешних библиотек: быстрый холодный старт, и нечему ломаться при обновлениях.

type Message = {
  id: number; channel: 'push' | 'sms'; kind: string; phone: string | null
  order_id: string | null; title: string; body: string; tokens: string[]
}

const env = (k: string) => Deno.env.get(k) ?? ''
// Новые ключи Supabase (sb_secret_…) передаются только в `apikey`; старый service_role — это JWT, ему нужен и Authorization.
const secrets = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}') as Record<string, string>
const key = secrets.default ?? Object.values(secrets)[0] ?? env('SUPABASE_SERVICE_ROLE_KEY')
const authHeaders: Record<string, string> = key.startsWith('sb_') ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` }
async function rpc(fn: string, args: unknown) {
  const r = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { ...authHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
  })
  const text = await r.text()
  if (!r.ok) throw new Error(`${fn} ${r.status}: ${text}`)
  return text ? JSON.parse(text) : null
}
// Пароль и адрес сайта из базы. Помним 5 минут, чтобы чужие запросы не нагружали базу.
let config: { value: Promise<{ secret?: string; url?: string }>; until: number } | undefined
function settings() {
  if (!config || Date.now() > config.until) {
    config = { value: rpc('notify_config', {}), until: Date.now() + 5 * 60000 }
    config.value.catch(() => { config = undefined })
  }
  return config.value
}
const account = env('FIREBASE_SERVICE_ACCOUNT') ? JSON.parse(env('FIREBASE_SERVICE_ACCOUNT')) : null
const FCM = env('FCM_BASE_URL') || 'https://fcm.googleapis.com'
const SMS = env('MOBIZON_BASE_URL') || 'https://api.mobizon.kz'

let cached: { token: Promise<string>; until: number } | undefined
// Одновременные сообщения ждут один и тот же запрос токена.
function accessToken(): Promise<string> {
  if (!cached || Date.now() > cached.until) {
    cached = { token: requestToken(), until: Date.now() + 50 * 60000 }
    cached.token.catch(() => { cached = undefined })
  }
  return cached.token
}
async function requestToken(): Promise<string> {
  const der = Uint8Array.from(atob(account.private_key.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0))
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  const enc = (v: unknown) => b64(new TextEncoder().encode(JSON.stringify(v)))
  const iat = Math.floor(Date.now() / 1000)
  const head = `${enc({ alg: 'RS256', typ: 'JWT' })}.${enc({ iss: account.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: account.token_uri, iat, exp: iat + 3600 })}`
  const jwt = `${head}.${b64(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(head))))}`
  const r = await fetch(account.token_uri, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
  })
  if (!r.ok) throw new Error(`oauth ${r.status}: ${await r.text()}`)
  return (await r.json()).access_token
}

const finish = (id: number, status: string, error: string | null = null, dead: string[] = []) =>
  rpc('finish_outbox', { p_id: id, p_status: status, p_error: error, p_dead_tokens: dead })
    .catch((e) => console.error('finish_outbox', id, e))

async function sendPush(m: Message) {
  if (!m.tokens.length) return finish(m.id, 'skipped', 'нет зарегистрированных устройств')
  const auth = await accessToken(), link = env('PUBLIC_URL') || (await settings().catch(() => null))?.url || ''
  const dead: string[] = [], errors: string[] = []
  let sent = 0
  await Promise.all(m.tokens.map(async (token) => {
    const r = await fetch(`${FCM}/v1/projects/${account.project_id}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: {
        token,
        notification: { title: m.title, body: m.body },
        data: { kind: m.kind, order_id: m.order_id ?? '' },
        android: { priority: 'HIGH', ttl: m.kind === 'offer' ? '60s' : '3600s' },
        webpush: {
          headers: { Urgency: 'high', TTL: m.kind === 'offer' ? '60' : '3600' },
          fcm_options: link.startsWith('https://') ? { link } : undefined,
        },
      } }),
    })
    if (r.ok) { await r.body?.cancel(); sent++; return }
    const text = await r.text()
    if (r.status === 404 || text.includes('UNREGISTERED')) dead.push(token)
    else errors.push(`${r.status} ${text.slice(0, 200)}`)
  }))
  // Если дошло хотя бы на одно устройство, не повторяем, чтобы не слать второй раз.
  if (sent) return finish(m.id, 'sent', errors[0] ?? null, dead)
  if (errors.length) return finish(m.id, 'failed', errors[0], dead)
  return finish(m.id, 'skipped', 'устройства отключены', dead)
}

async function sendSms(m: Message) {
  const r = await fetch(`${SMS}/service/message/sendsmsmessage?output=json&api=v1&apiKey=${encodeURIComponent(env('MOBIZON_API_KEY'))}`, {
    method: 'POST',
    body: new URLSearchParams({ recipient: m.phone!.replace('+', ''), text: m.body }),
  })
  const j = await r.json().catch(() => null)
  if (r.ok && j?.code === 0) return finish(m.id, 'sent')
  return finish(m.id, 'failed', `${r.status} ${j?.message ?? ''}`)
}

Deno.serve(async (req) => {
  const secret = env('NOTIFY_SECRET') || (await settings().catch((e) => { console.error('notify_config', e); return null }))?.secret
  if (!secret || req.headers.get('x-notify-secret') !== secret) return new Response('forbidden', { status: 403 })

  const channels = [account && 'push', env('MOBIZON_API_KEY') && 'sms'].filter(Boolean) as string[]
  let handled = 0
  while (channels.length) {
    const data: Message[] = await rpc('claim_outbox', { p_limit: 100, p_channels: channels })
    if (!data.length) break
    await Promise.all(data.map((m) =>
      (m.channel === 'push' ? sendPush(m) : sendSms(m)).catch((e) => finish(m.id, 'failed', String(e)))))
    handled += data.length
    if (data.length < 100) break
  }
  return Response.json({ channels, handled })
})
