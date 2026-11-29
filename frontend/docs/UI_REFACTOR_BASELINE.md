# 全站 UI 重构前功能基线

源代码提交：31f54ed。初始工作区干净，实施分支为 ui/primevue-aura。

## 路由及保护范围

- 企业、市级、省级由原身份与权限控制进入工作台和业务入口。服务、Mock、业务校验、数据采集和 Three.js 交互以基线代码为准。
- 进度条按原百分比、覆盖状态和国家上报任务状态显示。轮询、请求超时与取消保持既有逻辑。
- 三维分析保护维度、筛选、指标、旋转、平移、缩放、悬停、点选、重置、下钻、上卷及原有数据访问。

- /
- /login
- /home
- /enterprise/home
- /city/home
- /province/home
- /enterprise/profile
- /enterprise/filing
- /enterprise/report/new
- /enterprise/report/batch
- /enterprise/report/history
- /enterprise/notices
- /city/reports
- /city/notices
- /province/enterprise-accounts/new
- /province/filings
- /province/periods
- /province/reports
- /province/summary
- /province/data/reports/:reportId
- /province/analysis
- /province/olap
- /province/enterprise-progress
- /province/accounts
- /province/notices
- /province/users
- /province/roles
- /province/monitor
- /integration
- /province/national
- /province/national
- /403
- /404
- /:pathMatch(.*)*
- /login

## 页面组件（24 个）

### src/views/EmptyView.vue

- 保留既有内容及展示状态。

### src/views/EnterpriseBatchView.vue

- 表格字段｜`selection`、`调查期`、`期次代码`、`状态`、`当前版本`、`提交条件`、`单份操作`、`结果`、`失败原因`、`报表编号`、`提交版本`、`建档来源期`、`建档人数`
- 操作｜`refresh`、`selected=$event`、`submit`
- 链接｜`{path:'/enterprise/report/new',query:{periodCode:row.periodCode}}`

### src/views/EnterpriseFilingView.vue

- 表单和选择状态｜`snapshotVisible`
- 表格字段｜`版本`、`结果`、`提交时间`、`审核时间`、`退回理由`、`操作`
- 操作｜`load`、`router.push('/enterprise/profile')`、`router.push('/enterprise/report/new')`、`showVersion(scope.row.version)`、`snapshotVisible=false`
- 弹层｜`'备案历史版本 ${snapshot?.version ?? ''}'`

### src/views/EnterpriseProfileView.vue

- 表单和选择状态｜`所属地区（不可修改）`、`组织机构代码`、`form.organizationCode`、`企业名称`、`form.enterpriseName`、`企业性质（一级）`、`form.natureParentCode`、`企业性质（二级）`、`form.natureCode`、`所属行业（一级）`、`form.industryParentCode`、`所属行业（二级）`、`form.industryCode`、`主要经营业务`、`form.mainBusiness`、`联系人`、`form.contactName`、`邮政编码`、`form.postalCode`、`联系地址`、`form.contactAddress`、`联系电话`、`form.contactPhone`、`传真`、`form.fax`、`EMAIL（选填）`、`form.email`
- 操作｜`router.push('/enterprise/filing')`、`resetChild('natureParentCode','natureCode')`、`resetChild('industryParentCode','industryCode')`、`saveDraft()`、`submitFiling`

### src/views/EnterpriseReportsView.vue

- 表单和选择状态｜`调查期`、`code`、`状态`、`status`、`page`、`formLabels[key]`、`form[key]`、`formLabels.otherReason`、`form.otherReason`、`formLabels.reductionTypeCode`、`form.reductionTypeCode`、`formLabels['${prefix}ReasonCode']`、`form['${prefix}ReasonCode']`、`formLabels['${prefix}ReasonDetail']`、`form['${prefix}ReasonDetail']`
- 表格字段｜`调查期`、`状态`、`当前版本`、`提交时间`、`操作`
- 操作｜`historyMode?(view=null):attempt(()=>read(code))`、`page=1;attempt(list)`、`code='';status='';page=1;view=null;attempt(list)`、`attempt(()=>read(s.row.periodCode,true))`、`attempt(()=>read(s.row.periodCode,false))`、`attempt(list)`、`clearReasons`、`attempt(save)`、`submit`、`attempt(()=>read(code))`
- 链接｜`/enterprise/report/batch`

