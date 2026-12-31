import { StrictMode, lazy, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes, useSearchParams } from 'react-router'
import './index.css'
import { configured, emailLink, type Role } from './lib/api'
import { I18n } from './lib/i18n'
import { SessionProvider, useSession } from './lib/session'
import { Loading, Toasts } from './components/ui'
import Auth, { NewPassword } from './pages/Auth'

const Landing = lazy(() => import('./pages/Landing'))
const ClientHome = lazy(() => import('./pages/ClientHome'))
const NewOrder = lazy(() => import('./pages/NewOrder'))
const OrderPage = lazy(() => import('./pages/OrderPage'))
const History = lazy(() => import('./pages/History'))
const Profile = lazy(() => import('./pages/Profile'))
const Courier = lazy(() => import('./pages/Courier'))
const Track = lazy(() => import('./pages/Track'))
const Admin = lazy(() => import('./pages/admin/Admin'))

function Guard({ role, children }: { role?: Role; children: ReactNode }) {
  const { ready, userId, profile } = useSession()
  if (!ready) return <Loading />
  if (!userId) return <Navigate to="/login" replace />
  if (role && profile?.role !== role) return <Navigate to="/client" replace />
  return children
}
function Start() {
  const { ready, userId, profile, recovery } = useSession()
  if (!ready) return <Loading />
  if (!userId) return emailLink.expired ? <Auth /> : <Landing />
  if (recovery) return <NewPassword />
  return <Navigate to={'/' + profile!.role} replace />
}
/** `?up` — сразу регистрация, `?next=courier` — после входа открыть заявку курьера. */
function Login() {
  const { ready, userId, profile } = useSession(), [q] = useSearchParams()
  if (!ready) return <Loading />
  if (!userId) return <Auth key={String(q.has('up'))} up={q.has('up')} />
  return <Navigate to={q.get('next') === 'courier' && profile!.role !== 'admin' ? '/courier' : '/'} replace />
}
const App = () => (
  <Suspense fallback={<Loading />}><Routes>
    <Route path="/" element={<Start />} />
    <Route path="/login" element={<Login />} />
    <Route path="/t/:token" element={<Track />} />
    <Route path="/client" element={<Guard><ClientHome /></Guard>} />
    <Route path="/client/new" element={<Guard><NewOrder /></Guard>} />
    <Route path="/client/history" element={<Guard><History side="client" /></Guard>} />
    <Route path="/client/orders/:id" element={<Guard><OrderPage /></Guard>} />
    <Route path="/profile" element={<Guard><Profile /></Guard>} />
    <Route path="/courier" element={<Guard><Courier /></Guard>} />
    <Route path="/courier/history" element={<Guard role="courier"><History side="courier" /></Guard>} />
    <Route path="/admin/*" element={<Guard role="admin"><Admin /></Guard>} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></Suspense>
)
createRoot(document.getElementById('root')!).render(
  <StrictMode>{configured
    ? <I18n><Toasts><BrowserRouter><SessionProvider><App /></SessionProvider></BrowserRouter></Toasts></I18n>
    : <p className="p-8 text-lg">Не задан адрес базы. Скопируйте app/.env.example в app/.env.local и укажите VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY.</p>}
  </StrictMode>)
