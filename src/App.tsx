import { Navigate, Route, Routes } from 'react-router-dom'
import { supabaseConfigured } from './lib/supabase'
import Layout from './components/Layout'
import Sell from './pages/Sell'
import Report from './pages/Report'
import Products from './pages/Products'
import Settings from './pages/Settings'

export default function App() {
  if (!supabaseConfigured) {
    return (
      <div className="center" style={{ padding: 24, textAlign: 'center' }}>
        <div>
          <h1 style={{ color: 'var(--ink)', fontSize: 22 }}>ยังไม่ได้ตั้งค่า Supabase</h1>
          <p>
            คัดลอก <code>.env.example</code> เป็น <code>.env.local</code> แล้วใส่ VITE_SUPABASE_URL และ
            VITE_SUPABASE_ANON_KEY จากนั้นรันใหม่
          </p>
        </div>
      </div>
    )
  }
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Sell />} />
        <Route path="report" element={<Report />} />
        <Route path="products" element={<Products />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
