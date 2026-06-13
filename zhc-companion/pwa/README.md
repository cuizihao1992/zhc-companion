# 微读经文 PWA

纯前端经文阅读 PWA，不需要后端。

## 功能

- 全本本地经文阅读
- 旧约 / 新约分区书卷选择
- 章节选择、上一章、下一章
- 全本搜索、旧约搜索、新约搜索、本卷搜索
- 搜索关键词高亮
- 本地收藏和取消收藏
- 最近阅读记录
- 字号、行距、字体、日间 / 护眼 / 夜间主题
- PWA 安装和离线缓存

## 本地预览

```powershell
cd D:\zhc\zhc-companion\pwa
python -m http.server 5177 --bind 0.0.0.0
```

电脑打开：

```text
http://127.0.0.1:5177
```

同一 Wi-Fi 下手机打开：

```text
http://电脑局域网IP:5177
```

## 经文数据

当前已接入本地 `bible_web` 数据并生成：

- `data/books.js`
- `data/books/*.js`
- `data/bible.full.js`
- `scripts/import_bible_web.py`

如需重新导入：

```powershell
python scripts/import_bible_web.py
```

注意：当前完成的是技术导入，数据版权和再分发授权需要确认后再公开发布。
