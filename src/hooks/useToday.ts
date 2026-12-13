import { useEffect, useState } from 'react'
import { businessDate } from '../lib/date'

/** วันที่ธุรกิจวันนี้ (เวลาไทย) อัปเดตเองเมื่อข้ามเที่ยงคืน */
export function useToday(): string {
  const [today, setToday] = useState(businessDate)
  useEffect(() => {
    const t = setInterval(() => setToday(businessDate()), 30_000)
    const onVis = () => document.visibilityState === 'visible' && setToday(businessDate())
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])
  return today
}