### src/views/ForbiddenView.vue

- 操作｜`router.push('/home')`、`logout`

### src/views/LoginView.vue

- 表单和选择状态｜`登录账号`、`form.username`、`密码`、`form.password`
- 操作｜`submit`、`fillMock(account.username)`

### src/views/NationalReportView.vue

- 表单和选择状态｜`调查期`、`periodCode`、`filters.periodCode`、`状态`、`filters.status`、`confirming`、`drawer`
- 表格字段｜`企业`、`行政区划`、`处理方式`、`来源期次`、`来源报表`、`复制人数`、`企业编号`、`阻止原因`、`填报类型`、`报表与来源`、`建档`、`调查`、`净变化`、`批次号`、`调查期`、`报文与接收模式`、`状态`、`真实 / 代填`、`冻结时间（北京时间）`、`操作`、`序号`、`开始（北京时间）`、`结果`、`错误说明`
- 操作｜`pickPeriod`、`loadPeriods`、`openBatch(readiness.existingBatch.batchId)`、`action = 'revoke'`、`action = 'generate'`、`action = 'freeze'`、`applyHistoryFilters`、`openBatch(row.batchId)`、`loadHistory`、`action = undefined`、`applyAction`、`readDetail(true)`、`retry`
- 弹层｜`action ? actionLabels[action] : ''`、`模拟批次详情`
- 链接｜`reportLink(row.source.sourceReportId)`、`reportLink(row.reportId || row.sourceReportId)`

### src/views/NotFoundView.vue

- 操作｜`$router.push('/home')`

### src/views/NoticesView.vue

- 表单和选择状态｜`page`、`visible`、`editor`、`通知标题`、`form.title`、`通知正文`、`form.content`
- 表格字段｜`标题`、`发布级别`、`发布单位`、`发布时间（北京时间）`、`修改时间`、`操作`
- 操作｜`perform(load)`、`create`、`perform(()=>read(s.row.noticeId),s.row.noticeId)`、`edit(s.row.noticeId)`、`edit(detail.noticeId)`、`remove`、`editor=false`、`save`
- 弹层｜`通知详情`、`editId?'修改通知':'发布通知'`

### src/views/PlaceholderView.vue

- 保留既有内容及展示状态。

### src/views/ProvinceAccountCreateView.vue

- 表单和选择状态｜`登录账号`、`form.username`、`初始口令`、`form.initialPassword`、`企业名称`、`form.orgName`、`所属地区`、`form.regionCode`
- 操作｜`reset`、`submit`

### src/views/ProvinceAccountsView.vue

- 表单和选择状态｜`单位名称`、`filters.unitName`、`登录账号`、`filters.username`、`用户类型`、`filters.userType`、`所属地市`、`filters.cityCode`、`所属县区`、`filters.countyCode`、`所属区域（含下级）`、`filters.regionCode`、`数据状态（备案）`、`filters.dataStatus`、`企业性质代码`、`filters.natureCode`、`所属行业代码`、`filters.industryCode`、`创建起始日期`、`filters.createdFrom`、`创建结束日期`、`filters.createdTo`、`调查期`、`filters.periodCode`、`统计月份`、`filters.month`、`统计季度`、`filters.quarter`、`报表状态（须指定期次）`、`filters.reportStatus`、`page`
- 表格字段｜`账号ID`、`单位名称`、`登录账号`、`用户类型`、`启用状态`、`所属省`、`所属市`、`所属县区`、`所属区域`、`备案状态`、`报表状态`、`企业性质`、`性质代码`、`行业`、`行业代码`、`创建时间（北京时间）`
- 操作｜`query()`、`clear`、`exportFile`、`query(false)`

### src/views/ProvinceAnalysisView.vue

