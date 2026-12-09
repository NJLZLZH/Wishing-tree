# 祝福树 Wishing Tree

一棵挂在夜空里的粒子圣诞树。打开页面，树在星空和银河里缓慢旋转；在输入框写一句祝福，回车，树梢就会亮起一颗属于你的光。

## 效果

![桌面端](shots/galaxy17.png)

<img src="shots/v17_m.png" width="320" alt="手机端">

## 功能

- 粒子圣诞树：九万八千个粒子拼出的塔形树冠，八层枝层层外垂，枝梢挂着暖光小球，底部露一截树干
- 树下的粒子银河：六条螺旋悬臂，差分自转，星尘与暗尘分层
- 银河上方的星空：独立星点层，带闪烁
- 祝福输入：回车点亮，光点从树梢升起，计数实时更新
- 愿望清单：写下的祝福存在本机，点右下角「清单」翻看，点一条让它再升一次；可一键清空
- 祝福卡：点左侧相机，把最新那句祝福连同一张当日长图导出下来，3:4、可以直接保存分享
- 背景音乐：Enya《We Wish You a Merry Christmas》，首次交互后自动循环播放，可静音
- 适配桌面与手机，隐藏界面按钮可做纯观赏模式

## 技术栈

纯前端静态页面，无构建步骤。

- [three.js](https://threejs.org/)（`vendor/three.min.js`，本地引入）
- 原生 JavaScript，全部粒子用 `THREE.Points` + 自定义 `ShaderMaterial` 绘制
- 加性混合（`AdditiveBlending`）做发光，`depthWrite: false` 避免粒子互相遮挡

## 目录

```
index.html            页面结构、样式、界面交互
js/ot-tree.js         粒子树的几何构建、银河构建、渲染
js/ot-text.js         祝福文字的粒子化与升空
js/main.js            场景、相机、渲染循环、交互与音频
vendor/three.min.js   three.js r 本地副本
audio/                背景音乐（m4a 主用，mp3 兜底）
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

## 关于音频

`audio/` 里的背景音乐版权归原作者所有，仅作个人站点展示使用，请勿再分发或商用。

## 署名

made by 林子涵 and 泡泡
