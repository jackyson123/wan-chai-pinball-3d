# 灣仔霓虹彈珠台 3D · Wan Chai Neon Pinball 3D

> 雨夜灣仔，鋼珠、霓虹、三球齊發。  
> A cel-shaded 3D pinball diorama set on a rainy Wan Chai neon street.

一個用 **Next.js 15 + TypeScript + Tailwind CSS + Three.js + cannon-es** 砌成的立體彈珠台：
45° 微縮模型視角，濕滑霓虹街景，玻璃反光，鋼珠拖住霓虹光尾，四大港式任務等你解鎖。

**Live:** <https://wan-chai-pinball-3d.vercel.app>

![灣仔霓虹彈珠台 3D](public/og.png)

---

## 🕹️ 玩法 · How to play

| 操作 | 鍵盤 | 手機 |
| --- | --- | --- |
| 左擋板 | `←` / `Z` / `A` | 左下大按區 |
| 右擋板 | `→` / `D` / `/` | 右下大按區 |
| 拉弓發射 | 按住 `Space` 再放開（按住越久越大力） | 中間圓形「發射」掣 |
| 拍機 Nudge | `↑`（連拍 3 次會 TILT 鎖擋板） | 「拍機 NUDGE」掣 |
| 暫停 / 靜音 | `P` 或 `Esc` / `M` | HUD 右上兩粒掣 |

三球一局，最高分存喺 `localStorage`。

## 🎯 四大港式任務 · Four Hong Kong missions

1. **中銀大廈鋼軌** — 射上中銀大廈外圍鋼軌（Bank of China lock）。每繞一次亮一粒鎖燈，
   鎖滿 3 粒即爆發 **三球齊發 Multiball**。
2. **天星小輪保齡** — 連環撞擊天星小輪旁三個彈力保齡樁，累積 Jackpot（50,000 起，
   每中一次 +5,000），第 5 連擊即派彩。
3. **雙層九巴閘門** — 每 15 秒開閘 5 秒，閘開時衝入九巴後面嘅 **後巷高分區**（30,000 × 倍數）。
4. **霓虹招牌點燈** — 打中台面 5 塊霓虹招牌開關，對應嘅灣仔街招會逐塊著燈；
   每亮一塊分數倍數 +1，集齊 5 塊升到 **5x** 再加 50,000。

HUD 左邊有即時任務進度，右邊有 Jackpot、倍數同 TILT 狀態。

## ✨ 視覺與技術 · Visuals & tech

- **45° diorama 相機**：自動按 1440×900 / 980×1400 / 390×844 視口取景，桌面手機都睇得晒成個台。
- **Cel-shaded + HDR 霓虹**：3–4 段 toon gradient，HDR emissive > 1 只令霓虹管起 bloom，
  配 Half-float EffectComposer + UnrealBloom + 自訂 vignette/grain。
- **濕地霓虹街景**：三層樓宇、24 個燈籠、五塊任務街招、雲石招牌、雨絲、水窪反光、
  霓虹倒影 smear，全部程式生成，零圖檔。
- **鋼珠光尾**：18 段動態 ribbon trail，加撞擊火花、衝擊環、分數彈字（全部 object pool）。
- **真實物理**：cannon-es 剛體，120 Hz 子步，擋板用 kinematic 角速度傳力，
  拉弓力度、反彈係數、傾斜重力全部可調。
- **純 Web Audio**：機械「喀嚓」、撞鐘、鋼軌 chime、Jackpot 號角、雨聲底噪全部即時合成，
  零外部音檔；有 zh-HK 語音時會用廣東話報分。
- **穩定**：共用 geometry / material、靜態網格合併（draw call 由 850+ 降到 ~350 連 shadow pass）、
  `webglcontextlost` 自動重建、3 球 pool、120 秒穩定性測試零 leak 零白畫面。
- **無障礙**：`prefers-reduced-motion` 會收細鏡頭震動同雨勢。

## 📁 結構 · Project layout

```text
src/
  app/                 Next.js App Router（layout / page / globals.css）
  components/          HUD、7-segment 分數牌、標題／暫停／結算畫面、觸控擋板
  lib/game/
    rules.ts           純規則層：分數、倍數、任務狀態機、Multiball（有 unit test）
    engine.ts          遊戲迴圈、輸入、球生命週期、音效／VFX 觸發、QA hooks
    layout.ts          台面幾何唯一真相（視覺同物理共用）
    storage.ts         localStorage 最高分
  lib/scene/
    world.ts           renderer、燈光、環境貼圖、post-processing
    table.ts           彈珠台：中銀軌道、天星、九巴、霓虹靶、擋板、發射台
    street.ts          灣仔街景、五塊任務霓虹招牌、樓宇、燈籠、水窪
    models.ts          程序生成模型（中銀大廈、天星小輪、雙層巴士…）
    textures.ts        Canvas 程序貼圖（台面美術、招牌、玻璃水珠）
    effects.ts         鋼珠光尾、火花、衝擊環、分數彈字、雨
    physics.ts         cannon-es 世界、擋板、閘門、傳感器
    audio.ts           Web Audio 合成音效 + 廣東話報分
    camera.ts          diorama 取景、trauma 震動、FOV punch
e2e/                   Playwright：3 個視口、輸入、穩定性
tests/                 Vitest：規則、儲存、擋板手感
```

## 🧪 測試 · Tests

```bash
npm run typecheck     # strict TypeScript
npm run test          # Vitest：23 個規則／儲存／擋板測試
npm run build
npm run test:e2e      # Playwright：1440×900 / 980×1400 / 390×844
```

E2E 覆蓋：零 console / page error、零橫向 overflow、canvas 實際有畫嘢、
擋板與發射掣輸入、得分、五塊霓虹升 5x、三鎖三球 Multiball、天星 Jackpot、
九巴後巷開閘、三球耗盡結算同 localStorage 最高分、暫停／靜音，以及各視口
**120 秒穩定性測試**（無白畫面、無 NaN、無 heap 洩漏）。

> ⚠️ Headless Chromium 用 SwiftShader 軟件渲染，只有 1–3 fps；
> 真機（手機 GPU）以 60fps 為目標。測試專注驗證邏輯、輸入、渲染正確性同穩定性。

## 🕹 擋板手感 · Flipper feel

`FLIPPERS.omega = 50 rad/s`（30° → -34° 全程 **22ms**）、`returnOmega = 34 rad/s`
（放手回彈 33ms）。物理用 1/480 sub-step，擋板喺每個 sub-step 內只轉一小格，
所以高速翻板唔會掃過粒波、亦唔會將波彈到半空。擋板碰撞體 0.5 高，等粒波
（球心 y = 0.42）撞板側面而唔係騎過板頂。

`tests/flipper.test.ts` 鎖住：翻板時間、回彈、擊球貼枱、以 34 u/s 撞板唔穿透、
持板 cradle 唔跌落。Multiball 兩粒額外波由 target bank 同 bumpers 之間空位落下。

## 🚀 開發 · Development

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

需要 Node.js ≥ 20.19。

## 📄 License

MIT © 2026 Jacky — 見 [LICENSE](LICENSE)。

---

Made with Three.js, cannon-es and a lot of neon.
