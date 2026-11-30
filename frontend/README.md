# 企业就业失业数据采集系统前端

前端支持企业、市级和省级用户，可连接组内后端，也可用本地 Mock 数据运行。业务操作见[三端操作说明](docs/第七八周三端操作说明.md)，接口定义见[前后端接口契约](../docs/)。

## 为什么双击 index.html 打不开

这是 Vue 3 + Vite 工程，不是可以直接双击运行的单文件网页。`index.html` 需要由 Vite 开发服务器处理 TypeScript、Vue 组件、模块路径和页面路由；`dist/index.html` 也应由 HTTP 服务器提供。请按下面的命令启动，再在浏览器打开终端显示的网址。

## 第一次运行：无后端演示模式

适合成员 A 的后端还没有启动时使用。

1. 安装 Node.js 24.x 和 npm 11.x。
2. 打开文件夹 `C:\Users\fanmi\Desktop\卓越工程综合训练\project\frontend`。
3. 在文件夹空白处按住 Shift 并单击鼠标右键，选择“在终端中打开”或“在 PowerShell 中打开”。
4. 依次执行：

```powershell
node -v
npm -v
npm ci
npm run dev:mock
```

5. 看到终端显示 `Local: http://127.0.0.1:5173/` 后，在浏览器地址栏输入 `http://127.0.0.1:5173/`。
6. 不要关闭正在运行的 PowerShell 窗口。要停止项目，在该窗口按 `Ctrl+C`。

如果终端当前不在前端目录，可先执行：

```powershell
cd "C:\Users\fanmi\Desktop\卓越工程综合训练\project\frontend"
```

## 连接真实后端

提供的第一周联调服务器是 `http://47.93.90.158:8080/api/v1`。项目的 Vite 开发代理已指向该服务器。在前端目录执行：

```powershell
npm run dev
```

浏览器仍打开 `http://127.0.0.1:5173/`。开发服务器会把 `/api/v1` 请求代理到成员 A 的服务器。

真实演示账号和密码只保存在成员 A 提供的《第一周前端联调使用说明》中，不写入前端源码、页面默认值或项目文档。若后端地址变化，修改 `vite.config.ts` 中的代理目标。

## Mock 演示账号

| 角色 | 账号 | 密码 |
| --- | --- | --- |
| 企业 | `demo_enterprise` | `Demo@123456` |
| 市级 | `demo_city` | `Demo@123456` |
| 省级 | `demo_province` | `Demo@123456` |

Mock 账号、令牌和地区仅用于演示 JSON 形状，不是真实业务数据。

```powershell
npm run type-check
npm test
npm run build
```

构建完成后会生成 `dist` 目录。仍然不要双击 `dist/index.html`，请执行：

```powershell
npm run preview
```

打开 `http://127.0.0.1:4173/`。`npm run build` 构建真实接口版本，`npm run build:mock` 构建本地演示版本。日常接口联调使用 `npm run dev`，浏览器来源为 `http://127.0.0.1:5173/`。

## 常见问题

- 显示“无法连接服务”：检查云服务器安全组是否允许当前公网 IP 访问 8080、后端进程是否监听 8080，以及 `vite.config.ts` 的代理地址。临时演示可改用 `npm run dev:mock`。
- 显示 5173 端口被占用：先关闭占用 5173 的旧前端进程，再重新运行。项目固定使用 5173，避免超出后端允许的开发来源。
- PowerShell 提示找不到 `npm`：Node.js 未安装，或安装后尚未重新打开终端。
- 页面刷新后回到登录页：这是接口协议明确要求，Token 只保存在运行内存。
- 401：登录失败或 Token 无效/过期，前端会清除登录状态。
- 403：已登录但没有该页面权限，前端会进入无权限页。
