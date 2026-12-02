import type { ComponentPublicInstance } from 'vue'

declare global {
  interface Window {
    collabExtension: ComponentPublicInstance
  }
}
