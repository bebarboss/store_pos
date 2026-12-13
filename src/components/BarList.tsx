export interface Bar {
  key: string
  label: string
  value: number
  display: string
  selected?: boolean
}

/** แถบแนวนอน: ชื่อ | แถบ | ค่า */
export default function BarList({ bars, empty }: { bars: Bar[]; empty: string }) {
  if (!bars.length) return <p className="mute">{empty}</p>
  const max = Math.max(...bars.map((b) => b.value), 1)
  return (
    <div>
      {bars.map((b) => (
        <div className={'hb' + (b.selected ? ' sel' : '')} key={b.key}>
          <span title={b.label}>{b.label}</span>
          <div role="presentation"><i style={{ width: `${(b.value / max) * 100}%` }} /></div>
          <span className="num">{b.display}</span>
        </div>
      ))}
    </div>
  )
}