- 表单和选择状态｜`比较粒度`、`grain`、`比较方式`、`method`、`调查期`、`periodCode`、`本期`、`second`、`method === 'yoy' ? '基期（上年同期）' : grain === 'quarter' ? '基期（上一季度）' : '基期（上一个月）'`、`grain === 'period' ? '第一调查期' : '比较范围 A'`、`first`、`grain === 'period' ? '第二调查期' : '比较范围 B'`、`起始调查期`、`start`、`结束调查期`、`end`、`地区（含下级）`、`filters.regionCode`、`单企业编号`、`filters.enterpriseOrgId`、`filterLabels[key] + '代码'`、`filters[key]`、`metric`、`chartMode`、`trendMetric`
- 表格字段｜`城市`、`企业数（家）`、`企业占比`
- 操作｜`previewDemo`、`loadPeriods`、`mode = key`、`query`、`clearFilters`
- 链接｜`{ path: '/province/summary', query: { periodCode: cities.periodCode, cityCode: row.cityRegionCode }, }`

### src/views/ProvinceCorrectionView.vue

- 表单和选择状态｜`调查期人数`、`form.periodEmploymentCount`、`formLabels.otherReason`、`form.otherReason`、`减少类型`、`form.reductionTypeCode`、`formLabels['${prefix}ReasonCode']`、`form['${prefix}ReasonCode']`、`formLabels['${prefix}ReasonDetail']`、`form['${prefix}ReasonDetail']`、`修订原因`、`reason`、`作废原因`、`voidReason`
- 表格字段｜`字段`、`原始提交值`、`当前有效值`、`操作ID`、`提交版本`、`修订前`、`修订后`、`原因`、`人员`、`北京时间`
- 操作｜`run(load)`、`clearReasons`、`correct`、`voidReport`
- 链接｜`nationalBatchLocation(detail.periodCode, lockedBatchId)`

### src/views/ProvinceFilingsView.vue

- 表单和选择状态｜`filters.status`、`所属地区`、`filters.regionCode`、`调查期`、`filters.periodCode`、`currentPage`、`detailVisible`、`returnVisible`、`退回理由`、`returnReason`、`snapshotVisible`
- 表格字段｜`企业名称`、`组织机构代码`、`所属地区`、`版本`、`提交时间`、`通过时间`、`操作`、`结果`、`退回理由`
- 操作｜`load`、`filters.page=0; load()`、`resetFilters`、`exportExcel`、`openDetail(scope.row.filingId)`、`closeDetail`、`showVersion(scope.row.version)`、`openReturn`、`approve`、`returnVisible=false`、`confirmReturn`、`snapshotVisible=false`
- 弹层｜`备案详情`、`退回备案`、`'备案历史版本 ${snapshot?.version ?? ''}'`

### src/views/ProvinceMonitorView.vue

- 表格字段｜`服务`、`本次检查结果`、`状态`、`版本`、`启动时间`、`最近检查时间`
- 操作｜`refresh`

### src/views/ProvincePeriodsView.vue

- 表单和选择状态｜`visible`、`期次代码`、`form.code`、`名称`、`form.label`、`label+'（北京时间）'`、`form[key]`、`form.demo`、`yearOpen`
- 表格字段｜`代码`、`名称`、`调查范围`、`填报窗口`、`状态`、`操作`
- 操作｜`yearOpen=true`、`edit(null)`、`load`、`edit(s.row)`、`visible=false`、`save`
- 弹层｜`editing?'修改调查期':'新增调查期'`

### src/views/ProvinceProgressView.vue

- 表单和选择状态｜`调查期`、`periodCode`、`所属市`、`cityCode`、`备案情况`、`filingStatus`、`本期上报情况`、`reportStatus`、`page`
- 表格字段｜`企业`、`所属市`、`备案情况`、`调查期`、`本期上报情况`、`本期覆盖`、`最近提交（北京时间）`
- 操作｜`query()`、`cityCode=null; filingOnly()`、`filingOnly(key)`、`reportOnly(key)`、`query(false)`

### src/views/ProvinceRolesView.vue

