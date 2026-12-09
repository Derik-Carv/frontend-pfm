declare const __APP_VERSION__: string

export const APP_VERSION = typeof __APP_VERSION__ === 'string' && __APP_VERSION__ ? __APP_VERSION__ : '0.19.2'
export const APP_VERSION_LABEL = `v${APP_VERSION}`
