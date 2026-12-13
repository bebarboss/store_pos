import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

/** เครื่องอื่นเพิ่มเมนูหรือขายแล้ว หน้าจอนี้อัปเดตเอง */
export function useRealtime(enabled: boolean) {
  const qc = useQueryClient()
  useEffect(() => {
    if (!enabled) return
    const ch = supabase
      .channel('pos-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () =>
        qc.invalidateQueries({ queryKey: ['products'] }),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, () =>
        qc.invalidateQueries({ queryKey: ['categories'] }),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sales' }, () => {
        qc.invalidateQueries({ queryKey: ['report'] })
        qc.invalidateQueries({ queryKey: ['week'] })
      })
      .subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
  }, [enabled, qc])
}