- 表单和选择状态｜`角色名称`、`filters.keyword`、`身份层级`、`filters.level`、`open`、`form.name`、`form.level`、`form.permissionCodes`、`同级替代角色`、`replacement`
- 表格字段｜`角色名称`、`身份层级`、`使用账号数`、`保护状态`、`操作`、`用户名`、`显示姓名`、`所属组织`、`状态`
- 操作｜`edit(true)`、`search`、`clear`、`read(row.id)`、`load`、`loadUsers`、`save`、`form.permissionCodes = []`、`edit(false)`、`prepareDelete`、`open = false`
- 弹层｜`dialog ? titles[dialog] : ''`

### src/views/ProvinceSummaryView.vue

- 表单和选择状态｜`调查期`、`periodCode`、`地区子树`、`regionCode`、`所属城市`、`traceId`
- 表格字段｜`城市`、`企业数`、`建档期人数合计`、`调查期人数合计`、`净变化`、`报表ID`、`提交版本`、`企业ID`、`企业名称`、`组织机构代码`、`地区`、`label`、`修订次数`、`最近修订时间`、`操作`
- 操作｜`load()`、`showCity(row as CitySummary)`、`loadReports($event)`、`exportFile('reports')`、`exportFile('enterprise-info')`
- 链接｜`'/province/data/reports/' + row.reportId`、`'/province/data/reports/' + traceId`

### src/views/ProvinceUsersView.vue

- 表单和选择状态｜`accountLevel`、`所属市州`、`selectedCity`、`用户名或显示姓名`、`filters.keyword`、`账号状态`、`filters.enabled`、`open`、`所属组织（选定后决定身份）`、`createOrg`、`用户名`、`form.username`、`初始密码`、`form.password`、`显示姓名`、`form.displayName`、`同级功能角色`、`form.functionalRoleIds`、`新密码`
- 表格字段｜`用户名`、`显示姓名`、`所属组织`、`身份`、`功能角色`、`状态`、`操作`
- 操作｜`create`、`changeLevel`、`loadCities`、`viewEnterprises`、`search`、`clear`、`read(row.id)`、`load`、`save`、`loadRoles`、`prepare('edit')`、`prepare('status')`、`prepare('reset')`、`prepare('delete')`、`close`
- 弹层｜`dialog ? titles[dialog] : ''`

### src/views/ReviewReportsView.vue

- 表单和选择状态｜`调查期`、`periodCode`、`状态`、`status`、`page`、`visible`、`returnVisible`、`退回备注（选填）`、`comment`
- 表格字段｜`企业`、`地区`、`调查期`、`状态`、`建档人数`、`调查人数`、`提交版本`、`操作`
- 操作｜`load`、`loadPeriods`、`page=1;load()`、`reset`、`open(s.row.reportId)`、`comment='';commentError='';returnVisible=true`、`act('approve')`、`returnVisible=false`、`act('return')`
- 弹层｜`报表审核详情`、`退回企业修改`
- 链接｜`'/province/data/reports/'+detail.reportId`

### src/views/RoleHomeView.vue

- 表单和选择状态｜`调查期`、`periodCode`
- 表格字段｜`城市`、`应报企业`、`本期覆盖`
- 操作｜`load`、`cityProgressExpanded = !cityProgressExpanded`、`hideCompletedCities = !hideCompletedCities`
- 链接｜`target(enterprise.homeNextAction)!`、`/enterprise/profile`、`/enterprise/report/new`、`/enterprise/report/history`、`/enterprise/notices`、`{path:'/city/reports', query:{periodCode:selected.periodCode,status:cityStatus[key]}}`、`target(city.nextAction)!`、`/city/notices`、`{ path: '/province/notices', query: { reminderPeriod: selected.periodCode } }`、`{path:'/province/enterprise-progress',query:{periodCode:selected.periodCode,cityCode:row.cityCode}}`、`target(entry)!`、`{path:'/province/summary',query:{periodCode:selected?.periodCode}}`、`{path:'/province/analysis',query:{periodCode:selected?.periodCode}}`、`/province/olap`、`{path:'/province/filings',query:{status:'PENDING'}}`、`{path:'/province/reports',query:{periodCode:selected.periodCode}}`、`{path:'/province/reports',query:{periodCode:selected.periodCode,status:'APPROVED_PROVINCE'}}`、`nationalBatchLocation(selected?.periodCode, province.nationalReportCard?.batchId)`

