import { expect, it } from 'vitest'
import { mockAuthProvider } from '@/mock/auth'
import { mockNationalV2 } from '@/mock/nationalV2'
import { seedOverviewFixtures } from '@/mock/overviewFixtures'
import { mockRevisionProvider } from '@/mock/revision'

const login = async (username: string) =>
  (await mockAuthProvider.login({ username, password: 'Demo@123456' })).data.accessToken

it('默认开放期的省、市、企业进度按同一批备案和填报记录统计', async () => {
  seedOverviewFixtures()
  seedOverviewFixtures()
  const [province, city, yuxi, enterprise] = await Promise.all(
    ['demo_province', 'demo_city', 'demo_city_yuxi', 'demo_coverage_5'].map(login),
  )
  const initial = (await mockRevisionProvider.provinceOverview('', province)).data
  await mockNationalV2.periods(province)
  const [overview, cityOverview, yuxiOverview, enterpriseOverview] = await Promise.all([
    mockRevisionProvider.provinceOverview('', province),
    mockRevisionProvider.cityOverview('', city),
    mockRevisionProvider.cityOverview('', yuxi),
    mockRevisionProvider.enterpriseOverview('', enterprise),
  ])

  expect(overview.data).toMatchObject({
    selectedPeriod: { periodCode: 'MOCK_OPEN' },
    provinceTotals: {
      eligibleEnterpriseCount: 6, realSubmittedCount: 4, proxyCount: 0, notCoveredCount: 2, pendingCount: 2,
    },
    pendingReportCount: 1,
    approvedReportCount: 2,
  })
  expect(overview.data.provinceTotals).toEqual(initial.provinceTotals)
  expect(overview.data.cityProgress).toEqual(initial.cityProgress)
  expect(cityOverview.data).toMatchObject({ eligibleEnterpriseCount: 3, realSubmittedCount: 3, notCoveredCount: 0 })
  expect(yuxiOverview.data).toMatchObject({ eligibleEnterpriseCount: 3, realSubmittedCount: 1, notCoveredCount: 2 })
  expect(enterpriseOverview.data).toMatchObject({ filingStatus: 'APPROVED', reportStatus: null })
  const progress = await mockRevisionProvider.progress({ periodCode: 'MOCK_OPEN', cityCode: '530400', page: 0, size: 10 }, province)
  expect(progress.data.items.map(row => row.reportStatus).sort()).toEqual(['APPROVED_PROVINCE', 'NOT_SUBMITTED', 'NOT_SUBMITTED'])
})
