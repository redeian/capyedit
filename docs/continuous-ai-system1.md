# คู่มือการใช้งาน System 1: Continuous AI & Agentic Maintenance

เอกสารนี้อธิบายวิธีใช้งาน ดูแลรักษา และสั่งงาน **System 1** ของ `capyedit` — ระบบบำรุงรักษา codebase อัตโนมัติที่ช่วยให้ AI agent อ่านสุขภาพของโปรเจกต์ ทำงานทีละชิ้นอย่างมีวินัย และตรวจสอบคุณภาพด้วย Verification Gate ก่อนเสนอเป็น Draft PR เสมอ

---

## 1. ภาพรวมสถาปัตยกรรม (System 1 Architecture)

```text
  [ .agents/MEMORY.md ] ──(1. อ่านความจำ & กฎ)──▶ [ AGENTS.md ]
           ▲                                           │
           │ (5. บันทึกผลลัพธ์)                         │ (2. สแกนสุขภาพ repo)
           │                                           ▼
  [ Draft PR / Human Review ] ◀──(4. ผ่าน verify + E2E)── [ scripts/repo-health.mjs ]
                                                       │
                                                       ▼ (3. เลือก 1 Playbook)
                                            [ .agents/workflows/*.md ]
```

| องค์ประกอบ | ที่อยู่ไฟล์ | หน้าที่หลัก |
| :--- | :--- | :--- |
| **Agent Contract** | `AGENTS.md` | กฎสถาปัตยกรรม, Design System (3 themes + Dia tint), หลัก KISS / DRY / Shared Components / Dependency Management และกฎความปลอดภัย |
| **Persistent Memory** | `.agents/MEMORY.md` | ความจำข้าม session เก็บ Baseline Snapshot, Hotspots, บทเรียน/Pattern ที่ห้ามทำซ้ำ และ Maintenance Run Log |
| **Repo Health Scanner** | `scripts/repo-health.mjs` | สแกนหาไฟล์ใหญ่เกินเกณฑ์ (`>= 500` LOC), โมดูลที่ขาด unit test, ขนาด bundle, doc drift และ dependency ที่ไม่ได้ import |
| **Maintenance Playbooks** | `.agents/workflows/*.md` | คู่มือขั้นตอนการทำงานเฉพาะทาง 5 แบบ (จำกัดขอบเขต 1 งานต่อ 1 รอบ) |
| **GitHub Actions CI** | `.github/workflows/ci.yml` | ด่านตรวจอัตโนมัติบนทุก `push` และ `pull_request` เข้า `main` (`verify` + Playwright E2E) |
| **Weekly Health Action** | `.github/workflows/continuous-health.yml` | รันสแกนสุขภาพ repo ทุกวันจันทร์ 02:00 UTC และแนบรายงานไว้ใน Step Summary + Artifact |

---

## 2. คำสั่งหลักที่ใช้ประจำ

| คำสั่ง | หน้าที่ | ใช้เมื่อไหร่ |
| :--- | :--- | :--- |
| `npm run health` | พิมพ์รายงานสุขภาพ repo แบบ Markdown ออกหน้าจอ | ใช้ดูภาพรวมจุดที่ควรปรับปรุงก่อนเริ่มงาน |
| `npm run health -- --json` | พิมพ์ผลสแกนเป็น JSON สำหรับให้ AI agent อ่าน | ให้ agent รันตอนเริ่มงานเพื่อเลือก target |
| `npm run health -- --write` | บันทึกรายงานลง `.agents/reports/health-report.md` (gitignored) | ใช้เก็บ snapshot ไว้ดูย้อนหลังในเครื่อง |
| `npm run lint` | รัน `oxlint --deny-warnings src` | เช็ก lint (ห้ามมีแม้แต่ warning) |
| `npm run typecheck` | รัน `tsc -b` (ห้ามใส่ `--noEmit` เพราะ tsconfig ตั้งไว้แล้ว) | เช็ก TypeScript ทั้ง `app` และ `node` |
| `npm run verify` | รัน `lint` → `typecheck` → `test:unit` (Vitest) → `build` | **ด่านบังคับก่อนปิดงานทุกครั้ง** |
| `npm run test` | รัน Playwright E2E บน Chromium (`localhost:1420` + `tauri-mock.ts`) | เมื่อแก้ UI, editor, shortcuts, themes, หรือ `e2e/` |

---

## 3. Playbooks ทั้ง 5 ตัว (`.agents/workflows/`)

แต่ละ playbook ถูกออกแบบให้ทำงาน **ทีละ 1 เป้าหมายเล็กๆ** เพื่อไม่ให้ diff บานและรีวิวง่าย:

| Playbook | ไฟล์ | จุดประสงค์ |
| :--- | :--- | :--- |
| **Structural Simplifier** | `.agents/workflows/structural-simplifier.md` | ย่อยไฟล์ยักษ์ (`>= 800` LOC) และลดโค้ดซ้ำซ้อน (DRY) โดยแยก helper ไป `src/lib/`, hook ไป `src/hooks/` หรือ shared component ใน `src/components/` |
| **Test Coverage Expander** | `.agents/workflows/test-coverage-expander.md` | เพิ่ม Vitest unit/integration test ให้โมดูลใน `untestedModules` หรือ branch ที่ขาด coverage |
| **Doc & PRD Sync** | `.agents/workflows/doc-and-prd-sync.md` | อัปเดต `PRD.md` และ `CHANGELOG.md` ให้ตรงกับโค้ดและ `git log` จริง (ห้ามเขียนฟีเจอร์ที่ยังไม่มี) |
| **Dependency Hygiene** | `.agents/workflows/dependency-hygiene.md` | ตรวจ unused dependency, แปลง heavy library เป็น dynamic `import()`, หรืออัปเกรด dependency แบบแยก PR |
| **CI Doctor** | `.agents/workflows/ci-doctor.md` | ไล่หา root cause และแก้เมื่อ `npm run verify` หรือ Playwright E2E พัง โดยห้ามแก้ test เพื่อหลบปัญหา |

