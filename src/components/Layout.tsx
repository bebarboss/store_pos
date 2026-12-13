import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useSettings } from '../hooks/useCatalog'
import { useRealtime } from '../hooks/useRealtime'
import { useToday } from '../hooks/useToday'
import { thLongDate } from '../lib/date'
import { IconGear } from './Icons'

export default function Layout() {
  const settings = useSettings()
  const today = useToday()
  const loc = useLocation()
  const [online, setOnline] = useState(navigator.onLine)
  useRealtime(true)

  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  const shopName = settings.data?.shop_name || 'ขายหน้าร้าน'
  useEffect(() => {
    document.title = shopName + ' · POS'
  }, [shopName])

  const isSell = loc.pathname === '/'
  const tab = ({ isActive }: { isActive: boolean }) => (isActive ? 'active' : '')

  return (
    <div className="app">
      <header className="hdr">
        <div className="wrap">
          <h1>
            {shopName}
            <small key={today}>{thLongDate()}</small>
          </h1>
          <nav className="tabs" aria-label="เมนูหลัก">
            <NavLink to="/" end className={tab}>ขาย</NavLink>
            <NavLink to="/report" className={tab}>ยอดขาย</NavLink>
            <NavLink to="/products" className={tab}>สินค้า</NavLink>
          </nav>
          <div className="who">
            <NavLink to="/settings" className={tab} aria-label="ตั้งค่าร้าน" title="ตั้งค่าร้าน">
              <IconGear />
            </NavLink>
          </div>
        </div>
      </header>
      {!online && <div className="errbar" role="status">ไม่ได้เชื่อมต่ออินเทอร์เน็ต — ยังบันทึกบิลไม่ได้จนกว่าเน็ตจะกลับมา</div>}
      <main className={isSell ? 'sell-main' : ''}>
        <Outlet />
      </main>
    </div>
  )
}
