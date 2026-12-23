const { chromium } = require('../dist/test/node_modules/playwright-core');
const path = require('path'),
  fs = require('fs'),
  assert = require('assert');
(async () => {
  for (const [channel, width, height] of [
    ['chrome', 1366, 768],
    ['msedge', 1920, 1080],
  ]) {
    const b = await chromium.launch({ channel, headless: true });
    try {
      const page = await b.newPage({ viewport: { width, height } });
      page.setDefaultTimeout(8000);
      page.on('pageerror', (e) => console.error('page error', e));
      page.on('console', (m) => {
        if (m.type() === 'error') console.log(m.text());
      });
      const snapshot = JSON.parse(fs.readFileSync('demo.json', 'utf8'));
      snapshot.completeTabs = ['enrolled', 'recommended'];
      snapshot.sections[0].teachers = ['模拟换老师'];
      snapshot.sections[0].capacity = 48;
      snapshot.sections[0].sessions = snapshot.sections[3].sessions;
      await page.addInitScript({
        content:
          `
let response=null;
window.GM_getValue=k=>k.includes('heartbeat')?{portalOnline:true,updatedAt:Date.now(),capturedCount:13}:response;
window.GM_addValueChangeListener=()=>1;
window.GM_setValue=(key,req)=>{response={...req,ok:true,snapshot:${JSON.stringify(snapshot)}}};
` + fs.readFileSync('dist/release/seu-xuanke-bridge.user.js', 'utf8'),
      });
      await page.goto(
        require('url').pathToFileURL(path.resolve('dist/release/xuanke-planner.html')).href,
      );
      const data = JSON.parse(fs.readFileSync('demo.json', 'utf8'));
      for (let i = 0; i < 5000; i++)
        data.sections.push({ ...data.sections[6], id: 'X' + i + '#01', courseCode: 'X' + i });
      const time = Date.now();
      await page
        .locator('input[type=file]')
        .setInputFiles({
          name: 'demo.json',
          mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(data)),
        });
      await page.getByText(/课程数据库 5013/).click();
      console.log(channel, width, 'import ms', Date.now() - time);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const start = Date.now();
      await page.getByText('生成 5 套课表').click();
      await page.getByText(/找到 5 套/).waitFor();
      console.log(channel, 'search ms', Date.now() - start);
      await page.getByText('保存方案', { exact: true }).first().click();
      await page.getByText(/已保存 候选 A/).waitFor();
      await page.getByText('生成 A / B / C 备选').click();
      await page.getByText(/找到 3 套/).waitFor();
      console.log('ABC ok');
      const download = page.waitForEvent('download');
      await page.getByText('备份快照', { exact: true }).click();
      const saved = JSON.parse(fs.readFileSync(await (await download).path(), 'utf8'));
      assert(saved.plans.length === 2);
      const upload = async (obj) => {
        page.once('dialog', (d) => d.accept());
        await page
          .locator('input[type=file]')
          .setInputFiles({
            name: 'data.json',
            mimeType: 'application/json',
            buffer: Buffer.from(JSON.stringify(obj)),
          });
      };
      const sample = JSON.parse(fs.readFileSync('demo.json', 'utf8'));
      sample.plans = [
        { id: 'a', name: '模拟A', selectedIds: ['MA#01'] },
        { id: 'b', name: '模拟B', selectedIds: ['MA#02'] },
      ];
      await upload(sample);
      await page.getByText('模拟A', { exact: true }).waitFor();
      await page.getByText('2.按需拉取').click();
      const pe = page.getByRole('button', { name: '羽毛球 · 体育', exact: true });
      assert.equal(await pe.count(), 0);
      await page.getByText('模拟B', { exact: true }).click();
      await pe.waitFor();
      await page.getByPlaceholder('教师姓名', { exact: true }).fill('李老师');
      await pe.waitFor({ state: 'hidden' });
      await page.getByPlaceholder('教师姓名', { exact: true }).fill('');
      await pe.waitFor();
      await upload(saved);
      await page.getByRole('button', { name: '候选 A', exact: true }).waitFor();
      console.log('switch/filter/restore ok');
      await page.getByText(/油猴已联动/).waitFor();
      await page.getByText('1.必选骨架').click();
      await page.getByText(/从已登录选课页刷新第/).click();
      await page.getByText(/方案 A · MA#01 教师/).waitFor();
      await page.getByText(/方案 A 时间冲突/).waitFor();
      await page.getByRole('button', { name: '候选 A', exact: true }).waitFor();
      console.log('mock bridge refresh ok');
    } finally {
      await b.close();
    }
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
