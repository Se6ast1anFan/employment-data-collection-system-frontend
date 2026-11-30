import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'

const preset = definePreset(Aura, {
  primitive: {
    borderRadius: { none: '0', xs: '4px', sm: '8px', md: '10px', lg: '14px', xl: '22px' },
    focusRing: { width: '2px', style: 'solid', color: '{primary.500}', offset: '2px', shadow: 'none' },
  },
  semantic: {
    primary: {
      50: '#eef2ff', 100: '#e0e7ff', 200: '#c7d2fe', 300: '#a5b4fc', 400: '#818cf8',
      500: '#6366f1', 600: '#4f46e5', 700: '#4338ca', 800: '#3730a3', 900: '#312e81', 950: '#1e1b4b',
    },
    colorScheme: {
      light: {
        primary: { color: '{primary.600}', contrastColor: '#ffffff', hoverColor: '{primary.700}', activeColor: '{primary.800}' },
        highlight: { background: '{primary.50}', color: '{primary.800}', focusBackground: '{primary.100}', focusColor: '{primary.900}' },
        surface: {
          0: '#ffffff', 50: '#f7f9fd', 100: '#f1f5fb', 200: '#e4e9f3', 300: '#cbd6e7',
          400: '#94a3b8', 500: '#64748b', 600: '#475569', 700: '#334155', 800: '#1e293b', 900: '#0f172a', 950: '#020617',
        },
        content: {
          background: '{surface.0}', hoverBackground: '{surface.50}', borderColor: '{surface.200}',
          color: '{surface.900}', hoverColor: '{surface.900}',
        },
        text: {
          color: '{surface.900}', hoverColor: '{surface.900}',
          mutedColor: '{surface.500}', hoverMutedColor: '{surface.600}',
        },
        formField: {
          background: '{surface.0}', disabledBackground: '{surface.100}',
          borderColor: '{surface.300}', hoverBorderColor: '{primary.400}',
          focusBorderColor: '{primary.500}', placeholderColor: '{surface.400}',
          floatLabelColor: '{surface.500}', floatLabelFocusColor: '{primary.600}',
        },
      },
    },
  },
  components: {
    card: {
      root: { borderRadius: '22px', shadow: '0 1px 2px rgba(15,23,42,.04), 0 14px 36px -22px rgba(15,23,42,.26)' },
      body: { padding: '22px 24px' },
    },
    button: {
      root: {
        borderRadius: '10px',
        paddingX: '1rem',
        paddingY: '0.55rem',
        secondary: {
          background: '#ffffff', hoverBackground: '#f7f9ff', activeBackground: '#eef2ff',
          borderColor: '#cbd6e7', hoverBorderColor: '#b8c6e2', activeBorderColor: '#a5b4fc',
          color: '#33425c', hoverColor: '#4f46e5', activeColor: '#4338ca',
        },
      },
    },
    inputtext: { root: { borderRadius: '12px', paddingX: '0.85rem', paddingY: '0.7rem' } },
    textarea: { root: { borderRadius: '12px', paddingX: '0.85rem', paddingY: '0.7rem' } },
    tag: { root: { fontSize: '11.5px', fontWeight: '650', padding: '2px 10px', borderRadius: '999px' } },
    message: { root: { borderRadius: '14px', borderWidth: '1px' }, content: { padding: '12px 14px', gap: '10px' } },
    progressbar: { root: { borderRadius: '999px', height: '24px' } },
  },
})

export const primeOptions = {
  theme: { preset, options: { darkModeSelector: false as const } },
  locale: { aria: { previousPageLabel: '上一页', nextPageLabel: '下一页', pageLabel: '第 {page} 页', close: '关闭' } },
}
