import { isAndroidHost } from './android.ts'

// Only loopback may call the PC server. All hosted inference runs in the browser.
export const androidPhone = /Android/i.test(globalThis.navigator?.userAgent ?? '')
export const androidApp = () => isAndroidHost()
export const pcModel = ['localhost', '127.0.0.1', '[::1]'].includes(
  globalThis.location?.hostname ?? '',
)
export const iphoneLink = pcModel
  ? 'https://limitbreak-ascent.pages.dev'
  : (globalThis.location?.origin ?? 'https://limitbreak-ascent.pages.dev')
