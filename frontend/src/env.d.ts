/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_MODE?: 'real' | 'mock'
  readonly VITE_CUBE_DATA_SOURCE?: 'mock' | 'api'
  readonly VITE_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
