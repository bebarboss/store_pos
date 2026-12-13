export const TZ = 'Asia/Bangkok'

/** วันที่ธุรกิจ YYYY-MM-DD ตามเวลาไทย (ตรงกับ business_date ใน DB) */
export function businessDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

/** แปลง YYYY-MM-DD เป็น Date ที่เที่ยงวันเวลาไทย (กันวันเลื่อนเพราะเขตเวลา) */
export function keyToDate(key: string): Date {
  return new Date(key + 'T12:00:00+07:00')
}

export function addDays(key: string, n: number): string {
  const d = keyToDate(key)
  d.setUTCDate(d.getUTCDate() + n)
  return businessDate(d)
}

/** "วันเสาร์ที่ 13 ธันวาคม พ.ศ. 2569" */
export function thLongDate(d: Date = new Date()): string {
  return d.toLocaleDateString('th-TH', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

/** "13 ธ.ค. 2569" */
export function thShortDate(key: string): string {
  return keyToDate(key).toLocaleDateString('th-TH', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' })
}

/** "ส. 13" */
export function thWeekdayDay(key: string): string {
  return keyToDate(key).toLocaleDateString('th-TH', { timeZone: TZ, weekday: 'short', day: 'numeric' })
}

/** "14:05" */
export function thTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('th-TH', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })
}

/** "13/12/2569 14:05:09" */
export function thDateTime(iso: string): string {
  return new Date(iso).toLocaleString('th-TH', { timeZone: TZ })
}

export const billNo = (n: number) => '#' + String(n).padStart(4, '0')
