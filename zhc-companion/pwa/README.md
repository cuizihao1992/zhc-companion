# 微读经文 PWA

纯前端经文阅读 MVP，不需要后端。

## 功能

- 经文阅读
- 书卷和章节选择
- 本地关键词搜索
- 本地收藏
- 字号、行距、夜间模式
- PWA 安装和离线缓存

## 本地预览

```powershell
cd D:\zhc\zhc-companion\pwa
python -m http.server 5177
```

浏览器打开：

```text
http://127.0.0.1:5177
```

## 经文数据

当前已接入本地 `bible_web` 数据并生成：

- `data/books.js`
- `data/books/*.js`（按书卷拆分）
- `data/bible.full.js`（完整汇总文件）
- 生成脚本：`scripts/import_bible_web.py`

如需重新导入：

```powershell
python scripts/import_bible_web.py
```

> 注意：当前只完成技术导入，数据版权/再分发授权需你自行确认后再公开发布。

