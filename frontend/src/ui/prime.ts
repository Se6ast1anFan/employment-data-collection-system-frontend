import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'

const preset = definePreset(Aura, {
  primitive: { borderRadius: { sm: '6px', md: '9px', lg: '12px', xl: '20px' } },
  semantic: {
    primary: {
      50: '#eff6ff', 100: '#dbeaff', 200: '#bed9ff', 300: '#8cbcff', 400: '#569dff',
      500: '#007aff', 600: '#0068d6', 700: '#0059b9', 800: '#124789', 900: '#163a6e', 950: '#14254a',
    },
    colorScheme: {
      light: {
        primary: { color: '{primary.600}', contrastColor: '#ffffff', hoverColor: '{primary.700}', activeColor: '{primary.800}' },
        highlight: { background: '{primary.50}', color: '{primary.800}', focusBackground: '{primary.100}', focusColor: '{primary.900}' },
      },
    },
    focusRing: { width: '2px', style: 'solid', color: '{primary.500}', offset: '2px' },
  },
  components: {
    card: { root: { borderRadius: '18px', shadow: '0 2px 8px rgba(24, 39, 65, .045)' }, body: { padding: '1.25rem' } },
    button: { root: { borderRadius: '9px' } },
  },
})

export const primeOptions = {
  theme: { preset, options: { darkModeSelector: false as const } },
  locale: { aria: { previousPageLabel: '上一页', nextPageLabel: '下一页', pageLabel: '第 {page} 页', close: '关闭' } },
}
