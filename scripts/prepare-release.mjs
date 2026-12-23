import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const releaseDir = resolve(root, 'dist/release');
const singlefileSrc = resolve(root, 'dist/singlefile/index.html');
const userscriptSrc = resolve(root, 'dist/userscript/seu-xuanke-bridge.user.js');

if (!existsSync(singlefileSrc)) {
  throw new Error(`Missing singlefile build output: ${singlefileSrc}`);
}
if (!existsSync(userscriptSrc)) {
  throw new Error(`Missing userscript build output: ${userscriptSrc}`);
}

mkdirSync(releaseDir, { recursive: true });
copyFileSync(singlefileSrc, resolve(releaseDir, 'xuanke-planner.html'));
copyFileSync(userscriptSrc, resolve(releaseDir, 'seu-xuanke-bridge.user.js'));

const guide = `SEU 选课辅助排课器 (Release 离线包) 使用说明
================================================

本压缩包包含两个核心文件：
1. seu-xuanke-bridge.user.js  —— 浏览器油猴采集脚本（纯只读，绝不触发选课/退选）
2. xuanke-planner.html        —— 单文件离线 Web 排课器（直接双击用浏览器打开，无需服务器）

在线版入口（免勾选「允许访问文件网址」，推荐）：
  https://weier1493.github.io/SEU-PrerequisiteCourse/
项目开源地址：
  https://github.com/weier1493/SEU-PrerequisiteCourse

快速上手（3 步）：
------------------------------------------------
第 1 步：安装 Tampermonkey（篡改猴）并开启两项权限
  - 在 Edge / Chrome 扩展商店安装 Tampermonkey（篡改猴）。
  - 打开浏览器“管理扩展” → 找到 Tampermonkey → 点“详细信息”，开启：
      [✓] 允许用户脚本 / 开发者模式（Chromium Manifest V3 必需）
      [✓] 允许访问文件网址（本地双击 xuanke-planner.html 实时联动必需）

第 2 步：安装油猴脚本
  - 将 seu-xuanke-bridge.user.js 直接拖入浏览器窗口，或在 Tampermonkey 管理面板点击“添加新脚本”粘贴保存。

第 3 步：登录选课系统并开始两阶段排课
  1. 在浏览器正常登录东南大学选课系统 (https://newxk.urp.seu.edu.cn/)；
  2. 在选课页顶部蓝条把你想拉的栏目各点开看一眼第 1 页即可（如「系统推荐课程」「体育项目」「通选课」，无需手动翻页），让脚本自动学习接口模板；
  3. 双击打开本文件夹中的 xuanke-planner.html（请保留文件名不要重命名）；
  4. 在排课器点击「第 1 阶段：从已登录选课页拉取必选/限选」→ 选好你的必选平行班与互斥课；
  5. 切到「2. 按需拉取」→ 建议每次只勾选一类课程拉取（如先拉体育），先在下方选定上表后，再拉取下一类（任选/通选），自动避开刚排好的时段；
  6. 排好后点击右上角「选课清单 / CSV」，一键复制课程号与教学班号备忘或导出表格。

常见问题：
------------------------------------------------
Q1: 打开 xuanke-planner.html 提示“未检测到油猴桥接”？
  - 优先检查是否已为 Tampermonkey 勾选「允许访问文件网址」，且文件名仍包含 xuanke-planner，然后按 F5 刷新页面。
  - 若不想修改该设置，也可以直接在选课页面右下角的油猴浮窗点击「导出 JSON 快照」，再点排课器右上角「导入 JSON」离线使用。

Q2: 第一次使用时发现部分栏目字段未识别或提示需要点开栏目？
  - 切回东大选课页点一下对应栏目（看到列表加载出来即可），再回到排课器重试；如仍有字段差异，可点油猴浮窗中的「复制脱敏接口样本」反馈给开发者（已自动脱敏学号与 Token）。
`;

writeFileSync(resolve(releaseDir, '使用说明.txt'), guide, 'utf-8');
console.log('[prepare-release] Ready in dist/release:');
console.log('  - xuanke-planner.html');
console.log('  - seu-xuanke-bridge.user.js');
console.log('  - 使用说明.txt');
