import { chartDemoFacts } from '@/mock/chartFixtures'
import { standardIndustries, standardNatures } from '@/utils/filingDictionaries'
import type { DataFilter } from '@/services/management'
import type { EffectiveReportRow, EnterpriseInfoRow } from '@/types/management'
import { emptyReport } from '@/utils/report'

export function chartDemoReports(query: DataFilter): EffectiveReportRow[] | undefined {
  return chartDemoFacts(query.periodCode, query)?.map(({ report, districtCode }) => {
    const form = {
      ...emptyReport(),
      baselineEmploymentCount: report.baselineEmploymentCount,
      periodEmploymentCount: report.periodEmploymentCount,
    }
    return {
      reportId: report.reportId, periodCode: query.periodCode, submissionVersion: 1, currentVersion: 1,
      orgId: report.enterpriseOrgId, enterpriseName: report.enterpriseName, organizationCode: null,
      cityOrgId: report.cityCode === 'DEMO_C' ? '201' : report.cityCode, cityName: report.cityName,
      regionCode: districtCode, regionName: report.cityName, originalForm: form, effectiveForm: form,
      correctionCount: 0, lastCorrectedAt: null,
    }
  })
}

export function chartDemoEnterpriseInfo(query: DataFilter): EnterpriseInfoRow[] | undefined {
  return chartDemoFacts(query.periodCode, query)?.map(({ report, districtCode, filingSource }) => ({
    reportId: report.reportId, periodCode: query.periodCode, submissionVersion: 1, orgId: report.enterpriseOrgId,
    regionCode: districtCode, regionName: report.cityName, filingId: null, filingVersion: null, filingSource,
    organizationCode: null, enterpriseName: report.enterpriseName,
    natureCode: report.natureCode ?? null, natureName: standardNatures.flatMap(item => item.children).find(item => item.code === report.natureCode)?.name ?? null,
    industryCode: report.industryCode ?? null, industryName: standardIndustries.flatMap(item => item.children).find(item => item.code === report.industryCode)?.name ?? null,
    mainBusiness: null, contactName: null, addressName: null, postalCode: null, contactPhone: null, fax: null, email: null,
  }))
}
