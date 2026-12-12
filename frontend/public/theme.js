try {
  const stored = localStorage.getItem('aerodash-theme')
  document.documentElement.dataset.theme = stored === 'light' || stored === 'dark'
    ? stored
    : window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
} catch {
  // The app applies its fallback when browser storage is unavailable.
}
