# STATUS: theo dõi công việc (TODO / IN PROGRESS / DONE)

> **AI mới vào dự án: đọc `CLAUDE.md` trước, rồi đọc file này.** File này cho biết dự án đang ở đâu và bước tiếp theo là gì.
> Chi tiết của từng mục nằm trong các file được trỏ tới. File này chỉ tóm tắt, không lặp lại nội dung.
>
> **Luật cập nhật:** mỗi khi bắt đầu, xong hoặc bị chặn ở một việc, phải sửa file này **trong cùng commit** với việc đó.
> Cập nhật lần cuối: **2026-12-09**. Đồng bộ ngân hàng: **S0, S1, S2 + Q39-Q41 (hỏi trùng khi ghi tay, thẻ tóm tắt Dashboard) code xong và đã lên staging** (2026-12-16); chờ thông báo thật + danh sách ví (đã gộp vào `overhaul`). S3 đối soát xong 2026-12-16. Sắp xếp ví bằng kéo thả xong trên staging 2026-12-18 (production cần migration `20261218100000`).

---

## 1. Tình hình hiện tại (đọc trong 1 phút)

- **Dự án:** Budger, web app quản lý tiền cá nhân (Next.js 16 + Supabase + Gemini). Hiện chỉ chủ dự án dùng. Mức rủi ro thấp.
  Ưu tiên số 1: **không bao giờ ghi sai số tiền**. Ưu tiên số 2: ghi chép phải nhanh.
- **Đang ở giai đoạn:** **Đại tu**. Đã xong M1, M2 (logic tiền trong DB) và **M3** (giao diện và AI gọi hàm DB). **M4** (siết đăng nhập) code xong, chờ người dùng chạy kịch bản thủ công T1-T9 (`docs/bugs/test-sessions.md`).
- **Dữ liệu production:** chỉ là dữ liệu test (Q18-Q20). Người dùng sẽ reset sau, **trước mắt để nguyên**. Không ghi gì lên production.
- **Thiết kế đã chốt:** `docs/ARCHITECTURE.md`, mục 1-5 ĐÃ CHỐT (riêng luồng 3 "đồng bộ ngân hàng" ở mục 4 thì chưa).
  **Không được tự đổi.**
- **Spec đã duyệt:** phần "Spec" trong `docs/product/features/` các file `transactions.md`, `dashboard-wallets.md`, `debts.md`, `auth-account.md`.
- **Kế hoạch:** `docs/history/roadmap.md`. Thứ tự: M1 → M2 → M3 → M4 → tìm bug (B1-B3) → triển khai, nghiệm thu.
- **Nhánh git:** `overhaul`. **Không** commit hay merge vào `main` (Vercel tự deploy `main`). Không push nếu chưa được yêu cầu.
- **Đồng bộ ngân hàng** (đang làm từ 2026-12-08, trước đây ngoài phạm vi). Code dở của nó đã được **cất ở nhánh `bank-sync-wip`** (commit `89f251d`,
  đã push lên GitHub ngày 2026-12-07). Có gì và cách lấy lại: `docs/reference/bank-sync-wip.md`. Working tree trên `overhaul` giờ sạch
  (còn `.claude/skills/`, `.vscode/`, `skills-lock.json` chưa track, là đồ của agent và editor, cứ để nguyên).

### Môi trường để chạy được
- **Staging (từ 2026-12-07):** agent chạy được E2E bằng `E2E_TARGET=staging npx playwright test` (`.env.staging`, không commit) và pgTAP bằng `npm run test:db:staging` (từ 2026-12-16).
- Agent chỉ chạy `npm test` (Vitest), `npm run lint`, `npm run build`. **Cấm chạy test cần Docker** (`test:db`, `test:e2e`, `supabase start`) từ 2026-11-16: làm máy hết RAM. Agent chỉ chạy `npm test`, `npm run lint`, `npm run build`. Cần kiểm DB/giao diện thì viết kịch bản test thủ công và nhờ người dùng chạy.
- Lint đang có **37 lỗi** (từ trước đại tu, giảm dần khi viết lại code). Luật: không được tăng thêm, file mới phải sạch (BACKLOG K3).
- **Cấm** dùng `--linked` với `test:db` hay `db reset`, vì sẽ chạm hoặc xóa production (`docs/reference/deployment.md`).

---

## 2. Bước tiếp theo

1. **Đã triển khai production** (2026-12-07). Người dùng dùng thử bản thật trên Vercel để nghiệm thu.
2. **Đồng bộ ngân hàng**: đã duyệt Q24-Q38, spec và luồng 3 ARCHITECTURE đã chốt. Làm theo roadmap mục "Đồng bộ ngân hàng" (S0 → S4) trên nhánh `bank-sync`.
3. Còn lại: bug mức Thấp (`docs/bugs/BUG-LIST.md`), BACKLOG R4/R7.

