import { config } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import { primeOptions } from '@/ui/prime'

config.global.plugins.push([PrimeVue, primeOptions])
