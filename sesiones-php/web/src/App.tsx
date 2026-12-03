import { lazy, Suspense } from 'react'
import { BrowserRouter, MemoryRouter, Route, Routes } from 'react-router'
import { Loading, NotFound } from '@/components/Status'
import { Entrar, Olvide, Registro, Restablecer } from '@/pages/Auth'
import { Confirmado, PagarSaldo, PagoDemo } from '@/pages/Booking'
import { ContractPage } from '@/pages/Contract'
import { Home } from '@/pages/Home'
import { ProfilePage } from '@/pages/Profile'

// El panel y la galería se cargan aparte para que la tarjeta pública sea ligera.
const admin = () => import('@/pages/Admin')
const AdminLayout = lazy(() => admin().then((m) => ({ default: m.AdminLayout })))
const AdminHome = lazy(() => admin().then((m) => ({ default: m.AdminHome })))
const Entregas = lazy(() => admin().then((m) => ({ default: m.Entregas })))
const EntregaEditor = lazy(() => admin().then((m) => ({ default: m.EntregaEditor })))
const Perfil = lazy(() => admin().then((m) => ({ default: m.Perfil })))
const Cobros = lazy(() => import('@/pages/Cobros').then((m) => ({ default: m.Cobros })))
const ChargePage = lazy(() => import('@/pages/ChargePage').then((m) => ({ default: m.ChargePage })))
const Plan = lazy(() => import('@/pages/Plan').then((m) => ({ default: m.Plan })))
const Finanzas = lazy(() => import('@/pages/Finance').then((m) => ({ default: m.Finanzas })))
const Super = lazy(() => admin().then((m) => ({ default: m.Super })))
const ClientGalleryPage = lazy(() => import('@/pages/ClientGalleryPage').then((m) => ({ default: m.ClientGalleryPage })))

const DEMO = import.meta.env.VITE_DEMO === '1'
const DemoShell = DEMO ? lazy(() => import('@/demo/DemoShell').then((m) => ({ default: m.DemoShell }))) : null

export function App() {
  const Router = DEMO ? MemoryRouter : BrowserRouter
  return (
    <Router>
      {DemoShell && (
        <Suspense fallback={null}>
          <DemoShell />
        </Suspense>
      )}
      <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/registro" element={<Registro />} />
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/olvide" element={<Olvide />} />
        <Route path="/restablecer" element={<Restablecer />} />
        <Route path="/pago-demo" element={<PagoDemo />} />
        <Route path="/g/:slug" element={<ClientGalleryPage />} />
        <Route path="/c/:token" element={<ContractPage />} />
        <Route path="/p/:token" element={<ChargePage />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminHome />} />
          <Route path="entregas" element={<Entregas />} />
          <Route path="entregas/:id" element={<EntregaEditor />} />
          <Route path="perfil" element={<Perfil />} />
          <Route path="finanzas" element={<Finanzas />} />
          <Route path="cobros" element={<Cobros />} />
          <Route path="plan" element={<Plan />} />
          <Route path="super" element={<Super />} />
        </Route>
        <Route path="/:handle" element={<ProfilePage />} />
        <Route path="/:handle/confirmado" element={<Confirmado />} />
        <Route path="/:handle/pagar" element={<PagarSaldo />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
    </Router>
  )
}