---

## 3. Đang chờ người dùng

| Việc | Chờ gì | Ảnh hưởng |
|---|---|---|
| Đồng bộ ngân hàng | Thông báo thật 3-7 ngày (MoMo tiền ra, HSBC, ZaloPay); danh sách ví + số dư cho staging | Chốt mẫu HSBC/MoMo/ZaloPay; dữ liệu staging của anh |

---

## 4. IN PROGRESS
| Việc | Ghi chú |
|---|---|
| Đồng bộ ngân hàng | S0-S3 code xong trên staging, đã gộp vào `overhaul`. Còn: chốt mẫu MoMo/HSBC/ZaloPay khi có thông báo thật; S4 production (chờ anh). Không còn bug mở của đồng bộ ngân hàng (2026-12-17) |

---

## 5. TODO

### M2: Logic tiền trong DB: **XONG** (xem mục DONE)

### M3: Nối giao diện và AI vào logic mới: **XONG** (xem mục DONE)

### M4: Siết đăng nhập: **CODE XONG** (chờ kiểm thủ công T7-T9; reviewer gộp vào B2)

### Sau đại tu (`.claude/rules/bug-hunt.md`)
- [x] B1: kiểm lại 30 mục: 25 đạt, 5 còn lỗi (BUG-021 Cao; BUG-022 đến 025 Thấp; BUG-003 đã có)
- [ ] B2: tìm bug mới theo checklist → ghi `docs/bugs/BUG-LIST.md` → báo cáo → commit
- [ ] B3: sửa bug (Cao → Trung bình → Thấp), mỗi bug có test và commit. Đã có sẵn: BUG-001 đến BUG-009

