# System 3 Implementation Plan: Multimodal Autonomous UX & Visual Critique Loop

> **Status:** Planned (Not Yet Implemented)
> **Date:** 2026-11-25
> **Prerequisites (Verified Ready):**
> - **System 1 (Continuous AI Foundation):** `AGENTS.md`, `.agents/MEMORY.md`, `scripts/repo-health.mjs`, 5 playbooks, GitHub Actions CI (`npm run verify` passing 73/73 unit test files / 731 tests; `npm run test` passing 39/39 Playwright E2E tests).
> - **System 2 (Autoresearch Benchmark Loop):** `benchmarks/` (`bundle`, `editor-perf`, `ai-eval`), `benchmarks/baseline.json`, `benchmarks/evaluate.mjs`, `.agents/EXPERIMENTS.md`.

---

## 1. เป้าหมายและฐานงานวิจัย (Goals & Research Foundation)

**System 3** เติมเต็มมิติที่ System 1 และ System 2 ยังมองไม่เห็น — นั่นคือ **"ความลื่นไหล ความเป็นธรรมชาติ และประสบการณ์ใช้งานจริง (UX / Visual Polish / Intuitiveness)"** โดยให้ AI agent จำลองตัวเองเป็นผู้ใช้งานจริงผ่าน Playwright บนแอปจริง แล้วประเมินหน้าจอและ interaction trace เพื่อเสนอและแก้ไข UX friction แบบมีหลักฐาน Before/After

| แนวคิด / งานวิจัย (2025–2026) | สิ่งที่นำมาประยุกต์ใน `capyedit` |
| :--- | :--- |
| **AMUSER** *(ArXiv:2609.22971, Sep 2026)* | ให้ Multimodal Agent ดูภาพหน้าจอ *ระหว่างจำลอง user journey* (แม่นยำกว่าอ่าน DOM อย่างเดียวกว่า 2 เท่า: `NDCG@3 0.758 vs 0.359`) แล้วสังเคราะห์เป็นรายการปัญหา UX แบบจัดลำดับความสำคัญโดยไม่โยนภาพดิบเกินจำเป็นในขั้นสรุป |
| **AutoEval / `SeeAct-ATA` / `pinATA`** *(2025–2026)* | แยกจากการตรวจแค่ "ปุ่มกดได้ไหม" ไปตรวจ flow ต่อเนื่อง, state transitions, keyboard navigation, และ visual defects |
| **Semtag / Compact Snapshots** *(2026)* | ใช้ ARIA/accessibility tree snapshot แบบย่อ + bounding-box telemetry คู่กับ screenshot เพื่อลดขนาด input tokens ลง ~60–70% |
| **Anti-Distributional-Convergence Guardrails** | ป้องกันไม่ให้ AI แปลง UI ของ CapyEdit ให้กลายเป็นหน้าตา generic โดยบังคับใช้ **3 base themes** (`.theme-light`, `.theme-dark`, `.theme-green`) + **Dia tint tokens** ใน `src/index.css` และ `ux-audit/design-guardrails.md` |

**หลักวิศวกรรม (ตาม `AGENTS.md`):**
- **Zero new npm dependencies:** ใช้ `@playwright/test`, `e2e/tauri-mock.ts`, Node ESM, และ optional local Ollama Vision model หรือ Gemini VLM ผ่าน standard `fetch`

---

## 2. สถาปัตยกรรม Closed Loop ของ System 3

