/**
 * ย่อรูปก่อนอัปโหลด: ด้านยาวสุดไม่เกิน maxSide px แปลงเป็น JPEG
 * รูป HEIC จากกล้อง iPad — Safari แปลงให้เองเมื่อเลือกผ่าน <input accept="image/*">
 */
export function shrinkImage(file: File, maxSide = 600, quality = 0.82): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        URL.revokeObjectURL(url)
        reject(new Error('เบราว์เซอร์นี้ย่อรูปไม่ได้'))
        return
      }
      // พื้นขาวกันรูป PNG โปร่งใสกลายเป็นดำเมื่อเป็น JPEG
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('แปลงรูปไม่ได้'))), 'image/jpeg', quality)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('เปิดไฟล์รูปไม่ได้'))
    }
    img.src = url
  })
}