### Triển khai (cổng nghiệm thu, phải hỏi trước)
- [x] Sao lưu production (chỉ đọc, JSON từng bảng, ngoài repo: `E:\Projects\budger\backups\prod-2026-12-07\`)
- [x] `migration repair` baseline, chạy 4 migration (dữ liệu hiện có, không reset, theo Q18)
- [x] So số dư 22/22 ví: khớp tuyệt đối
- [x] Merge `overhaul` vào `main` (fast-forward), push, Vercel tự deploy
- [ ] Người dùng nghiệm thu trên bản thật

---

## 6. DONE
| Ngày | Việc | Commit |
|---|---|---|
| 2026-12-18 | DB chính chuyển sang `budger-staging` (Q43): sao lưu, xóa 1.095 tài khoản test, chuyển khóa MacroDroid sang tài khoản chính, E2E tự xóa tài khoản test. Chờ người dùng đổi Vercel + Auth URL rồi merge `main` | (commit này) |
| 2026-12-18 | Sắp xếp ví bằng kéo thả (cột `sort_order`, staging); BUG-042 (dev:staging tách thư mục build), BUG-043 (thẻ đồng bộ hiện lại sau Done). E2E 91 pass | (commit này) |
| 2026-12-16 | Đồng bộ ngân hàng S2: ghi tiền từ thông báo, chống trùng, khớp GD tự ghi, mẫu có sẵn, dev:staging. E2E 70/70 | (commit này) |
| 2026-12-09 | Đồng bộ ngân hàng S0 + S1: khóa đồng bộ, notify chỉ lưu, Bank Sync, staging. E2E 52/52 | (commit này) |
| 2026-12-07 | Nút "Show hidden" trên Dashboard: tạm hiện số dư ví ẩn (yêu cầu sau khi dùng production); bỏ công tắc "Mask Balance" trùng lặp. E2E 44/44 | `a109b41` + commit này |
| 2026-12-07 | **Triển khai production**: sao lưu, chạy 4 migration (baseline đánh dấu đã có), số dư 22/22 ví không đổi, merge `overhaul` vào `main` | (commit này) |
| 2026-12-07 | **Hết bug Cao và Trung bình**: BUG-001, 008, 009, 010, 015 đã sửa, BUG-007 đóng (người dùng duyệt). Migration `20261207130000` chạy trên staging. E2E 42/42 | `1458e96` |
| 2026-12-07 | **Sửa bug + 2 tính năng**: BUG-021 (Cao), 022-025, 027-028 đã sửa; hỏi lại giao dịch trên 5 triệu; nhắc cập nhật ví sinh lời (migration chạy trên staging, production chờ Q23). E2E 36/36 | (commit này) |
| 2026-12-07 | **Staging + E2E**: project Supabase staging, E2E chạy được không cần Docker (24/24 pass), test tái hiện BUG-021 (đỏ có chủ đích), tìm ra BUG-026 (`next dev` rò worker, nguyên nhân hết RAM) | (commit này) |
| 2026-12-07 | **B1 xong**: kiểm lại 30 mục cũ bằng pgTAP/Vitest đã có và đọc code; 5 bug mới (BUG-021 Cao: đổi tab làm form nhảy ví); pgTAP 007 (RLS 3 bảng còn lại) chờ người dùng chạy; kịch bản K1-K7. Đã push nhánh `bank-sync-wip` lên GitHub | (commit này) |
| 2026-11-16 | **M4 code xong**: proxy bảo vệ mọi route + kiểm hạn token, API AI trả 401, client gửi Bearer, quay lại đúng trang sau khi token hết hạn, chặn redirect ra ngoài. Luật mới: agent không chạy test cần Docker | (commit này) |
| 2026-11-16 | **M3 xong**: form giao dịch, form ví, màn Nợ, thẻ AI gọi hàm DB; còn nợ / Partially paid / Adjustment; AI `repayment_direction`, Q21, Q22; E2E luồng tiền + D8 + Q21; reviewer 11 mục (0 cao; sửa 6, còn BUG-015 đến BUG-020) | (commit này) |
| 2026-11-15 | **M2 xong**: migration logic tiền, hàm `save_transaction` / `delete_transaction` / `adjust_wallet_balance` / `create_wallet` / `plan_repayment`, 163 test pgTAP, diễn tập migration trên bản sao dữ liệu production (số dư không đổi), reviewer 13 mục (đã sửa mức cao và 4/5 mức trung bình; còn BUG-010 chờ chốt luật xóa ví) | `003f4fe` |
| 2026-11-15 | Người dùng trả lời Q18-Q22: dữ liệu production là dữ liệu test (sẽ reset sau, trước mắt để nguyên); duyệt Q21, Q22 | `44d151f` |
| 2026-11-15 | Intake Q12-Q17 xong. Cất code đồng bộ ngân hàng (Q12), kiểm dữ liệu production chỉ đọc (Q15), lưu câu mẫu AI (Q17). Phát sinh Q18-Q22 | `aa57764`, `89f251d` (nhánh `bank-sync-wip`) |
| 2026-11-15 | Q9: dump schema production (chỉ đọc), baseline khớp. Production chưa có cột `source`, chưa có gì của đồng bộ ngân hàng. M1 đóng | `16ad868` |
| 2026-11-15 | Tạo `.claude/STATUS.md` (file theo dõi này), CLAUDE.md trỏ tới nó | `85d76ec`, `b92e901` |
| 2026-11-15 | M1: DB local (Docker), migration baseline tạm và cột `source`, pgTAP 22 test (xác nhận lỗi D4), Vitest 9 test, Playwright 4 test có chặn production, reviewer đã chạy | `15755c8` |
| 2026-11-15 | Người dùng duyệt Q10 (chỉnh: được trả dư) và Q11 = A. ARCHITECTURE 2-5 chốt | `85d9bb3` |
| 2026-11-14 | Người dùng trả lời Q1-Q8 (Stack chốt, chọn A cho Q2-Q8). Đồng bộ ngân hàng đưa ra ngoài phạm vi. Viết spec, roadmap, hệ thống ghi bug, luật commit | `d6add23` |
| 2026-11-14 | Tái cấu trúc tài liệu: 6 doc cũ vào `docs/archive/`, tạo hệ thống docs mới và bộ quy tắc trong `.claude/` | `d6add23` |

---

## 7. Quyết định của người dùng cần nhớ (tóm tắt, nguồn đầy đủ: `docs/OPEN-QUESTIONS.md` mục "Đã trả lời")
- Sửa số dư ví thì tạo giao dịch `ADJUSTMENT`, không ghi đè (Q3).
- Trả nợ: lưu hướng tiền cố định, trả từng phần, atomic (Q4). Trả lớn hơn một khoản thì chia lần lượt vào các khoản cũ nhất (Q11). **Được trả dư** (Q10).
- DB chặn số dư âm cho ví thường. Giao dịch đồng bộ ngân hàng được miễn (Q5).
- Mọi API đều phải kiểm tra đăng nhập (Q2). Riêng phần của đồng bộ ngân hàng hoãn theo tính năng đó.
- Mọi thay đổi DB đều qua `supabase/migrations/` (Q7). Giao diện giữ tiếng Anh (Q8).
- Việc đụng tiền, DB, đăng nhập hay dữ liệu thật mà chưa có quyết định: phải hỏi trước (`.claude/rules/decisions-policy.md`).
