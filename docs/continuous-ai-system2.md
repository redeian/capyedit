# คู่มือการใช้งาน System 2: Metric-Driven Evolutionary / Autoresearch Loop

เอกสารนี้อธิบายวิธีใช้งาน **System 2** ของ `capyedit` — ระบบวัดผลและปรับปรุงโค้ดแบบ **Closed-Loop Optimization** ที่ได้แรงบันดาลใจจาก *Karpathy `autoresearch`*, *DeepMind `AlphaEvolve`*, *Sakana AI `Darwin Gödel Machine (DGM)`*, และงานวิจัย *`SWE-Perf` / `GSO-Bench`*

หาก **System 1** คือทีมดูแลความสะอาดและกันโค้ดพัง (`verify + E2E`), **System 2** คือ **ห้องแล็บวัดตัวเลข** ที่ทำให้ Agent ทดลองแก้โค้ดแล้วพิสูจน์ด้วยตัวเลขจริงว่า *เร็วขึ้นจริง, ไฟล์เล็กลงจริง, หรือ AI แม่นขึ้นจริง* ก่อนเก็บเข้า Git

---

## 1. ผังการทำงานแบบ Closed Loop

```text
  [ .agents/EXPERIMENTS.md ] ──(1. ดูประวัติทดลองเดิม)──▶ [ ตั้ง 1 สมมติฐาน ]
             ▲                                                    │
             │ (5. บันทึก KEEP / DISCARD)                         ▼ (2. แก้โค้ดตาม KISS/DRY)
             │                                           [ แก้ไฟล์ใน src/ ]
  [ Git Commit / Revert ] ◀──(4. ตัดสินผล)── [ npm run bench:eval --with-verify ]
                                                         ▲
                                                         │ (3. วัดทั้ง 3 เสา + รัน verify)
                                          [ benchmarks/baseline.json ]
```

---

## 2. Benchmark ทั้ง 3 เสาหลัก (`benchmarks/`)

| เสาหลัก | ไฟล์ | สิ่งที่วัดจริงบนโค้ด `capyedit` |
| :--- | :--- | :--- |
| **1. Bundle & Chunk Metrics** | `benchmarks/bundle-metrics.mjs` | ขนาด Raw และ Gzip (level 9) ของ main entry `index-*.js`, ยอดรวม JS/CSS, และ `buildMs` |
| **2. Editor & Search Perf** | `benchmarks/editor-perf.runner.ts` | Median / p95 ms + Heap MB บนเอกสารจำลอง ~25,000+ คำ (`extractCompletionContext`, `extractRecentSentence`, `extractDocumentSentences`) และ `runUniversalSearch` บน 250 notes |
| **3. AI Accuracy Golden Eval** | `benchmarks/ai-eval.runner.ts` + `benchmarks/datasets/ai-golden.json` | ความแม่นยำของ `sanitizeCompletion`, `parseGrammarResponse`, `resolveGrammarEdits` (ProseMirror span mapping), และ `extractDocumentSentences` (ไทย + อังกฤษ) พร้อมรองรับ live Ollama เมื่อตั้ง `OLLAMA_LIVE_EVAL=1` |

---

## 3. คำสั่งหลักและ Flags ทั้งหมด

| คำสั่ง | หน้าที่ |
| :--- | :--- |
| `npm run bench:test` | รัน self-test 7 สถานการณ์ของ `evaluate.mjs` เพื่อตรวจว่าเกณฑ์ `KEEP` / `DISCARD` / `NEUTRAL` ทำงานถูกต้อง |
| `npm run bench:baseline` | Build แอป + วัดทั้ง 3 เสา แล้วบันทึกเป็นฐานเทียบใหม่ที่ `benchmarks/baseline.json` |
| `npm run bench` | รัน benchmark รอบล่าสุด (เพิ่ม `--build` เพื่อ build ใหม่, `--json` เพื่อพิมพ์ JSON) |
| `npm run bench:eval -- --target=all` | เทียบผลล่าสุดกับ `benchmarks/baseline.json` |

### Flags สำคัญของ `npm run bench:eval`
- `--run`: สั่งรัน `run-benchmarks.mjs` สดก่อนประเมินผล (เพิ่ม `--build` ถ้าแก้เกี่ยวกับ bundle/chunking)
- `--with-verify`: รัน `npm run verify` (lint + typecheck + 71 unit test files + build) ก่อน ถ้าไม่ผ่านจะตัดสิน **`DISCARD`** ทันที
- `--target=<key>`: ระบุ metric เป้าหมาย เช่น `bundle.mainEntryGzipBytes`, `editorPerf.extractCompletionContextMs`, `aiEval.overallAccuracy` หรือ `all`
- `--require-keep`: คืน exit code `0` เฉพาะเมื่อ **`KEEP`**, `2` เมื่อ **`NEUTRAL`**, `1` เมื่อ **`DISCARD`** (เหมาะกับ loop อัตโนมัติ)
- `--record --hypothesis="..."`: บันทึกผลการทดลองลง `.agents/EXPERIMENTS.md` อัตโนมัติ

