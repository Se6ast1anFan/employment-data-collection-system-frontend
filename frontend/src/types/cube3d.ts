export const cubeFamilies = {
  region: ['province', 'city', 'county'],
  industry: ['industryGroup', 'industry'],
  nature: ['natureGroup', 'nature'],
  time: ['year', 'quarter', 'month'],
} as const

export type Family = keyof typeof cubeFamilies
export type Level = (typeof cubeFamilies)[Family][number]
export type Axes = [Level, Level, Level]
export type Filters = Partial<Record<Level, string[]>>

export const levelLabels: Record<Level, string> = {
  province: '省', city: '市 / 州', county: '县 / 区', industryGroup: '行业',
  industry: '二级行业', natureGroup: '企业性质', nature: '二级企业性质', year: '年', quarter: '季度', month: '调查期（月）',
}
export const measures = {
  companies: ['企业总数', '家'], baseline: ['建档期总岗位数', '人'],
  current: ['调查期总岗位数', '人'], net: ['岗位变化总数（净变化）', '人'],
  reduction: ['岗位减少总数', '人'], rate: ['岗位变化数量占比', '%'],
} as const
export type Measure = keyof typeof measures
export type Metrics = Record<Measure, number | null>

export interface Member {
  id: string
  label: string
  parentId?: string
}
export interface CubeMetadata {
  members: Record<Level, Member[]>
  maxCells: number
  maxAxisMembers: number
}
export interface CubeQuery { axes: Axes; filters: Filters }
export interface CubeCell { coordinates: [string, string, string]; metrics: Metrics; periodCount: number }
export interface CubeResult { members: [Member[], Member[], Member[]]; cells: CubeCell[] }
export interface CellDetailQuery extends CubeQuery { coordinates: CubeCell['coordinates'] }
export interface CellDetail {
  members: Record<Level, Member[]>
  metrics: Metrics
}
export interface CubeDataService {
  getMetadata(): Promise<CubeMetadata>
  queryCube(query: CubeQuery): Promise<CubeResult>
  queryCellDetail(query: CellDetailQuery): Promise<CellDetail>
}

export function familyOf(level: Level) {
  return (Object.keys(cubeFamilies) as Family[]).find(family =>
    (cubeFamilies[family] as readonly Level[]).includes(level))!
}

export function formatMetric(metric: Measure, value: number | null, observationPeriods = false) {
  if (value === null) return '—'
  const number = value.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
  if (metric === 'rate') return number + '%'
  const unit = observationPeriods && measures[metric][1] === '人' ? '人次' : measures[metric][1]
  return number + ' ' + unit
}
