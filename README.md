# 祝福树 Wishing Tree v2.0.2

一棵挂在夜空里的粒子圣诞树。打开页面，树在星空和银河里缓慢旋转；在输入框写一句祝福，回车，树梢就会亮起一颗属于你的光。2.0 起多了一面大家共用的留言墙：写给朋友的祝福可以留在树上，别人打开页面也看得见。

## 效果

![桌面端](shots/v20-desktop.png)

<img src="shots/v20-wall-m.png" width="240" alt="手机端留言墙"> <img src="shots/v20-wall-d.png" width="430" alt="留言墙与一键润色"> <img src="shots/v20-card.png" width="200" alt="祝福卡">

## 功能

- 粒子圣诞树：九万八千个粒子拼出的树冠，随光流缓缓生长
- 树下的粒子银河：六条螺旋悬臂，差分自转，星尘与暗尘分层
- 银河上方的星空：独立星点层，带闪烁
- 祝福输入：回车点亮，光点从树梢升起，计数实时更新
- 愿望清单：写下的祝福存在本机，点右下角「清单」翻看，点一条让它再升一次；可一键清空
- 留言墙（2.0）：写给朋友的话送到服务器上，所有人都能看见；带昵称、时间，按顺序排开
- 一键润色（2.0）：留言墙里那支小星星，把短句改得更顺一点再发出去
- 祝福卡：左下角相机把眼前这棵树拍成一张 3:4 的分享图，带上日期、第几句和落款
- 圣诞彩带：标题上方一行淡金的 Merry Christmas，缓慢呼吸
- 圣诞老人：偶尔驾着雪橇从画面一侧划过，撒一把星尘
- 背景音乐：首次交互后自动循环播放，可静音（音乐文件不随仓库分发，部署时需自备）
- 适配桌面与手机，隐藏界面按钮可做纯观赏模式

## 技术栈

前端纯静态页面，无构建步骤；留言墙另有一个很小的 Node 服务。

- [three.js](https://threejs.org/)（`vendor/three.min.js`，本地引入）
- 原生 JavaScript，全部粒子用 `THREE.Points` + 自定义 `ShaderMaterial` 绘制
- 加性混合（`AdditiveBlending`）做发光，`depthWrite: false` 避免粒子互相遮挡
- 留言墙后端：Node 原生 `http`，数据落在一个 JSON 文件里；润色走 DeepSeek 接口，密钥只在服务端

## 目录

```
index.html            页面结构、样式、界面交互
js/ot-tree.js         粒子树的几何构建、银河构建、渲染
js/ot-text.js         祝福文字的粒子化与升空
js/ot-gift.js         礼物盒
js/ot-wall-3.js       留言墙：读取、提交、润色、翻页
js/ot-santa.js        圣诞老人掠过的动画
js/ot-credits.js      片尾致谢粒子字幕彩蛋
js/main-20.js         场景、相机、渲染循环、交互与音频
vendor/three.min.js   three.js 本地副本
img/santa.png         圣诞老人贴图
audio/                自备背景音乐（m4a 主用，mp3 兜底；不随仓库分发）
```

## 本地运行

任何静态服务器都行，例如：

```bash
python -m http.server 8791
```

然后打开 http://127.0.0.1:8791/index.html

调试参数：

- `?fade=0` 关闭淡入，直接显示满亮度
- `?lit=0.4` 设置树的点亮比例

## 留言墙

线上地址是 `https://njlzlzh.dpdns.org`，留言接口在 `https://api.njlzlzh.dpdns.org`。页面按域名自动切接口：本机打开走 `127.0.0.1:8790`，别的域名走公网地址。

本地起一份后端联调：

```bash
cd D:\wishing-wall
node server.mjs
```

- 数据存在同目录的 `data.json`，每天自动备份到 `backup/`
- 润色需要 `key.txt` 或环境变量里放 DeepSeek 密钥，密钥不进前端、不进仓库
- 接口：`GET /wishes?limit=N`、`POST /wishes`、`POST /polish`、`GET /health`

## 关于音频

仓库不包含背景音乐文件。若要在本地还原站点效果，请把有合法授权的音频放到 `audio/bgm.m4a`（主用）与 `audio/bgm.mp3`（兜底）。线上站点所用音乐仅作个人展示，版权归原作者所有，请勿再分发或商用。

## 署名

made by 林子涵 and 泡泡
