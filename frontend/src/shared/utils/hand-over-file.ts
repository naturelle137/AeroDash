/** Gives a text file to the pilot: through the share sheet on phones that have one, else as a download. */

/** False when the pilot closed the share sheet: nothing was saved. */
export async function handOverFile(name: string, text: string): Promise<boolean> {
  // Chromium shares no .json files, so the shared copy is the same content as a text file.
  const file = new File([text], name.replace(/\.json$/, '.txt'), { type: 'text/plain' })
  if (window.matchMedia?.('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (err) {
      if ((err as { name?: unknown } | null)?.name === 'AbortError') return false
      // A refused share still has to produce the file.
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Deferred: some browsers drop the download when the URL is revoked in the same tick.
  setTimeout(() => URL.revokeObjectURL(url), 0)
  return true
}
