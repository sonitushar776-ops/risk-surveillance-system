import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { WebSocketProvider } from './context/WebSocketContext'
import Sidebar from './components/layout/Sidebar'
import Topbar from './components/layout/Topbar'

// Pages (lazy loaded for code splitting)
const LoginPage       = React.lazy(() => import('./pages/LoginPage'))
const DashboardPage   = React.lazy(() => import('./pages/DashboardPage'))
const RiskMonitorPage = React.lazy(() => import('./pages/RiskMonitorPage'))
const SurveillancePage = React.lazy(() => import('./pages/SurveillancePage'))
const AlertCenterPage  = React.lazy(() => import('./pages/AlertCenterPage'))
const AuditLogPage     = React.lazy(() => import('./pages/AuditLogPage'))
const InfraPage        = React.lazy(() => import('./pages/InfrastructurePage'))
const TradersPage      = React.lazy(() => import('./pages/TradersPage'))
const BrokersPage      = React.lazy(() => import('./pages/BrokersPage'))
const SettingsPage     = React.lazy(() => import('./pages/SettingsPage'))
const MarketDataSetupPage    = React.lazy(() => import('./pages/MarketDataSetupPage'))
const UpstoxCallbackPage     = React.lazy(() => import('./pages/UpstoxCallbackPage'))

// ─── Protected route wrapper ──────────────────────────────────────────────────
function RequireAuth({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth()
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />
}

// ─── Authenticated layout ──────────────────────────────────────────────────────
function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <WebSocketProvider>
      <div className="flex min-h-screen bg-surface-900">
        <Sidebar />
        <div className="main-content">
          <Topbar />
          <main className="flex-1">
            <React.Suspense fallback={<PageLoader />}>
              {children}
            </React.Suspense>
          </main>
        </div>
      </div>
    </WebSocketProvider>
  )
}

function PageLoader() {
  return (
    <div className="flex items-center justify-center h-64">
      <div className="flex flex-col items-center gap-3">
        <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <span className="text-xs text-surface-500">Loading…</span>
      </div>
    </div>
  )
}

// ─── Root App ─────────────────────────────────────────────────────────────────
export default function App() {
  return (
    <AuthProvider>
      <React.Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Public */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/upstox/callback" element={<UpstoxCallbackPage />} />

          {/* Protected — all inside AppLayout */}
          <Route path="/*" element={
            <RequireAuth>
              <AppLayout>
                <Routes>
                  <Route path="/dashboard"      element={<DashboardPage />} />
                  <Route path="/risk-monitor"   element={<RiskMonitorPage />} />
                  <Route path="/surveillance"   element={<SurveillancePage />} />
                  <Route path="/alerts"         element={<AlertCenterPage />} />
                  <Route path="/audit-log"      element={<AuditLogPage />} />
                  <Route path="/infrastructure" element={<InfraPage />} />
                  <Route path="/traders"        element={<TradersPage />} />
                  <Route path="/brokers"        element={<BrokersPage />} />
                  <Route path="/settings"       element={<SettingsPage />} />
                  <Route path="/market-data"    element={<MarketDataSetupPage />} />
                  <Route path="/"               element={<Navigate to="/dashboard" replace />} />
                  <Route path="*"               element={<Navigate to="/dashboard" replace />} />
                </Routes>
              </AppLayout>
            </RequireAuth>
          } />
        </Routes>
      </React.Suspense>
    </AuthProvider>
  )
}