```text
  [ ux-audit/personas.json ] + [ ux-audit/design-guardrails.md ]
                               │
                               ▼ (1. จำลองการใช้งานข้าม Themes & Viewports)
                [ ux-audit/capture-journeys.spec.ts ]
                   (Playwright + e2e/tauri-mock.ts)
                               │
           ┌───────────────────┴───────────────────┐
           ▼                                       ▼
  [ Layer A: Deterministic Checks ]      [ Layer B: Multimodal VLM Critic ]
  (0 tokens — geometry, clipping,        (Optional — Nielsen's 10 Heuristics
   overflow, focus, console errors)       + CapyEdit Design Tokens rubric)
           └───────────────────┬───────────────────┘
                               ▼ (2. จัดอันดับ & บันทึกปัญหา UX)
              [ .agents/reports/ux-audit.json ] + [ .agents/UX_BACKLOG.md ]
                               │
                               ▼ (3. เลือกแก้ P0/P1 สูงสุด 1 ชิ้นต่อรอบ)
                [ .agents/workflows/ux-evolution.md ]
             (แก้โค้ด + Before/After PNG + เพิ่ม E2E regression test)
                               │
                               ▼ (4. ผ่านทุก Gate ก่อนเสมอ)
         [ npm run verify ] + [ npm run test ] + [ npm run bench:eval ]
                               │
                               ▼
                   [ Draft PR (Human Visual Review) ]
```

---

## 3. โครงสร้างไฟล์ที่วางแผนไว้ (ยังไม่ได้สร้างใน Repo)

| ไฟล์ที่วางแผน | หน้าที่ |
| :--- | :--- |
| `ux-audit/playwright.ux.config.ts` | Playwright config แยกสำหรับ UX journey capture (รองรับ Chromium บน `localhost:1420`, screenshot & trace output ไป `.agents/reports/ux/`) |
| `ux-audit/personas.json` | นิยาม **4 Personas** พร้อมขั้นตอน journey, viewport, และ theme ที่ต้องทดสอบ |
| `ux-audit/design-guardrails.md` | Design Spec ของ CapyEdit (Liquid Glass, Dia workspace tint, 3 base themes, typography scale, motion tokens, Skyrim Zen constraints) เพื่อกัน UI drift |
| `ux-audit/capture-journeys.spec.ts` | ตัวรัน journey ที่เก็บ **Layer A deterministic metrics** + **Before screenshots** + **compact accessibility snapshots** |
| `ux-audit/analyze-ux.mjs` | ตัวประเมิน Layer A (offline, 0 tokens) + Layer B (optional VLM critique ผ่าน `UX_VLM_PROVIDER=ollama\|gemini`) แล้วจัดอันดับลง `.agents/UX_BACKLOG.md` |
| `.agents/UX_BACKLOG.md` | รายการ UX issues ที่พบ เรียงตาม Severity (`P0`–`P3`), Persona, Theme, Screenshot path และสถานะ (`open` / `fixed` / `wontfix`) |
| `.agents/workflows/ux-evolution.md` | Playbook สำหรับให้ Agent หยิบ UX issue 1 รายการมาแก้ พร้อมภาพ Before/After + Playwright regression test + Draft PR |
| `docs/continuous-ai-system3.md` | คู่มือการใช้งาน System 3 (ไทย + อังกฤษ) |

### Scripts ที่วางแผนเพิ่มใน `package.json` (ในอนาคต)
- `"ux:check"`: รัน `capture-journeys.spec.ts` + Layer A deterministic checks (0 tokens, เร็ว ใช้ตรวจก่อน release หรือใน CI)
- `"ux:audit"`: รัน `ux:check` + สรุปคะแนนลง `.agents/reports/ux-audit.md` และอัปเดต `.agents/UX_BACKLOG.md`
- `"ux:audit:vlm"`: เปิด Layer B (`UX_VLM=1`) ส่ง screenshots + compact snapshots ให้ Vision model ประเมินตาม Nielsen's Heuristics + `design-guardrails.md`

---

## 4. รายละเอียด 4 Personas และ Matrix การทดสอบ

