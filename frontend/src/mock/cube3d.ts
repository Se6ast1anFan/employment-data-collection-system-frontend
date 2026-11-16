import { ApiError } from '@/services/api'
import { roundedPercent } from '@/utils/week6'
import { familyOf, type CubeDataService, type CubeMetadata, type CubeQuery, type Level, type Metrics } from '@/types/cube3d'

const counties = [
  ['530102', '五华区', '530100'], ['530111', '官渡区', '530100'],
  ['530302', '麒麟区', '530300'], ['530324', '罗平县', '530300'],
  ['532901', '大理市', '532900'], ['532924', '宾川县', '532900'],
] as const
const industryCodes = ['C35', 'C13', 'E47', 'G54'] as const
const natureCodes = ['private', 'state', 'mixed'] as const

const metadata: CubeMetadata = {
  maxCells: 1800, maxAxisMembers: 24,
  members: {
    province: [{ id: '530000', label: '云南省' }],
    city: [
      { id: '530100', label: '昆明市', parentId: '530000' },
      { id: '530300', label: '曲靖市', parentId: '530000' },
      { id: '532900', label: '大理州', parentId: '530000' },
    ],
    county: counties.map(([id, label, parentId]) => ({ id, label, parentId })).flat(),
    industryGroup: [{ id: 'C', label: '制造业' }, { id: 'E', label: '建筑业' }, { id: 'G', label: '交通运输业' }],
    industry: ['专用设备制造', '农副食品加工', '房屋建筑', '道路运输'].map((label, i) =>
      ({ id: industryCodes[i], label, parentId: industryCodes[i][0] })).flat(),
    nature: ['民营企业', '国有企业', '混合所有制企业'].map((label, i) => ({ id: natureCodes[i], label })).flat(),
    year: [{ id: '2026', label: '2026 年' }],
    quarter: [1, 2, 3].map(q => ({ id: '2026-Q' + q, label: '2026 年第 ' + q + ' 季度', parentId: '2026' })).flat(),
    month: Array.from({ length: 9 }, (_, i) => ({
      id: '2026-' + String(i + 1).padStart(2, '0'), label: '2026 年 ' + (i + 1) + ' 月',
      parentId: '2026-Q' + (1 + Math.floor(i / 3)),
    })).flat(),
  },
}

interface Fact { company: string; keys: Record<Level, string>; baseline: number; current: number }
const levels = Object.keys(metadata.members) as Level[]
const facts = counties.flatMap(([county, , city], district) => Array.from({ length: 8 }, (_, local) => {
  const company = district * 8 + local
  const industry = industryCodes[(local + district * 2) % industryCodes.length]
  let last = 24 + (company * 73 % 381)
  return metadata.members.month.flatMap<Fact>((month, i) => {
    if (i === 8 || (company * 3 + i) % 17 === 0) return []
    const pattern = (company * 7 + i * 5) % 13
    const change = pattern < 3 ? 0 : Math.round(last * (pattern - 8) / 61)
    const current = company === 1 && i === 0 ? 0 : last + change
    const baseline = i === 0 || (i === 1 && company % 17 === 0) ? current : last
    last = current
    return [{ company: 'MOCK-' + company, baseline, current, keys: {
      province: '530000', city, county, industry, industryGroup: industry[0],
      nature: natureCodes[(company + district) % natureCodes.length],
      year: '2026', quarter: month.parentId!, month: month.id,
    } }]
  })
})).flat()

function summarize(rows: Fact[]): Metrics {
  if (!rows.length) return { companies: null, baseline: null, current: null, net: null, reduction: null, rate: null }
  let baseline = 0, current = 0, reduction = 0
  const companies = new Set<string>()
  for (const row of rows) {
    companies.add(row.company)
    baseline += row.baseline
    current += row.current
    reduction += Math.max(row.baseline - row.current, 0)
  }
  return { companies: companies.size, baseline, current, net: current - baseline, reduction,
    rate: roundedPercent(current - baseline, baseline) }
}

function scope({ axes, filters }: CubeQuery) {
  if (axes.length !== 3 || axes.some(level => !levels.includes(level)) || new Set(axes.map(familyOf)).size !== 3) {
    throw new ApiError(400, '三个轴必须选择不同维度。', 'INVALID_AXES')
  }
  const active = (Object.keys(filters) as Level[]).map(level => {
    const ids = filters[level]!
    if (!levels.includes(level) || ids.some(id => !metadata.members[level].some(member => member.id === id))) {
      throw new ApiError(400, '筛选项已失效，请重置筛选。', 'INVALID_FILTER')
    }
    return { level, ids: new Set(ids) }
  }).filter(filter => filter.ids.size)
  return facts.filter(fact => active.every(({ level, ids }) => ids.has(fact.keys[level])))
}

function scopedMembers(level: Level, rows: Fact[]) {
  const ids = new Set(rows.map(row => row.keys[level]))
  return metadata.members[level].filter(member => ids.has(member.id))
}

export const mockCubeService: CubeDataService = {
  async getMetadata() { return metadata },
  async queryCube(query) {
    const rows = scope(query)
    const [x, y, z] = query.axes
    const members = [scopedMembers(x, rows), scopedMembers(y, rows), scopedMembers(z, rows)] as const
    if (members.some(axis => axis.length > metadata.maxAxisMembers) ||
        members.reduce((count, axis) => count * axis.length, 1) > metadata.maxCells) {
      throw new ApiError(422, '维度组合过多，请缩小筛选范围或选择更高汇总层级。', 'CUBE_LIMIT_EXCEEDED')
    }
    const groups = new Map<string, { coordinates: [string, string, string]; rows: Fact[] }>()
    for (const row of rows) {
      const coordinates: [string, string, string] = [row.keys[x], row.keys[y], row.keys[z]]
      const key = JSON.stringify(coordinates)
      const group = groups.get(key) ?? { coordinates, rows: [] }
      if (!groups.has(key)) groups.set(key, group)
      group.rows.push(row)
    }
    return { members: [...members], cells: [...groups.values()].map(group =>
      ({ coordinates: group.coordinates, metrics: summarize(group.rows), periodCount: new Set(group.rows.map(row => row.keys.month)).size })).flat() }
  },
  async queryCellDetail(query) {
    if (query.coordinates.length !== 3 || query.coordinates.some((id, i) =>
      !metadata.members[query.axes[i]]?.some(member => member.id === id))) {
      throw new ApiError(400, '选中的单元格无效。', 'INVALID_COORDINATES')
    }
    const rows = scope(query).filter(row => query.axes.every((level, i) => row.keys[level] === query.coordinates[i]))
    return {
      members: Object.fromEntries(levels.map(level => [level, scopedMembers(level, rows)])) as CubeMetadata['members'],
      metrics: summarize(rows),
    }
  },
}
