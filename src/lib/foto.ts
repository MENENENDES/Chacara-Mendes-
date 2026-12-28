/** Reduz a foto para no máximo `lado` px e JPEG, para enviar rápido mesmo com internet fraca. */
export async function reduzirFoto(arquivo: File, lado = 1600, qualidade = 0.82): Promise<Blob> {
  const url = URL.createObjectURL(arquivo)
  try {
    const img = await new Promise<HTMLImageElement>((ok, falha) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = () => falha(new Error('Não foi possível abrir a foto.'))
      i.src = url
    })
    const esc = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * esc)
    c.height = Math.round(img.naturalHeight * esc)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return await new Promise<Blob>((ok, falha) => c.toBlob((b) => (b ? ok(b) : falha(new Error('Foto inválida.'))), 'image/jpeg', qualidade))
  } finally {
    URL.revokeObjectURL(url)
  }
}
