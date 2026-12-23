import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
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

copyFileSync(resolve(root, '使用说明.md'), resolve(releaseDir, '使用说明.txt'));
for (const name of ['使用说明.md', 'CHANGELOG.md', '测试结果与已知问题.md', 'demo.json', 'LICENSE']) {
  copyFileSync(resolve(root, name), resolve(releaseDir, name));
}
console.log('[prepare-release] Ready in dist/release:');
console.log('  - xuanke-planner.html');
console.log('  - seu-xuanke-bridge.user.js');
console.log('  - 使用说明.md');
