import type { EnterpriseAnalysisRow } from '@/types/revision'

export interface CubeFact extends EnterpriseAnalysisRow { periodCode: string }

interface Accumulator {
  companies: Set<string>
  baseline: number
  current: number
  reduction: number
}
const accumulator = (): Accumulator => ({ companies: new Set(), baseline: 0, current: 0, reduction: 0 })

function add(total: Accumulator, fact: CubeFact) {
  const change = fact.periodEmploymentCount - fact.baselineEmploymentCount
  total.companies.add(fact.enterpriseOrgId)
  total.baseline += fact.baselineEmploymentCount
  total.current += fact.periodEmploymentCount
  total.reduction += Math.max(0, -change)
}

export function aggregateCube(facts: readonly CubeFact[]) {
  const total = accumulator()
  for (const fact of facts) add(total, fact)
  return total
}