## 共享组件（19 个）

### src/components/AdminOrganizationPicker.vue

- 表单和选择状态｜`model`

### src/components/AnalysisChart.vue

- 保留既有内容及展示状态。

### src/components/AppLayout.vue

- 操作｜`desktopCollapsed = !desktopCollapsed`、`toggleMenu`、`logout`、`closeMenu(true)`
- 链接｜`item.path`

### src/components/CityShareChart.vue

- 保留既有内容及展示状态。

### src/components/CoverageMeter.vue

- 保留既有内容及展示状态。

### src/components/Cube3dScene.vue

- 保留既有内容及展示状态。

### src/components/Cube3dWorkspace.vue

- 表单和选择状态｜`axis + ' 轴'`、`统计指标`、`metric`、`levelLabels[level]`、`draft.filters[level]`、`切片轴`、`sliceAxis`、`显示层`、`slice`、`查看单元格`
- 操作｜`initialize`、`apply`、`selectAxis(index, $event)`、`showExtraFilters = !showExtraFilters`、`reset`、`back`、`scene?.resetView()`、`changeSliceAxis`、`updateSlice`、`chooseFromList`、`choose(selected)`、`drill(level, index, child)`

### src/components/EnterpriseFilingLink.vue

- 操作｜`checkFiling`
- 链接｜`{ path: '/province/filings', query: { tab: 'approved', enterpriseOrgId, accountId, filingId: filingId || undefined }, }`

### src/components/MetricsTable.vue

- 表格字段｜`calendar ? '比较范围' : '调查期'`、`纳入 / 有样本期数`、`期次代码`、`'${metric.label}（${calendar && metric.unit === '人' ? '人次' : metric.unit}）'`、`备案版本来源（企业数）`
- 链接｜`{ path: '/province/summary', query: { periodCode: row.periodCode }, }`

### src/components/NationalPayloadPreview.vue

- 表格字段｜`企业`、`label`、`原报表`
- 链接｜`{ path: '/province/data/reports/' + encodeURIComponent(row.reportId), query: { readonly: '1' } }`

### src/components/PageBackButton.vue

- 操作｜`goBack`

### src/components/PercentageProgress.vue

- 保留既有内容及展示状态。

### src/components/PlaceholderPage.vue

- 保留既有内容及展示状态。

### src/components/ProfileSnapshot.vue

- 保留既有内容及展示状态。

### src/components/RegionPicker.vue

- 操作｜`update`

### src/components/ReportReminder.vue

- 表单和选择状态｜`open`、`调查期`、`periodCode`、`收件范围`、`audience`、`通知标题`、`fields.title`、`通知正文`、`fields.content`
- 操作｜`show()`、`emit('closed')`、`send`、`refreshPreview`、`open = false`
- 弹层｜`群发催报通知`

### src/components/ReviewTimeline.vue

- 保留既有内容及展示状态。

### src/components/SortableTableColumn.vue

- 保留既有内容及展示状态。

### src/components/YearPeriodsDialog.vue

- 表单和选择状态｜`open`、`年份`、`year`
- 表格字段｜`月度调查期`、`统计范围（北京时间）`、`填报窗口（北京时间）`、`预览结果`
- 操作｜`run(false)`、`open = false`、`run(true)`
- 弹层｜`创建全年调查期`


## 重构前执行记录

- 基线 Git 提交为 `31f54ed`，工作区干净。从该提交创建 `ui/primevue-aura` 实施分支。
- Node.js 24.22.1、npm 11.19.1。使用既有 Mock 模式执行 `npm test`，28 个测试文件、79 个用例通过。
- 本机 Chromium 实际打开登录页，使用演示省级账号进入工作概览并看到全省合计。重构前截图为 `ui-before-login.png`、`ui-before-overview.png`，保存于本次 Codex 截图目录。

登录和省级工作台的基线截图附在 [重构交付说明](UI_REFACTOR_REPORT.md) 的「界面对比」。
