// Preview controls only. The panel is the real panel/regia.js with a stand-in Orca host.
// Query parameters: ?view=panoramica|coda|flussi|ufficio|incroci, ?theme=dark|light, ?clean=1.
const params = new URLSearchParams(location.search)
const view = params.get('view') ?? 'panoramica'
const theme = params.get('theme') === 'light' ? 'light' : 'dark'
const clean = params.get('clean') === '1'

document.documentElement.classList.toggle('light', theme === 'light')
document.body.classList.toggle('preview-clean', clean)
for (const button of document.querySelectorAll('[data-preview-theme]')) {
  button.setAttribute('aria-pressed', String(button.dataset.previewTheme === theme))
}

const viewButtons = [...document.querySelectorAll('[data-preview-view]')]
for (const button of viewButtons) {
  button.setAttribute('aria-pressed', String(button.dataset.previewView === view))
}

function selectView(id) {
  const tab = document.querySelector(`#schede [data-vista="${id}"]`)
  if (!tab) return false
  tab.click()
  for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.previewView === id))
  return true
}

// regia.js asks its host for the picture asynchronously, so the tabs do not exist on the first tick.
const ready = setInterval(() => {
  if (!selectView(view)) return
  clearInterval(ready)
}, 50)

for (const button of viewButtons) {
  button.addEventListener('click', () => selectView(button.dataset.previewView))
}

for (const button of document.querySelectorAll('[data-preview-theme]')) {
  button.addEventListener('click', () => {
    const next = button.dataset.previewTheme
    document.documentElement.classList.toggle('light', next === 'light')
    for (const other of document.querySelectorAll('[data-preview-theme]')) other.setAttribute('aria-pressed', String(other.dataset.previewTheme === next))
  })
}

// Keep the preview buttons honest when a view is picked inside the panel (the panel's own tab bar).
document.addEventListener('click', (event) => {
  const tab = event.target instanceof Element ? event.target.closest('#schede [data-vista]') : null
  if (!tab) return
  for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.previewView === tab.dataset.vista))
})
