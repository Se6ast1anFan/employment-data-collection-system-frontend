import { describe, expect, it } from 'vitest'
import { mockCubeService as service } from '@/mock/cube3d'
import { formatMetric, type CubeQuery } from '@/types/cube3d'

const base: CubeQuery = { axes: ['city', 'industryGroup', 'quarter'], filters: {} }

describe('3D 数据立方体 Mock 聚合', () => {
  it('固定数据重复查询一致，包含增加、减少与零值', async () => {
    const first = await service.queryCube(base)
    expect(first).toEqual(await service.queryCube(base))
    const values = first.cells.map(cell => cell.metrics.net)
    expect(values.some(value => value! > 0)).toBe(true)
    expect(values.some(value => value! < 0)).toBe(true)
    expect((await service.queryCube({ ...base, filters: { month: ['2026-01'] } })).cells.every(cell => cell.metrics.net === 0)).toBe(true)
    expect(new Set(first.cells.map(cell => JSON.stringify(cell.coordinates))).size).toBe(first.cells.length)
  })

  it('维度旋转保持相同组合的指标和去重人数', async () => {
    const first = await service.queryCube(base)
    const pivot = await service.queryCube({ ...base, axes: ['quarter', 'city', 'industryGroup'] })
    expect(pivot.cells).toHaveLength(first.cells.length)
    for (const cell of first.cells) {
      const [x, y, z] = cell.coordinates
      expect(pivot.cells.find(row => row.coordinates.join('/') === [z, x, y].join('/'))?.metrics).toEqual(cell.metrics)
    }
  })

  it('跨维切块和层级交集只保留实际匹配的样本', async () => {
    const filters = { city: ['530100', '530300'], industryGroup: ['C', 'E'], quarter: ['2026-Q1', '2026-Q2'] }
    const cube = await service.queryCube({ ...base, filters })
    expect(cube.members.map(axis => axis.length)).toEqual([2, 2, 2])
    expect(cube.cells.every(cell => cell.coordinates.every((id, i) => Object.values(filters)[i].includes(id)))).toBe(true)
    expect((await service.queryCube({ ...base, filters: { city: ['530100'], county: ['530302'] } })).cells).toEqual([])
  })

  it('地区、行业、时间层级汇总加总一致，跨期企业去重且占比重算', async () => {
    const top = await service.queryCube({ axes: ['province', 'industryGroup', 'year'], filters: { industryGroup: ['C'] } })
    const bottom = await service.queryCube({ axes: ['county', 'industry', 'month'], filters: { industryGroup: ['C'] } })
    const parent = top.cells[0].metrics
    expect(parent.companies).toBe(55)
    expect(top.cells[0].periodCount).toBe(8)
    for (const measure of ['baseline', 'current', 'net', 'reduction'] as const) {
      expect(parent[measure]).toBe(bottom.cells.reduce((sum, cell) => sum + cell.metrics[measure]!, 0))
    }
    expect(parent.rate).toBeCloseTo(parent.net! / parent.baseline! * 100, 2)
    expect(bottom.cells.reduce((sum, cell) => sum + cell.metrics.companies!, 0)).toBeGreaterThan(parent.companies!)
  })

  it('详情包含真实覆盖成员和聚合值，空期无样本，零建档无占比', async () => {
    const query: CubeQuery = { axes: ['county', 'industry', 'nature'], filters: {
      month: ['2026-01'], industryGroup: ['C'], county: ['530102'],
    } }
    const cube = await service.queryCube(query)
    const zero = cube.cells.find(cell => cell.metrics.baseline === 0)!
    expect(zero.metrics).toEqual({ companies: 1, baseline: 0, current: 0, net: 0, reduction: 0, rate: null })
    const detail = await service.queryCellDetail({ ...query, coordinates: zero.coordinates })
    expect(detail.metrics).toEqual(zero.metrics)
    expect(detail.members.month.map(member => member.id)).toEqual(['2026-01'])
    const emptyQuery = { ...query, filters: { ...query.filters, month: ['2026-09'] } }
    expect((await service.queryCube(emptyQuery)).cells).toEqual([])
    expect((await service.queryCellDetail({ ...emptyQuery, coordinates: zero.coordinates })).metrics.companies).toBeNull()
    expect(formatMetric('baseline', 0)).toBe('0 人')
    expect(formatMetric('baseline', 2, true)).toBe('2 人次')
    expect(formatMetric('rate', null)).toBe('—')
    expect(formatMetric('rate', -4.25)).toBe('-4.25%')
  })

  it('拒绝重复维度、未知筛选及非法坐标', async () => {
    await expect(service.queryCube({ ...base, axes: ['city', 'county', 'quarter'] })).rejects.toMatchObject({ status: 400 })
    await expect(service.queryCube({ ...base, filters: { county: ['unknown'] } })).rejects.toMatchObject({ status: 400 })
    await expect(service.queryCellDetail({ ...base, coordinates: ['unknown', 'C', '2026-Q1'] })).rejects.toMatchObject({ status: 400 })
  })

  it('行业覆盖 20 个门类和 97 个大类，企业性质按相同备案代码下钻', async () => {
    const { members } = await service.getMetadata()
    expect(members.industryGroup).toHaveLength(20)
    expect(new Set(members.industry.map(item => item.id)).size).toBe(97)
    expect(members.natureGroup).toHaveLength(6)
    expect(members.nature).toHaveLength(23)
    expect((await service.queryCube(base)).members[1]).toHaveLength(20)
    const manufacturing = await service.queryCube({ axes: ['city', 'industry', 'quarter'], filters: { industryGroup: ['C'] } })
    expect(manufacturing.members[1]).toHaveLength(31)
    expect(manufacturing.members[1].every(item => item.parentId === 'C')).toBe(true)
    const domestic = await service.queryCube({ axes: ['city', 'nature', 'quarter'], filters: { natureGroup: ['100'] } })
    expect(domestic.members[1]).toHaveLength(12)
    expect(domestic.members[1].every(item => item.parentId === '100')).toBe(true)
  })
})
