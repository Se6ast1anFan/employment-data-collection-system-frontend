import { hasMockUsername, registerMockAccount } from '@/mock/auth'
import { managementMockFilings as filings } from '@/mock/filing'
import { managementMockState as reports } from '@/mock/report'
import { getMockRegionInfo, registerMockRegionPath } from '@/mock/system'
import type { ReviewEvent } from '@/types/review'
import { emptyProfile } from '@/utils/filing'
import { emptyReport } from '@/utils/report'

const password = 'Demo@123456'
const cities = [
  { orgId: '201', userId: '102', regionCode: 'DEMO_D', reviewer: '演示市级用户' },
  { orgId: '530400', userId: '95300', regionCode: '530402', reviewer: '玉溪市演示审核员' },
] as const
const enterprises = [
  { id: '95301', city: cities[0], name: '云杉装备（演示）', jobs: 116, status: 'APPROVED_PROVINCE' },
  { id: '95302', city: cities[0], name: '云舟商贸（演示）', jobs: 78, status: 'SUBMITTED_PROVINCE' },
  { id: '95303', city: cities[0], name: '云桥物流（演示）', jobs: 62, status: 'SUBMITTED_CITY' },
  { id: '95304', city: cities[1], name: '玉泉设备（演示）', jobs: 94, status: 'APPROVED_PROVINCE' },
  { id: '95305', city: cities[1], name: '玉川商贸（演示）', jobs: 48, status: null },
  { id: '95306', city: cities[1], name: '玉河物流（演示）', jobs: 52, status: null },
] as const

export function seedOverviewFixtures() {
  if (hasMockUsername('demo_city_yuxi')) return
  const period = reports.periods.find(item => item.code === 'MOCK_OPEN')
  if (!period?.openAt) return
  const submittedAt = period.openAt
  const approvedAt = new Date(Date.parse(period.startAt) - 86400000).toISOString()
  registerMockRegionPath([
    { code: 'DEMO_P', name: '演示省', level: 1 },
    { code: cities[1].orgId, name: '玉溪市（演示）', level: 2 },
    { code: cities[1].regionCode, name: '红塔区（演示）', level: 3 },
  ])
  registerMockAccount({ username: 'demo_city_yuxi', password, user: {
    id: cities[1].userId, orgId: cities[1].orgId, orgName: '玉溪市（演示）',
    displayName: cities[1].reviewer, roleCode: 'CITY',
  } })

  for (const [index, { id, city, name, jobs, status }] of enterprises.entries()) {
    const username = 'demo_coverage_' + (index + 1)
    const profile = {
      ...emptyProfile(), enterpriseName: name, organizationCode: 'MC' + id,
      natureParentCode: '100', natureCode: '111', industryParentCode: 'C', industryCode: '34',
    }
    const region = getMockRegionInfo(city.regionCode)!
    registerMockAccount({ username, password, user: {
      id, orgId: id, orgName: name, displayName: name, roleCode: 'ENTERPRISE',
    } })
    filings.records.set(id, {
      orgId: id, userId: id, username, orgName: name, regionCode: region.code,
      filingId: id, status: 'APPROVED', currentVersion: 1, profile,
      updatedAt: approvedAt, submittedAt: approvedAt, reviewedAt: approvedAt, returnReason: null,
      versions: new Map([[1, {
        filingId: id, version: 1, result: 'APPROVED', profile, region,
        submittedAt: approvedAt, reviewedAt: approvedAt, reason: null,
      }]]),
    })
    if (!status) continue

    const reportId = String(95401 + index)
    const key = id + ':' + period.code
    const form = { ...emptyReport(), baselineEmploymentCount: jobs, periodEmploymentCount: jobs, otherReason: '无' }
    const source = { baselineSourceKind: 'FIRST_SUBMISSION' as const, baselineSourcePeriodCode: period.code, baselineSourceReportId: null }
    const reviewEvents: ReviewEvent[] = []
    if (status !== 'SUBMITTED_CITY') reviewEvents.push({
      eventId: reportId + '-city', level: 'CITY', action: 'APPROVE',
      fromStatus: 'SUBMITTED_CITY', toStatus: 'SUBMITTED_PROVINCE', submissionVersion: 1,
      reviewerUserId: city.userId, reviewerOrgId: city.orgId, reviewerDisplayName: city.reviewer,
      reviewedAt: new Date(Date.parse(submittedAt) + 600000).toISOString(), comment: null,
    })
    if (status === 'APPROVED_PROVINCE') reviewEvents.push({
      eventId: reportId + '-province', level: 'PROVINCE', action: 'APPROVE',
      fromStatus: 'SUBMITTED_PROVINCE', toStatus: 'APPROVED_PROVINCE', submissionVersion: 1,
      reviewerUserId: '103', reviewerOrgId: '100', reviewerDisplayName: '演示省级用户',
      reviewedAt: new Date(Date.parse(submittedAt) + 1200000).toISOString(), comment: null,
    })
    reports.owners.set(reportId, { orgId: id, name, cityId: city.orgId, provinceId: '100' })
    reports.reports.set(key, {
      reportId, periodCode: period.code, status, currentVersion: 2 + reviewEvents.length, submissionVersion: 1,
      form, ...source, updatedAt: reviewEvents.at(-1)?.reviewedAt ?? submittedAt, submittedAt, latestReturn: null,
      filingEligible: true, windowStatus: 'OPEN', canWrite: false, blockedReason: 'ALREADY_SUBMITTED',
      baselineLocked: true, lockedBaselineEmploymentCount: jobs,
    })
    reports.histories.set(key, {
      reportId, periodCode: period.code, status, reviewEvents,
      snapshots: [{ form, ...source, submissionVersion: 1, submittedAt, submittedBy: id,
        result: 'SUBMITTED_CITY', filingId: id, filingVersion: 1 }],
    })
  }
}