---

## 4. วิธีสั่งรันจริง (Manual, `/schedule`, และ `/goal`)

### แบบที่ 1: สั่งรันทีละรอบ (Manual Agent Run)
ส่งคำสั่งลักษณะนี้ให้ AI agent ในโปรเจกต์:

```text
อ่าน AGENTS.md และ .agents/MEMORY.md แล้วรัน `npm run health -- --json`
จากนั้นทำตาม playbook `.agents/workflows/structural-simplifier.md` 1 รอบบน branch แยก
รัน `npm run verify` และ `npm run test` ให้ผ่าน แล้วอัปเดต .agents/MEMORY.md
```

หรือถ้าต้องการเจาะจงเรื่อง test / docs / deps:
- **เพิ่ม test:** `ทำตาม .agents/workflows/test-coverage-expander.md กับโมดูลที่ยังไม่มี test 1 ไฟล์`
- **ซิงค์เอกสาร:** `ทำตาม .agents/workflows/doc-and-prd-sync.md เพื่ออัปเดต PRD.md และ CHANGELOG.md ให้ตรงกับ HEAD`
- **ตรวจ package:** `ทำตาม .agents/workflows/dependency-hygiene.md ตรวจสอบ unused dependencies และ heavy eager imports`

### แบบที่ 2: ตั้งเวลาอัตโนมัติในเครื่องด้วย `/schedule`
พิมพ์ `/schedule` ในแชต แล้วตั้งให้รันสัปดาห์ละครั้ง (เช่น ทุกเช้าวันจันทร์):
- ให้ agent อ่าน `AGENTS.md`, `.agents/MEMORY.md`, รัน `npm run health -- --json`
- เลือก `prioritizedActions[0]` หรือ playbook ที่กำหนดไว้ ทำแค่ **1 scoped task** บน branch ใหม่
- รัน `npm run verify` + `npm run test` แล้วสรุปรายงานหรือเปิด Draft PR รอคุณตรวจ

### แบบที่ 3: รันยาวเก็บกวาดหลายรอบด้วย `/goal`
ใช้ `/goal` เมื่ออยากให้ agent ทยอยไล่ทำตามรายการเป้าหมาย (เช่น "เพิ่ม unit test ให้ครบทุกโมดูลใน `untestedModules` ทีละไฟล์ โดยรัน `npm run verify` หลังแก้ทุกไฟล์ และบันทึกลง `.agents/MEMORY.md`")

---

## 5. กฎเหล็กและหลักวิศวกรรม (Guardrails)

1. **KISS & YAGNI:** แก้ปัญหาด้วยวิธีที่อ่านง่ายและตรงไปตรงมาที่สุด ไม่สร้าง wrapper หรือ abstraction เผื่ออนาคตโดยไม่มีจุดใช้จริง
2. **DRY + Shared Components First:** ถ้าพบโค้ดหรือ UI ซ้ำ 2–3+ จุด ให้แยก logic ไป `src/lib/` / `src/hooks/` หรือตรวจ `src/components/` เพื่อ reuse/แยก shared component ที่ใช้ CSS tokens จาก `src/index.css`
3. **Dependency Discipline:** ไม่เพิ่ม npm/Cargo dependency ใหม่ถ้า standard API หรือ package เดิมทำได้ ใช้ dynamic `import()` กับ library หนัก (`mermaid`, `pdfmake`, `docx`, `pptxgenjs`, `highlight.js`)
4. **One Scoped Task & Draft PR Only:** 1 รอบแก้ได้แค่ 1 เรื่อง ห้าม push ตรงเข้า `main` หรือ auto-merge
5. **Never Weaken the Oracle:** ห้ามลบ/ผ่อนปรน assertion, ห้าม skip test, ห้ามปิด lint rule เพื่อให้ `verify` ผ่าน
6. **Exclude Generated Data Assets:** ไม่นำ `src/lib/fonts.data.ts` (ไฟล์ฟอนต์ไทยฝังสำหรับ PDF) มาหั่นเป็นไฟล์ย่อยตามเกณฑ์ LOC

---

## 6. การดูแล `.agents/MEMORY.md`

- **ก่อนเริ่มงาน:** Agent ต้องอ่าน `.agents/MEMORY.md` เพื่อไม่ทำซ้ำกับงานที่เพิ่งทำไปหรือ pattern ที่เคยถูกปฏิเสธ
- **หลังจบงาน:** Agent ต้องเพิ่ม 1 แถวในตาราง **Maintenance Run Log** ระบุวันที่, workflow, เป้าหมาย, ผลตรวจ, branch/PR และบทเรียนที่ได้
- **บทบาทของเจ้าของโปรเจกต์:** ถ้าคุณ reject แนวทางแก้ของ agent ใน PR ไหน แนะนำให้เพิ่ม 1 บรรทัดลงหมวด **Lessons & Rejected Patterns** เพื่อให้ agent รุ่นถัดไปไม่ทำผิดซ้ำอีก
