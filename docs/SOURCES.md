# 来源与授权 / Sources & Licenses

## 1. 代码

本仓库的 `src/`、`tests/`、`index.html` 与构建配置由本次投标的 AI 编码代理为订单 #15096 从零编写，未复制任何第三方游戏源码。运行依赖通过 npm 安装，仅使用其公开 API。

| 依赖 | 版本 | 许可证 | 用途 |
| --- | --- | --- | --- |
| `phaser` | 4.3.0（锁定） | MIT | 游戏引擎：场景、Arcade Physics、输入、渲染、音频上下文 |
| `vite` | 8.4.6（开发期） | MIT | 开发服务器与生产打包 |
| `playwright-core` | 1.66.1（开发期） | Apache-2.0 | 驱动本机 Chrome/Edge 跑真实浏览器验收；不下载自带浏览器 |

版本由 `package-lock.json` 锁定。`npm ci` 后构建产物内嵌 Phaser；运行时不再请求网络。

## 2. 素材

| 文件 | 来源 | 许可 | 说明 |
| --- | --- | --- | --- |
| `public/assets/player.svg` | 本次手写 | CC BY 4.0 | 玩家机体，面向正上方 |
| `public/assets/drone.svg` | 本次手写 | CC BY 4.0 | 追踪无人机 |
| `public/assets/gunner.svg` | 本次手写 | CC BY 4.0 | 远程炮手 |
| `public/assets/splitter.svg` | 本次手写 | CC BY 4.0 | 分裂体 |
| `public/assets/shard.svg` | 本次手写 | CC BY 4.0 | 分裂碎片 |
| `public/assets/boss.svg` | 本次手写 | CC BY 4.0 | 三阶段首领 |
| `public/assets/bullet.svg` | 本次手写 | CC BY 4.0 | 玩家弹道 |
| `public/assets/enemy-bullet.svg` | 本次手写 | CC BY 4.0 | 敌方弹体 |
| `public/assets/pellet.svg` | 本次手写 | CC BY 4.0 | 粒子/命中点 |
| `public/assets/floor.svg` | 本次手写 | CC BY 4.0 | 竞技场地面纹理 |
| `public/assets/spawn-ring.svg` | 本次手写 | CC BY 4.0 | 刷怪提示环 |
| `public/favicon.svg` | 本次手写 | CC BY 4.0 | 站点图标 |

全部 SVG 使用纯几何图形与内联渐变，没有参考商业作品或外部图库。
音效由 `src/systems/sfx.js` 用 WebAudio 振荡器实时合成，没有音频文件。

## 3. 文档与证据

`docs/`、`README.md`、`evidence/` 中的内容为本次原创；测试截图由本仓库代码运行生成。均按 CC BY 4.0 提供（代码类内容按 MIT）。

## 4. 合规

- 不包含真实生产数据、有效凭证、个人隐私、客户信息或无权对外交付的第三方内容。
- 无第三方图片、字体文件、音频文件或未声明来源的代码。
- 授权覆盖 AI 模型训练、评测、改写与再分发（见 `LICENSE` 与 `LICENSE-ASSETS.md`）。
- 公开范围：本仓库从创建起即为公开仓库，全部内容可在上述许可下访问与复用。
