import { rpc } from './api'

const given = (import.meta.env.VITE_FIREBASE_CONFIG as string | undefined)?.trim()
/** В переменной может быть вся настройка JSON или только apiKey: остальное, не секретное, лежит в .env.production. */
const raw = given && !given.startsWith('{') ? JSON.stringify({ apiKey: given, projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID, messagingSenderId: import.meta.env.VITE_FIREBASE_SENDER_ID, appId: import.meta.env.VITE_FIREBASE_APP_ID }) : given
const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined
export const pushConfigured = Boolean(raw && vapidKey && 'serviceWorker' in navigator && 'Notification' in window)
/** iPhone: уведомления есть только у приложения, добавленного на экран «Домой». */
export const needsHomeScreen = Boolean(raw && vapidKey && 'standalone' in navigator && !('Notification' in window))

const token = async () => {
  const [{ initializeApp, getApps }, { getMessaging, getToken }] = await Promise.all([import('firebase/app'), import('firebase/messaging')])
  const app = getApps()[0] ?? initializeApp(JSON.parse(raw!))
  const sw = await navigator.serviceWorker.register('/firebase-messaging-sw.js?config=' + encodeURIComponent(raw!))
  return getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: sw })
}
export async function enablePush(): Promise<boolean> {
  if (!pushConfigured || (await Notification.requestPermission()) !== 'granted') return false
  await rpc('register_device', { p_token: await token() })
  return true
}
/** При каждом входе: токен мог смениться, а при прошлом выходе его удалили. */
export const refreshPush = () => { if (pushConfigured && Notification.permission === 'granted') void enablePush().catch(() => {}) }
/** При выходе: на этом телефоне может войти другой человек. */
export async function disablePush() {
  if (pushConfigured && Notification.permission === 'granted') await rpc('unregister_device', { p_token: await token() }).catch(() => {})
}
