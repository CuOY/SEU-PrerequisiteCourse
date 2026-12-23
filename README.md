# SEU 选课辅助排课器 (SEU-PrerequisiteCourse)

轻量化、可复现、纯前端运行的东南大学选课排课辅助工具：**静态 Web 可视化排课器 + Tampermonkey 两阶段只读油猴桥接脚本**。全校本科生（各学院 / 年级 / 校区）共用同一适配器开箱即用，同时将「高校采集适配器」与「排课核心引擎」解耦，方便后续跨学期维护或适配其他高校。

> **安全与合规承诺**：本工具严格执行**纯本地、纯只读**边界——绝不触发任何选课、抢课、退选或提交接口，不上传一卡通号、密码或登录 `token` 至任何外部服务器。

---

## 本地版 1.1.0

请阅读[中文使用说明](使用说明.md)。双击同包 xuanke-planner.html，导入 demo.json 试用。正式采集使用同包脚本，停用旧版。已移除在线版桥接和上游自动更新。

两阶段均保存获取到的教学班。切换方案时在本地重算冲突，智能排课在浏览器后台执行。点击备份快照可导出方案、偏好、课程和自定义互斥组。

## 本地开发与构建

```bash
# 安装依赖
pnpm install

# 启动本地开发服务器
pnpm dev

# 类型检查与单元测试
pnpm typecheck
pnpm test

# 全量构建（GitHub Pages 静态站 + 单文件离线 HTML + 油猴单文件脚本）
pnpm build
```

## 校准新学期或适配其他高校

- **接口字段变动校准**：在选课页点击右下角油猴浮窗的 **「3. 复制脱敏接口样本」**（已自动脱敏学号、姓名与 Token），提交 Issue 或对照更新 [seu-newxk.ts](src/userscript/adapters/seu-newxk.ts) 即可。
- **扩展其他高校**：实现 [PortalAdapter](src/userscript/adapters/types.ts) 接口并在 [src/userscript/index.ts](src/userscript/index.ts) 注册，排课引擎与 Web 前端无需改动。

## License

[MIT](LICENSE)
