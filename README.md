# 零號防線

**[開始挑戰 ↗](https://zhaoyu-portfolio-epu.pages.dev/survival/)**　·　[操作方式](#操作方式)　·　[技術架構](#技術架構)　·　[開發紀錄](#開發紀錄)　·　[本機執行](#本機執行)

一台維修機器人，一條命，十關。機器人會自動攻擊，玩家負責走位、選擇升級能力，還得替自己留一條閃避首領彈幕的路。

[![維修通道中，維修機器人帶著戰車和裝甲車穿過敵群](screenshots/maintenance.png)](https://zhaoyu-portfolio-epu.pages.dev/survival/)

第一次升級可以從六個流派中選一個主修。喜歡帶隊就選召喚，上圖有薄荷綠「＋」的都是友軍。也能混搭其他流派，例如普攻配爆發，命中時會炸傷周圍的敵人。

## 設計手冊

- [產品設計手冊](docs/product.md)　從第一關的走位開始，整理十關首領、六種流派、15 種搭配和研發樹。附錄可以查全部 60 張卡片。
- [技術設計手冊](docs/technical.md)　用選卡慢動作、地板放電和首領飛彈當例子，說明戰鬥時間、碰撞判定與地圖快取。各章附原始碼連結和測試方法。

## 操作方式

| 動作 | 操作 |
| --- | --- |
| 移動 | WASD、方向鍵或在戰場上拖曳 |
| 使用設施 | 靠近後按 E 或點擊設施 |
| 挑選能力 | 按卡片上的數字鍵，或直接點卡片 |
| 暫停與全螢幕 | 使用戰場上方的按鈕 |

**第二關先看地板。** 黃色斜紋出現後有兩秒可以離開，變成紅色電弧才會受傷。時間歸零時如果首領還在，得先擊敗它才能換關。

| 黃色斜紋預告放電，橘色箭頭標出衝刺方向 | 紅色電弧開始放電，跟著箭頭離開 |
| --- | --- |
| ![冷卻站放電前的地面預警](screenshots/warning.png) | ![機器人在放電區內受到護盾保護](screenshots/discharge.png) |

## 技術架構

我和 AI 一起開發這款遊戲。Vue 負責選卡和戰況介面，戰鬥規則用 TypeScript 寫，畫面交給 Canvas 2D。把這幾部分分開後，測試敵人何時出招、誰會受傷，就能直接推進遊戲時間，不必等畫面播完。

| 一幀裡的工作 | 實作 |
| --- | --- |
| 讀取操作 | [SurvivalGame.vue](src/components/SurvivalGame.vue) 把鍵盤或拖曳換成移動方向。每幀最多推進 0.05 秒，避免畫面卡頓時角色突然跳遠。 |
| 更新戰況 | [survival.ts](src/game/survival.ts) 的 `advanceRun` 更新敵群、碰撞、傷害與過關條件。[builds.ts](src/game/builds.ts) 管理六個流派和 15 種雙流派組合。 |
| 畫出戰場 | [drawSurvival.ts](src/game/drawSurvival.ts) 依鏡頭位置繪製地形、機體和預警。[pixelFloor.ts](src/game/pixelFloor.ts) 快取最近用過的 16 塊底圖。 |
| 播放音效 | [survivalAudio.ts](src/game/survivalAudio.ts) 用 Web Audio 合成音效，合併同一幀的同類事件，避免一擊打中整群敵人時疊出太多聲音。 |

**地圖走遠了，折返時為什麼還認得路？** 每關有自己的隨機種子。[地形生成器](src/game/floorPlan.ts) 把種子和區塊座標一起拿來決定配置。即使底圖已經從快取移除，回到原地也能重畫出相同的地板。

## 開發紀錄

以下日期來自原專案的提交紀錄。

- **2026-12-12｜十關連戰**　把移動、選卡和換關串起來。選卡會停住戰鬥時間，選完先定格 0.16 秒，再花 0.52 秒恢復正常速度，讓手還按著方向鍵的玩家有時間接回走位。[選卡後的時間控制](src/game/buffResume.ts)
- **2026-12-13｜放電預警**　第二關的黃線和紅色電弧共用同一套範圍判定。先預警兩秒，通電後才扣血。召喚物也改為碰到敵人才損血。[放電與碰撞測試](tests/survival.test.mjs)
- **2026-12-14｜流派平衡**　保留召喚流，調整其他五種主修。例如普攻會接兩發追擊，原目標已被擊破時會改找附近敵人。[主修效果測試](tests/combatSkills.test.mjs)

## 本機執行

使用 Node.js 24.12 以上版本與 npm。在專案目錄執行以下指令，開啟終端機顯示的本機網址。

```sh
npm ci
npm run dev
```

執行 `npm test` 跑測試，`npm run build` 會先檢查型別，再將靜態網站輸出到 `dist/`。

線上版使用 [MONACA〈ニーアの伝説 ～8ビットの勇者たち～〉](https://www.youtube.com/watch?v=TfZrWOOJfyU)。這份原始碼保留戰鬥音效，不包含該曲音檔。要在本機加上背景音樂，可將有權使用的 MP3 放到 `src/assets/zero-line-bgm.mp3`，再重新啟動或建置。

[回到個人首頁](https://github.com/DAGAGA82D)　·　[試玩零號防線](https://zhaoyu-portfolio-epu.pages.dev/survival/)
