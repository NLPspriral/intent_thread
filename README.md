# 需求卡片展示与管理系统

这是一个桌面应用原型，技术栈为 Vue + Electron + Vite，内容来自 `需求卡片管理` 静态原型。

## 环境要求

请先安装 Node.js 20 LTS 或更高版本。安装完成后确认命令可用：

```bash
node --version
npm --version
```

## 启动项目

```bash
npm install
npm run dev
```

启动后 Electron 会打开桌面窗口，页面显示需求卡片管理看板。

## 项目结构

```text
electron/
  main.cjs       Electron 主进程入口
  preload.cjs    预加载脚本
src/
  App.vue        Vue 页面入口
  demandBoard.js 需求卡片管理交互逻辑
  main.js        Vue 应用入口
```
