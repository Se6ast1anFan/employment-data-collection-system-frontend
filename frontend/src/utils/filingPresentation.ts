import type { DictionaryParent, EnterpriseProfileFields, FilingProfileLabels, RegionInfo } from '@/types/filing'
import { standardIndustries, standardNatures } from '@/utils/filingDictionaries'
import { formatRegion } from '@/utils/filing'

function selectedName(code: string | null, ...names: (string | null | undefined)[]) {
  return names.find(name => name?.trim())?.trim() || (code ? '已填写，名称待确认' : '未填写')
}

function categoryNames(dictionary: DictionaryParent[], parentCode: string | null, code: string | null) {
  const parent = dictionary.find(item => item.code === parentCode)
  return { parent: parent?.name, child: parent?.children.find(item => item.code === code)?.name }
}

export function filingProfileRows(profile: EnterpriseProfileFields, region: RegionInfo, labels?: FilingProfileLabels) {
  const nature = categoryNames(standardNatures, profile.natureParentCode, profile.natureCode)
  const industry = categoryNames(standardIndustries, profile.industryParentCode, profile.industryCode)
  const legacyAddressCode = profile.addressCode || profile.addressParentCode
  const legacyRegion = legacyAddressCode && region.path.find(item => item.code === legacyAddressCode)
  const contactAddress = profile.contactAddress?.trim()
    ? profile.contactAddress
    : selectedName(legacyAddressCode, labels?.addressName,
      legacyRegion ? region.path.slice(0, region.path.indexOf(legacyRegion) + 1).map(item => item.name).join(' / ') : undefined)

  return [
    { label: '所属地区', value: region.path.length ? formatRegion(region) : region.name },
    { label: '组织机构代码', value: profile.organizationCode },
    { label: '企业名称', value: profile.enterpriseName },
    { label: '企业性质（一级）', value: selectedName(profile.natureParentCode, labels?.natureParentName, nature.parent) },
    { label: '企业性质（二级）', value: selectedName(profile.natureCode, labels?.natureName, nature.child) },
    { label: '所属行业（一级）', value: selectedName(profile.industryParentCode, labels?.industryParentName, industry.parent) },
    { label: '所属行业（二级）', value: selectedName(profile.industryCode, labels?.industryName, industry.child) },
    { label: '主要经营业务', value: profile.mainBusiness },
    { label: '联系人', value: profile.contactName },
    { label: '邮政编码', value: profile.postalCode },
    { label: '联系地址', value: contactAddress },
    { label: '联系电话', value: profile.contactPhone },
    { label: '传真', value: profile.fax },
    { label: '电子邮箱', value: profile.email },
  ]
}