---

## 4. กฎตัดสิน `KEEP` / `DISCARD` / `NEUTRAL` และ Anti-Reward-Hacking

1. **Hard Quality Gate (`DISCARD` ทันที):** ถ้า `npm run verify` พัง หรือ `aiEval.overallAccuracy` ตกลงแม้แต่ 0.01% จะถูก **`DISCARD`** ทันที แม้ไฟล์จะเล็กลงหรือเร็วขึ้นก็ตาม
2. **Bundle Regression Guard (`DISCARD`):** ถ้า `mainEntry.rawBytes` หรือ `mainEntry.gzipBytes` หรือ `totalJsGzipBytes` โตขึ้น > 2% จะถูก **`DISCARD`**
3. **Perf Regression Guard (`DISCARD`):** ถ้าฟังก์ชันใดช้าลง > 15% **และ** > 0.5 ms จะถูก **`DISCARD`** (มี floor 0.5 ms กัน jitter ของฟังก์ชันที่เร็วระดับ sub-millisecond)
4. **เกณฑ์ `KEEP`:** เป้าหมายที่เลือกต้องดีขึ้นจริง:
   - Bundle: ลดลง `>= 2%`
   - Latency: เร็วขึ้น `>= 5%` **และ** `>= 0.2 ms`
   - AI Accuracy: เพิ่มขึ้น `>= +0.5 percentage points` (`+0.005`)
5. **ห้ามโกง Benchmark:** ห้ามลบเคสใน `benchmarks/datasets/ai-golden.json`, ห้ามลดขนาดเอกสารทดสอบใน `editor-perf.runner.ts`, และห้ามปิด `verify`

---

## 5. ตัวอย่างคำสั่งพร้อมใช้สำหรับสั่ง AI Agent

### ตัวอย่าง A: ลดขนาด Main Bundle (`3.23 MB` → `< 1.00 MB`)
```text
อ่าน AGENTS.md, .agents/MEMORY.md และ .agents/EXPERIMENTS.md
แล้วทำตาม .agents/workflows/autoresearch-optimizer.md
ตั้งเป้าหมาย --target=bundle.mainEntryGzipBytes
ทดลองไม่เกิน 3 รอบ (เช่น dynamic import สำหรับ pdfmake/fonts.data.ts หรือแยก chunk ใน vite.config.ts)
ทุกรอบต้องรัน `npm run bench:eval -- --run --build --with-verify --target=bundle.mainEntryGzipBytes --require-keep --record --hypothesis="..."`
ถ้าได้ KEEP ให้ commit, ถ้า DISCARD/NEUTRAL ให้ revert แล้วลองสมมติฐานใหม่
จบแล้วรัน `npm run test` (Playwright E2E) และสรุปผลเป็น Draft PR
```

### ตัวอย่าง B: เร่งความเร็ว Autocomplete Contextบนไฟล์ใหญ่
```text
ทำตาม .agents/workflows/autoresearch-optimizer.md
ตั้งเป้าหมาย --target=editorPerf.extractCompletionContextMs
แก้ปัญหา O(N) scan ของ `doc.textBetween(0, clampedPos, ...)` ใน src/lib/writingAutocomplete.ts
วัดผลด้วย `npm run bench:eval -- --run --with-verify --target=editorPerf.extractCompletionContextMs --require-keep --record --hypothesis="..."`
```

### ตัวอย่าง C: ตั้งรันข้ามคืน / เป็นรอบ
- ใช้ **`/goal`** เมื่อต้องการปล่อยให้ Agent ทดลองหลายสมมติฐานจนลด `index-*.js` ลงต่ำกว่าเป้าที่ต้องการ
- ใช้ **`/schedule`** เมื่อต้องการให้รันเช็ก regression และจูนจุดคอขวดทุกสัปดาห์คู่กับ System 1

---

## 6. ความสัมพันธ์ระหว่าง System 1 และ System 2

- **System 1** (`AGENTS.md`, `repo-health.mjs`, `verify`, `Playwright E2E`) = **Correctness & Maintainability Oracle** (ห้ามโค้ดพัง, ห้ามผิด theme, ห้ามซ้ำซ้อน)
- **System 2** (`benchmarks/`, `EXPERIMENTS.md`, `autoresearch-optimizer.md`) = **Performance & Accuracy Oracle** (เร็วขึ้นจริง, เบาลงจริง, แม่นขึ้นจริง)

ทั้งสองระบบทำงานซ้อนกัน: **การเปลี่ยนแปลงทุกชิ้นใน System 2 ต้องผ่าน System 1 (`npm run verify` + E2E) เสมอ** ก่อนจะถูก `KEEP` ครับ
