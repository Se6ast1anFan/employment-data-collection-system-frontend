import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ElementPlus from 'element-plus'

import ProfileSnapshot from '@/components/ProfileSnapshot.vue'
import { emptyProfile, normalizeProfile, validateProfile } from '@/utils/filing'
import { filingProfileRows } from '@/utils/filingPresentation'

const region = {
  code: '533423', name: '维西傈僳族自治县',
  path: [{ code: '530000', name: '云南省', level: 1 }, { code: '533423', name: '维西傈僳族自治县', level: 3 }],
}

describe('企业备案字段处理', () => {
  it('去除空白、组织机构代码转大写并将空值转为 null', () => {
    const profile = emptyProfile()
    profile.organizationCode = ' ab12 '
    profile.email = '   '
    expect(normalizeProfile(profile)).toEqual(expect.objectContaining({ organizationCode: 'AB12', email: null }))
  })

  it('草稿仅校验已填写值，提交校验全部必填项', () => {
    const draft = emptyProfile()
    expect(validateProfile(draft, false)).toEqual({})
    expect(validateProfile(draft, true)).toEqual(expect.objectContaining({
      organizationCode: expect.any(String), enterpriseName: expect.any(String), fax: expect.any(String),
    }))
    draft.postalCode = '123'
    expect(validateProfile(draft, false).postalCode).toContain('6 位')
  })
})

describe('备案详情与历史快照', () => {
  it('逐项显示企业填写内容和分类中文名称', () => {
    const wrapper = mount(ProfileSnapshot, {
      props: {
        profile: {
          ...emptyProfile(), enterpriseName: '演示住宿企业', organizationCode: 'DEMO01234',
          natureParentCode: '200', natureCode: '210', industryParentCode: 'H', industryCode: '61',
          mainBusiness: '住宿服务\n旅游配套', contactName: '演示联系人', postalCode: '674400',
          contactAddress: '演示路 8 号', contactPhone: '0887-00000000',
          fax: '0887-00000001', email: 'fixture@example.com',
        },
        region,
      },
      global: { plugins: [ElementPlus] },
    })
    const values = wrapper.findAll('.profile-value').map(row => row.text())
    expect(values).toEqual([
      '云南省 / 维西傈僳族自治县', 'DEMO01234', '演示住宿企业', '港澳台投资企业', '港澳台投资有限责任公司',
      '住宿和餐饮业', '住宿业', '住宿服务\n旅游配套', '演示联系人', '674400', '演示路 8 号',
      '0887-00000000', '0887-00000001', 'fixture@example.com',
    ])
    wrapper.unmount()
  })

  it('优先展示版本自带名称，旧地址按匹配的地区名称读取，未知代码有明确提示', () => {
    const profile = {
      ...emptyProfile(), natureParentCode: '200', natureCode: 'UNKNOWN_NATURE',
      industryParentCode: 'H', industryCode: '61', addressCode: '533423',
    }
    const values = Object.fromEntries(filingProfileRows(profile, region, { industryName: '历史住宿分类' })
      .map(({ label, value }) => [label, value]))
    expect(values).toMatchObject({
      '企业性质（一级）': '港澳台投资企业', '企业性质（二级）': '已填写，名称待确认',
      '所属行业（二级）': '历史住宿分类', '联系地址': '云南省 / 维西傈僳族自治县',
    })
    expect(filingProfileRows({ ...profile, addressCode: 'OTHER_ADDRESS' }, region))
      .toContainEqual({ label: '联系地址', value: '已填写，名称待确认' })
  })
})
