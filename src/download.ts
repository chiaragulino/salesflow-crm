/** Fa scaricare al browser un file di testo creato dall'app. */
export function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  // Il browser deve poter iniziare a leggere il file prima della rimozione.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
