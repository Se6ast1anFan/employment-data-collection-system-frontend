# 全站 UI 重构交付说明

## 改造范围

在原 Vue 3 项目上统一企业、市级、省级的页面外观。登录、三端工作台、备案、调查期、数据填报、审核、数据汇总、图表分析、多维分析、账号与角色、通知、国家上报、系统监控及 403/404 共用相同的视觉规范。基线与实测分别见同目录的 `UI_REFACTOR_BASELINE.md` 和 `UI_REGRESSION_TEST_REPORT.md`。

- 导航使用半透明背景、分组图标和圆角激活样式。顶部显示当前位置，继续使用原返回按钮、移动菜单和退出入口。
- 工作台按原有指标组织卡片。分市进度、待办和国家上报保留原数据、状态和链接。小屏按顺序堆叠卡片。
- 筛选、表单、表格、分页、弹层和反馈共用颜色、圆角、字体与焦点样式。表格继续支持原有排序、勾选、分页、查阅和下载。
- 调整趋势与对比图的容器、图例与系列色。正负值、空值、单位和数值文本沿用原语义。多维分析调整筛选、工具栏和单元格详情面板，继续由 Three.js 渲染并处理画布交互。
- 共享百分比组件使用 PrimeVue ProgressBar 绘制进度填充，显示原计算结果和白色百分比文字，空余部分保留灰色斜纹。无采样、零进度、无应报企业和已完成仍按各自原有规则显示。

## 组件和设计规范

| 类别 | 实现 |
| --- | --- |
| 依赖 | `primevue@4.5.5`、`@primeuix/themes@2.0.3`、`primeicons@8.0.2`，沿用 Vue 3.5 和既有构建栈 |
| 主色和中性色 | 交互蓝 `#0068D6`、页面 `#F5F5F7`、文本 `#1D1D1F`。用蓝、绿、紫、橙和玫瑰浅底为导航和工作台分组 |
| 尺寸 | 主卡片圆角 18px，登录卡片 22px，常用按钮和输入框 9px，紧凑表格保留可见表头、行悬停和排序提示 |
| 通用控件 | 全站 Button、Card、Tag、Message 接入 Aura，登录用户名和密码使用 InputText，百分比条使用 ProgressBar |
| 复合控件 | Element Plus 保留原表单验证、选择器、级联、日期、表格、分页、弹窗、抽屉、确认和 Toast，外观接入共享样式变量。保留表格插槽、跳页与页码行为、焦点管理和各类自定义交互 |
| 可访问性 | 状态同时显示文字，导航保留焦点和当前页语义。密码查看按钮提供可读标签，百分比继续对辅助技术公开实时值，响应操作系统的减少动画设置 |

## 主要修改位置

| 位置 | 用途 |
| --- | --- |
| `package.json`、`package-lock.json`、`src/main.ts` | 新增并初始化 PrimeVue、Aura 和 PrimeIcons |
| `src/ui/` | Aura 预设、组件适配、登录文本输入 |
| `src/styles.css`、`src/components/AppLayout.vue`、`src/views/LoginView.vue`、`src/views/RoleHomeView.vue` | 统一全局样式、导航、登录与三端工作台 |
| `src/views/` 与公共业务组件 | 接入通用 UI 控件，保留原事件、条件、字段和权限表达式 |
| `src/components/PercentageProgress.vue` | 共用百分比条渲染和可访问性 |
| `src/components/AnalysisChart.vue`、`CityShareChart.vue`、`Cube3dWorkspace.vue` | 分析外观、立方体工具栏与详情布局 |
| `vite.config.ts`、`tests/setup-ui.ts` | 在组件测试中加载与应用一致的 PrimeVue 配置 |

API 参数、数据库、路由守卫、Pinia、Mock 数据、统计规则、校验规则及 Three.js 场景代码均沿用原实现。本次没有需要后端落实的变更。

## 运行

在 `project/frontend` 执行 `npm ci`。使用 `npm run dev:mock` 打开演示模式，使用 `npm run dev` 连接既有后端。生产构建分别使用 `npm run build:mock` 和 `npm run build`。

## 界面对比

| 区域 | 重构前 | 重构后 |
| --- | --- | --- |
| 登录 | [基线截图](screenshots/ui-refactor/ui-before-login.png) | [Aura 登录](screenshots/ui-refactor/ui-after-login.png) |
| 省级工作台 | [基线截图](screenshots/ui-refactor/ui-before-overview.png) | [分市进度与彩色卡片](screenshots/ui-refactor/ui-after-province-overview.png) |
| 多维分析 | — | [真实 Three.js 画布和选中单元格](screenshots/ui-refactor/ui-after-cube.png) |
| 移动端 | — | [390px 企业进度查询](screenshots/ui-refactor/ui-after-mobile.png) |