| Persona | Journey ที่จำลองบนแอปจริง | Theme & Viewport |
| :--- | :--- | :--- |
| **1. Thai Academic Writer** | พิมพ์ย่อหน้าไทย-อังกฤษ, เปิด AI Writing Assist, เรียก Grammar Review Panel & `GrammarFixPopover`, สลับ Visual ↔ Source mode (`Cmd+Shift+M`), เปิด Settings → PDF Preview | `.theme-light` (`1280×720`) |
| **2. Developer Dual-Mode Power User** | เปิดไฟล์ code/data (`SourceCodeEditor`) และ Markdown ที่มี fenced code block (`RawProseMirrorEditor`), เปิด Universal Search (`Cmd+Shift+F`), Find & Replace (`Cmd+F`), สลับโปรเจกต์ใน Sidebar | `.theme-dark` (`1280×720`) |
| **3. Keyboard-Only & Accessibility User** | นำทางผ่าน Toolbar, Slash Menu (`/` และ `Cmd+/`), Settings Modal, Shortcuts Help, Table Context Menu ด้วย `Tab` / `Arrow` / `Enter` / `Escape` ล้วน | `.theme-green` (`1280×720`) |
| **4. Compact Viewport & Presentation User** | ทดสอบจอเล็ก (`900×650`) พร้อม Sidebar + AI Chat Sidebar เปิดพร้อมกัน, ทริกเกอร์ Floating `AIEditToolbar`, และเปิด Presentation Mode (`Cmd+Shift+P`) | `.theme-light` (`900×650`) |

---

## 5. เกณฑ์ตรวจจับปัญหา 2 ชั้น (Two-Layer Critic)

### Layer A: Deterministic Geometry & Hygiene Checks (0 Token Cost)
รันทุกครั้งโดยไม่เสียค่า LLM API:
1. **Viewport Clipping & Overflow:** ตรวจ popover / modal / floating toolbar (`GrammarFixPopover`, `AIEditToolbar`, `SlashCommandMenu`, `TableContextMenu`, `UniversalSearch`) ว่าไม่มีขอบล้นออกนอก `window.innerWidth × window.innerHeight` และไม่เกิด horizontal scroll บน `body`
2. **Interactive Overlap / Pointer Interception:** ตรวจว่าปุ่มสำคัญ (Close, Insert, Save, Theme controls) ไม่ถูก element อื่นหรือ `[data-tauri-drag-region]` บังจนคลิกไม่ได้
3. **Focus & Escape Discipline:** หลังปิด modal (`Settings`, `ShortcutsHelp`, `UniversalSearch`) focus ต้องไม่หลุดค้างอยู่ใน element ที่ซ่อนอยู่ และ `Escape` ต้องปิด popover/modal ลำดับบนสุดได้เสมอ
4. **Target Size & Text Truncation:** ตรวจ button hitbox ที่เล็กเกินไป (`< 24×24 px`) หรือข้อความในปุ่มที่ถูกตัดจนอ่านไม่ออกโดยไม่มี `title`/`aria-label`
5. **Runtime Errors:** ต้องมี **0** `pageerror` และ **0** `console.error` ตลอดทุก journey

### Layer B: Multimodal VLM Visual Critique (Optional / Pre-Release)
เปิดเมื่อกำหนด `UX_VLM=1` (ใช้ **local Ollama vision model** เช่น `openbmb/minicpm-v4.6` / `gemma4` ที่มีอยู่ หรือ **Gemini API**):
- **Input Budget:** ส่งเฉพาะ keyframe screenshots (max 12 ภาพต่อ run) + compact JSON telemetry จาก Layer A + `ux-audit/design-guardrails.md`
- **Rubric:** ประเมินตาม *Nielsen's 10 Usability Heuristics* + *CapyEdit Design System Fidelity*:
  1. Visual Hierarchy & Spacing Balance
  2. Contrast & Readability (เฉพาะใน `.theme-dark`, `.theme-green`, และ Dia tint presets)
  3. Feedback & Affordance (hover, active states, loading/error states)
  4. Cognitive Load & Clutter
- **Structured Output:** คืนผลเป็น JSON array `{ id, severity, persona, componentGuess, heuristic, description, suggestedFix, confidence }` (ห้ามแก้ UI เองในขั้นวิเคราะห์ — ต้องบันทึกลง `.agents/UX_BACKLOG.md` ก่อน)

