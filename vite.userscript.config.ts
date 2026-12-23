import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf-8')) as {
  version: string;
};

const REPO_URL = 'https://github.com/weier1493/SEU-PrerequisiteCourse';
const DOWNLOAD_URL = `${REPO_URL}/releases/latest/download/seu-xuanke-bridge.user.js`;

const USERSCRIPT_BANNER = `// ==UserScript==
// @name         SEU 选课助手桥接器 (只读两阶段采集)
// @namespace    ${REPO_URL}
// @version      ${pkg.version}
// @description  面向东南大学选课系统(newxk.urp.seu.edu.cn)的轻量只读数据采集与跨标签页桥接脚本：先拉必选/限选定骨架，再按无冲突空槽定向拉取体育/任选/通选；绝不触发任何选课/退选操作。
// @author       yanamiWe1er
// @homepageURL  ${REPO_URL}
// @supportURL   ${REPO_URL}/issues
// @updateURL    ${DOWNLOAD_URL}
// @downloadURL  ${DOWNLOAD_URL}
// @match        https://newxk.urp.seu.edu.cn/*
// @match        https://weier1493.github.io/SEU-PrerequisiteCourse/*
// @match        https://*.github.io/*
// @match        http://localhost:*/*
// @match        http://127.0.0.1:*/*
// @match        file:///*xuanke-planner*.html*
// @match        file:///*index.html*
// @run-at       document-start
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_addValueChangeListener
// @grant        GM_removeValueChangeListener
// @grant        unsafeWindow
// @noframes
// ==/UserScript==

`;

function prependUserscriptBanner(): Plugin {
  return {
    name: 'prepend-userscript-banner',
    generateBundle(_options, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type === 'chunk') {
          chunk.code = USERSCRIPT_BANNER + chunk.code;
        }
      }
    },
  };
}

export default defineConfig({
  resolve: {
    alias: {
      '@core': resolve(__dirname, 'src/core'),
      '@web': resolve(__dirname, 'src/web'),
      '@userscript': resolve(__dirname, 'src/userscript'),
    },
  },
  plugins: [prependUserscriptBanner()],
  build: {
    outDir: 'dist/userscript',
    emptyOutDir: true,
    minify: false,
    sourcemap: false,
    lib: {
      entry: resolve(__dirname, 'src/userscript/index.ts'),
      name: 'SeuXuankeBridge',
      formats: ['iife'],
      fileName: () => 'seu-xuanke-bridge.user.js',
    },
  },
});
