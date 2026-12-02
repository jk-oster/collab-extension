import { createApp } from 'vue'
import { createIsolatedElement } from '@webext-core/isolated-element'
import App from '@/components/App.vue'
import contentCss from '@/style/content.scss?inline'
import { OVERLAY_TARGET_ID, OVERLAY_TARGET_KEY } from '@/content-scripts/overlay'

const HOST_TAG = 'collab-extension-ui'

async function mountApp() {
  const { parentElement, isolatedElement } = await createIsolatedElement({
    name: HOST_TAG,
    mode: 'open',
    css: { textContent: contentCss },
    isolateEvents: ['keydown', 'keyup', 'keypress'],
  })

  // Host-page rules (e.g. `* { all: unset }`) beat `:host` rules from the shadow tree.
  // The same layout is set inline so the host keeps its origin and stacking order.
  Object.assign(parentElement.style, {
    position: 'absolute',
    top: '0',
    left: '0',
    width: '100%',
    height: '0',
    overflow: 'visible',
    zIndex: '2147483647',
    pointerEvents: 'none',
  })

  document.body.appendChild(parentElement)

  // Shapes teleport out of the fixed sidebar but stay in the shadow root. `mount`
  // empties its container, so the overlay is appended afterwards as a sibling.
  const overlay = document.createElement('div')
  overlay.id = OVERLAY_TARGET_ID

  const vueApp = createApp(App)
  vueApp.provide(OVERLAY_TARGET_KEY, overlay)

  window.collabExtension = vueApp.mount(isolatedElement)
  isolatedElement.appendChild(overlay)
}

void mountApp()