---

## 6. แผนการพัฒนาทีละเฟส (Phased Rollout)

### Phase 3A — Offline Deterministic UX Harness (`ux:check`)
1. สร้าง `ux-audit/playwright.ux.config.ts`, `ux-audit/personas.json`, `ux-audit/design-guardrails.md`
2. สร้าง `ux-audit/capture-journeys.spec.ts` เก็บ Layer A checks + screenshots สำหรับ 4 Personas
3. สร้าง `ux-audit/analyze-ux.mjs` โหมด Layer A (สร้าง `.agents/reports/ux-audit.md` และ `.agents/UX_BACKLOG.md`)
4. เพิ่ม `"ux:check"` และ `"ux:audit"` ใน `package.json` และเพิ่ม `.agents/reports/` rule (ignore PNG/traces ขนาดใหญ่แล้วโดย `.gitignore`)
5. ทดสอบรัน `npm run ux:check` บนทุก theme และ viewport

### Phase 3B — Multimodal VLM Critique Integration (`ux:audit:vlm`)
1. เพิ่ม adapter ใน `ux-audit/analyze-ux.mjs` สำหรับเรียก local Ollama Vision (`/api/chat` with `images`) หรือ Gemini API พร้อม token/image cap และ schema validation
2. เพิ่ม deduplication ก่อนเขียนลง `.agents/UX_BACKLOG.md` เพื่อไม่ให้รายงานปัญหาซ้ำกับรายการที่เคยแก้หรือถูกปฏิเสธ (`wontfix`)
3. ทดสอบกับ mock VLM response ใน self-test และรันจริงกับ local vision model 1 รอบ

### Phase 3C — Closed-Loop `ux-evolution.md` & Release Workflow
1. สร้าง `.agents/workflows/ux-evolution.md`:
   - เลือก UX issue สูงสุด **1 ชิ้น** จาก `.agents/UX_BACKLOG.md`
   - เก็บ Before screenshot → แก้โค้ดโดยยึด CSS variables ใน `src/index.css` + KISS/DRY → เก็บ After screenshot → เพิ่ม permanent Playwright test ลง `e2e/`
   - รัน `npm run verify && npm run test && npm run ux:check && npm run bench:eval -- --run --build --target=all`
   - เปิด **Draft PR** แนบภาพ Before/After ให้มนุษย์รีวิวภาพก่อน merge เสมอ
2. เขียนคู่มือ `docs/continuous-ai-system3.md` และเพิ่ม `.github/workflows/ux-audit.yml` แบบ `workflow_dispatch` (รันด้วย Layer A ก่อน release; แนบ artifacts 90 วัน)

---

## 7. Verification Plan & Guardrails (เมื่อถึงเวลาลงมือสร้าง)

1. **Non-Regression:** `npm run verify`, `npm run test` (Playwright E2E), และ `npm run bench:eval -- --run --build --target=all` ต้องผ่านทั้งหมด
2. **UX Harness Self-Check:** `npm run ux:check` ต้องรันครบ 4 Personas โดยไม่ crash และผลิต JSON + screenshots ใน `.agents/reports/ux/` ได้จริง
3. **Human-in-the-Loop Visual Gate:** ห้าม auto-merge การเปลี่ยนแปลง UI/UX ทุกกรณี; ทุก PR จาก System 3 ต้องเป็น **Draft PR** ที่มีภาพ Before/After และบันทึกเหตุผลหากผู้ใช้สั่ง `wontfix` ลง `.agents/MEMORY.md` เพื่อไม่ให้ agent เสนอแก้ซ้ำ
4. **Cost & Privacy Guardrail:** ค่าเริ่มต้น (`npm run ux:check`) ต้องใช้ **0 tokens** และรองรับการรัน Vision critic แบบ **100% local** ผ่าน Ollama ได้โดยไม่ส่ง screenshot ออกนอกเครื่องเมื่อไม่ต้องการ
