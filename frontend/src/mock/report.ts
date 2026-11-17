import type { ReviewProvider, ReviewLevel } from '@/services/review'
import type { ReviewDetail, ReviewEvent, ReviewFilters } from '@/types/review'
import type { ReportProvider } from '@/services/report'
import type { SurveyPeriod, ReportView, ReportHistory, ReportForm, ReportOptions, EnterprisePeriod } from '@/types/report'
import { mockCorrectionDetails } from '@/mock/management'
import { orderedPeriods } from '@/utils/week6'
import { getMockUserForToken } from '@/mock/auth'
import { mockCityOrgId } from '@/mock/system'
import { managementMockFilings, mockFilingProvider } from '@/mock/filing'
import { ApiError } from '@/services/api'
import { validatePeriod, validateReport, normalizeReport } from '@/utils/report'
const copy = <T>(x:T):T => JSON.parse(JSON.stringify(x))
const ok = <T>(data:T) => ({code:'OK',message:'',data:copy(data),traceId:'mock-'+crypto.randomUUID()})
const fail = (status:number,message:string,errors:Record<string,string>={}) : never => { throw new ApiError(status,message,'MOCK_ERROR','',errors) }
function user(t:string,role:'ENTERPRISE'|'PROVINCE'|'CITY') { const u=getMockUserForToken(t); if(!u) return fail(401,'请重新登录'); if(u.roleCode!==role) return fail(403,'无权访问'); return u }
const iso = (offset:number) => new Date(Date.now()+offset).toISOString()
const periods:SurveyPeriod[] = [
  {code:'MOCK_OPEN',label:'Mock 开放调查期',startAt:iso(-86400000),endExclusiveAt:iso(86400000),openAt:iso(-3600000),closeAt:iso(86400000),demo:true,legacy:false,currentVersion:1,windowStatus:'OPEN'},
  {code:'MOCK_FUTURE',label:'Mock 尚未开放调查期',startAt:iso(86400000),endExclusiveAt:iso(86400000*3),openAt:iso(86400000),closeAt:iso(86400000*3),demo:true,legacy:false,currentVersion:1,windowStatus:'NOT_OPEN'},
]
// 字典只表示 Mock 响应形状；正式完整代码由后端提供。
const options:ReportOptions={reductionTypes:[{code:'MOCK_TYPE',name:'自然减员（Mock）'}],reasons:[{code:'MOCK_REASON',name:'自然减员（Mock）',parentTypeCode:'MOCK_TYPE',parentCode:null,children:[{code:'MOCK_LEAVE',name:'自行离职（Mock）',parentCode:'MOCK_REASON'}]}]}
const owners=new Map<string,{orgId:string;name:string;cityId:string;provinceId:string}>();let nextId=1
const reports=new Map<string,ReportView>(); const histories=new Map<string,ReportHistory>(); const baselines=new Map<string,number>()
function period(c:string) { return periods.find(p=>p.code===c) ?? fail(404,'调查期不存在') }
function fresh(p:SurveyPeriod):SurveyPeriod { return {...p,windowStatus:p.legacy?'UNAVAILABLE':Date.now()<Date.parse(p.openAt!)?'NOT_OPEN':Date.now()>=Date.parse(p.closeAt!)?'CLOSED':'OPEN'} }
async function view(c: string, t: string, rolling: boolean): Promise<ReportView> {
 const u = user(t, 'ENTERPRISE')
 const p = fresh(period(c))
 const existing = reports.get(u.orgId + ':' + c)
 const eligible = (await mockFilingProvider.getFiling(t)).data.canReport
 let blocked: ReportView['blockedReason'] = null
 if (p.legacy) blocked = 'LEGACY_PERIOD'
 else if (existing?.voided || (existing?.status && ['SUBMITTED_CITY', 'SUBMITTED_PROVINCE', 'APPROVED_PROVINCE'].includes(existing.status))) blocked = 'ALREADY_SUBMITTED'
 else if (!eligible) blocked = 'FILING_NOT_APPROVED'
 else if (!existing?.status?.startsWith('RETURNED_')) {
   if (p.windowStatus === 'NOT_OPEN') blocked = 'WINDOW_NOT_OPEN'
   if (p.windowStatus === 'CLOSED') blocked = 'WINDOW_CLOSED'
 }
 const base: ReportView = {
   ...(existing ?? { reportId: null, periodCode: c, status: null, currentVersion: 0, submissionVersion: 0, form: null, updatedAt: null, submittedAt: null, latestReturn: null }),
   filingEligible: eligible, windowStatus: p.windowStatus, canWrite: !blocked, blockedReason: blocked,
   baselineLocked: baselines.has(u.orgId), lockedBaselineEmploymentCount: baselines.get(u.orgId) ?? null,
 }
 if (!rolling) return base
 const ordered = orderedPeriods(periods)
 const earlier = ordered.slice(0, ordered.findIndex(item => item.code === c))
   .map(item => reports.get(u.orgId + ':' + item.code)).filter(r => r && r.submissionVersion > 0 && !r.voided)
 const previous = earlier.at(-1)
 const frozen = base.submissionVersion > 0
 const computed = frozen ? base.form?.baselineEmploymentCount ?? null
   : previous ? mockCorrectionDetails.get(previous.reportId!)?.effectiveForm.periodEmploymentCount ?? histories.get(u.orgId + ':' + previous.periodCode)?.snapshots[0]?.form.periodEmploymentCount ?? null
   : base.form?.periodEmploymentCount ?? null
 return {
   ...base,
   baselineEditable: false, baselineLocked: frozen, lockedBaselineEmploymentCount: frozen ? computed : null,
   baselineSourcePeriodCode: frozen ? base.baselineSourcePeriodCode ?? c : previous?.periodCode ?? c,
   baselineSourceReportId: frozen ? base.baselineSourceReportId ?? null : previous?.reportId ?? null,
   baselineSourceKind: frozen ? base.baselineSourceKind ?? 'LEGACY_MIGRATED' : previous ? 'PREVIOUS_SUBMISSION' : 'FIRST_SUBMISSION',
   computedBaselineEmploymentCount: computed,
   form: base.form && { ...base.form, baselineEmploymentCount: computed },
 }
}
async function writable(c:string,v:number,t:string,rolling: boolean) { const x=await view(c,t,rolling);if(!x.canWrite) return fail(x.blockedReason==='FILING_NOT_APPROVED'?403:409,'当前不可填报：'+x.blockedReason);if(x.currentVersion!==v) return fail(409,'版本已变化，请刷新');return x }
function makeMockReportProvider(rolling: boolean): ReportProvider {
return {
  async periods(t){user(t,'PROVINCE');return ok({items:periods.map(fresh),total:periods.length})},
  async create(b,t){user(t,'PROVINCE');const e=validatePeriod(b);if(Object.keys(e).length) return fail(400,'请修改字段',e);if(periods.some(p=>p.code===b.code)) return fail(409,'期次代码重复');const p:SurveyPeriod={...b,currentVersion:1,legacy:false,windowStatus:'NOT_OPEN'};periods.push(p);return ok(fresh(p))},
  async update(c,b,t){user(t,'PROVINCE');const p=period(c);if(p.legacy||Date.now()>=Date.parse(p.openAt!)||[...reports.values()].some(r=>r.periodCode===c)||b.expectedVersion!==p.currentVersion)return fail(409,'期次已开放、已有报表或版本过期');const e=validatePeriod({...b,code:c,demo:p.demo});if(Object.keys(e).length)return fail(400,'时间或字段错误',e);const {expectedVersion,...fields}=b;Object.assign(p,fields,{currentVersion:expectedVersion+1});return ok(fresh(p))},
  async enterprisePeriods(t){user(t,'ENTERPRISE');const items:EnterprisePeriod[]=[];for(const p of periods){const v=await view(p.code,t,rolling);items.push({...fresh(p),filingEligible:v.filingEligible,canWrite:v.canWrite,blockedReason:v.blockedReason})}return ok({items})},
  async options(t){user(t,'ENTERPRISE');return ok(options)}, async get(c,t){return ok(await view(c,t,rolling))},
  async save(c, body, token) {
    const u = user(token, 'ENTERPRISE')
    const current = await writable(c, body.expectedVersion, token, rolling)
    const { expectedVersion, ...form } = body
    const baseline = current.baselineSourceKind === 'FIRST_SUBMISSION' && current.submissionVersion === 0
      ? form.periodEmploymentCount : current.computedBaselineEmploymentCount ?? null
    const fields = normalizeReport(rolling ? { ...form, baselineEmploymentCount: baseline } : form)
    const errors = validateReport(fields, options, false, current.lockedBaselineEmploymentCount)
    if (rolling && fields.periodEmploymentCount === null) errors.periodEmploymentCount = '必填'
    if (rolling && form.baselineEmploymentCount != null && form.baselineEmploymentCount !== baseline) errors.baselineEmploymentCount = '与服务端计算值不一致'
    if (Object.keys(errors).length) return fail(400, '字段有误', errors)
    const reportId = current.reportId ?? String(nextId++)
    const next: ReportView = {
      ...current, reportId, status: current.status?.startsWith('RETURNED_') ? current.status : 'DRAFT',
      currentVersion: expectedVersion + 1, form: fields, updatedAt: iso(0),
      ...(rolling ? { computedBaselineEmploymentCount: baseline } : {}),
    }
    const regionCode = managementMockFilings.records.get(u.orgId)?.regionCode ?? 'DEMO_D'
    const cityId = owners.get(reportId)?.cityId ?? mockCityOrgId(regionCode) ?? '201'
    owners.set(reportId, { orgId: u.orgId, name: u.orgName, cityId, provinceId: '100' })
    reports.set(u.orgId + ':' + c, copy(next))
    return ok(next)
  },
  async submit(c, version, token) {
    const u = user(token, 'ENTERPRISE')
    const filing = (await mockFilingProvider.getFiling(token)).data
    const current = await writable(c, version, token, rolling)
    if (!current.form || !current.reportId) return fail(400, '请先保存草稿')
    const form = rolling ? normalizeReport(current.form) : current.form
    const errors = validateReport(form, options, true, current.lockedBaselineEmploymentCount)
    if (Object.keys(errors).length) return fail(400, '提交字段不完整', errors)
    const key = u.orgId + ':' + c
    const submittedAt = iso(0)
    const submissionVersion = current.submissionVersion + 1
    const currentVersion = current.currentVersion + 1
    const source = rolling ? {
      baselineSourcePeriodCode: current.baselineSourcePeriodCode,
      baselineSourceReportId: current.baselineSourceReportId,
      baselineEmploymentCount: form.baselineEmploymentCount!,
    } : {}
    const status = 'SUBMITTED_CITY' as const
    const prior = histories.get(key)
    if (!rolling) baselines.set(u.orgId, form.baselineEmploymentCount!)
    reports.set(key, copy({ ...current, form, status, submissionVersion, currentVersion, submittedAt, updatedAt: submittedAt, latestReturn: null }))
    histories.set(key, {
      reportId: current.reportId, periodCode: c, status,
      snapshots: [{
        submissionVersion, form: copy(form), submittedAt, submittedBy: u.id, result: status,
        filingId: filing.filingId, filingVersion: filing.currentVersion, ...source,
      }, ...(prior?.snapshots ?? [])],
      reviewEvents: prior?.reviewEvents ?? [],
    })
    return ok({ reportId: current.reportId, periodCode: c, status, submissionVersion, currentVersion, submittedAt, ...source })
  },
  async list(q,t){const u=user(t,'ENTERPRISE');if(q.periodCode&&!periods.some(p=>p.code===q.periodCode))return fail(400,'调查期无效');const all=[...reports.entries()].filter(([k,v])=>k.startsWith(u.orgId+':')&&(!q.periodCode||q.periodCode===v.periodCode)&&(!q.status||q.status===v.status)).map(([,v])=>({reportId:v.reportId!,periodCode:v.periodCode,periodLabel:period(v.periodCode).label,status:v.status!,currentVersion:v.currentVersion,submissionVersion:v.submissionVersion,submittedAt:v.submittedAt,latestReturn:v.latestReturn,voided:v.voided??false,voidedAt:v.voidedAt??null}));return ok({items:all.slice(q.page*q.size,(q.page+1)*q.size),total:all.length,page:q.page,size:q.size})},
  async history(c,t){const u=user(t,'ENTERPRISE');period(c);const k=u.orgId+':'+c;const v=reports.get(k);if(!v)return fail(404,'本企业没有该期报表');return ok(histories.get(k)??{reportId:v.reportId!,periodCode:c,status:'DRAFT' as const,snapshots:[],reviewEvents:[]})},
}
}
export const mockReportProvider = makeMockReportProvider(false)
export const mockRollingReportProvider = makeMockReportProvider(true)
function reviewDetail(level:ReviewLevel,id:string,token:string):ReviewDetail {
 const u=user(token,level==='city'?'CITY':'PROVINCE')
 const entry=[...reports.entries()].find(([,v])=>v.reportId===id);const owner=owners.get(id)
 if(!entry||!owner) return fail(404,'报表不存在或不在辖区')
 const [key,v]=entry;const h=histories.get(key)
 if(!h?.snapshots.length||(level==='city'&&owner.cityId!==u.orgId)||(level==='province'&&(owner.provinceId!==u.orgId||!h.reviewEvents.some(e=>e.level==='CITY'&&e.action==='APPROVE'))))return fail(404,'报表不存在或不在辖区')
 const snap=h.snapshots[0]!
 return {reportId:id,periodCode:v.periodCode,periodLabel:period(v.periodCode).label,orgId:owner.orgId,enterpriseName:owner.name,organizationCode:null,cityOrgId:owner.cityId,cityName:'Mock 市级',regionCode:'MOCK_REGION',regionName:'Mock 演示地区',status:v.status as ReviewDetail['status'],currentVersion:v.currentVersion,submissionVersion:v.submissionVersion,baselineEmploymentCount:snap.form.baselineEmploymentCount!,periodEmploymentCount:snap.form.periodEmploymentCount!,lastActivityAt:v.updatedAt!,submittedAt:v.submittedAt!,canReview:v.status===(level==='city'?'SUBMITTED_CITY':'SUBMITTED_PROVINCE'),latestReturn:v.latestReturn,form:copy(snap.form),currentSnapshot:copy(snap),snapshots:copy(h.snapshots),reviewEvents:copy(h.reviewEvents)}
}
export const mockReviewProvider:ReviewProvider={
 async list(l,q,t){user(t,l==='city'?'CITY':'PROVINCE');if(q.periodCode&&!periods.some(p=>p.code===q.periodCode))return fail(400,'调查期不存在');const status=q.status||(l==='city'?'SUBMITTED_CITY':'SUBMITTED_PROVINCE');if(!['SUBMITTED_CITY','SUBMITTED_PROVINCE','RETURNED_CITY','RETURNED_PROVINCE','APPROVED_PROVINCE'].includes(status))return fail(400,'状态无效');const items:ReviewDetail[]=[];for(const v of reports.values()){if(!v.reportId)continue;try{const d=reviewDetail(l,v.reportId,t);if(!v.voided&&d.status===status&&(!q.periodCode||q.periodCode===d.periodCode))items.push(d)}catch(e){if(!(e instanceof ApiError)||e.status!==404)throw e}}items.sort((a,b)=>b.lastActivityAt.localeCompare(a.lastActivityAt)||Number(b.reportId)-Number(a.reportId));return ok({items:items.slice(q.page*q.size,(q.page+1)*q.size).map(({form,currentSnapshot,snapshots,reviewEvents,...item})=>item),total:items.length,page:q.page,size:q.size,filters:{periodCode:q.periodCode??null,status:status as ReviewFilters['status']}})},
 async detail(l,id,t){return ok(reviewDetail(l,id,t))},
 async act(l,id,a,b,t){const d=reviewDetail(l,id,t);const u=user(t,l==='city'?'CITY':'PROVINCE');if(!d.canReview||d.currentVersion!==b.expectedVersion||d.submissionVersion!==b.submissionVersion)return fail(409,'状态或版本已变化');const comment='comment' in b?(b.comment?.trim()||null):null;if(comment&&comment.length>500)return fail(400,'备注最多500字',{comment:'最多500字'});const to=a==='return'?(l==='city'?'RETURNED_CITY':'RETURNED_PROVINCE'):(l==='city'?'SUBMITTED_PROVINCE':'APPROVED_PROVINCE');const e:ReviewEvent={eventId:crypto.randomUUID(),level:l==='city'?'CITY':'PROVINCE',action:a==='return'?'RETURN':'APPROVE',fromStatus:d.status as ReviewEvent['fromStatus'],toStatus:to,submissionVersion:d.submissionVersion,reviewerUserId:u.id,reviewerOrgId:u.orgId,reviewerDisplayName:u.displayName,reviewedAt:iso(0),comment};const key=d.orgId+':'+d.periodCode;const v=reports.get(key)!;v.status=to;v.currentVersion++;v.updatedAt=e.reviewedAt;v.latestReturn=a==='return'?{level:e.level,comment,reviewedAt:e.reviewedAt,reviewerUserId:u.id,reviewerDisplayName:u.displayName}:null;const h=histories.get(key)!;h.status=to;h.reviewEvents.push(e);return ok({reportId:id,periodCode:d.periodCode,status:to,currentVersion:v.currentVersion,submissionVersion:v.submissionVersion,event:e})}
}


export const managementMockState = { reports, histories, owners, periods, options }
export function mockCityReviewPeriods(token: string) {
  user(token, 'CITY')
  return ok({ items: orderedPeriods(periods).map(fresh), total: periods.length })
}
