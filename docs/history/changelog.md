# Changelog: lịch sử phát triển

> Ghi theo thứ tự thời gian, mới nhất ở trên cùng. Báo cáo mốc của đợt đại tu sẽ được thêm vào đây
> (mẫu ở `.claude/rules/spec-workflow.md` mục 5).
> Bản gốc của các tài liệu cũ nằm ở `docs/archive/`.

---

## 2026-12-18: Sắp xếp ví bằng kéo thả (staging) + sửa 2 lỗi

**Đã làm** (anh duyệt thêm cột `sort_order`)
- Dashboard có nút **Reorder**: kéo thả ví để đổi thứ tự (điện thoại: giữ rồi kéo), bấm **Done** để thoát. Thứ tự lưu vào DB,
  dùng ở mọi nơi hiện ví (Dashboard, chọn ví khi ghi chép, Bank Sync). Không đụng số dư.
- BUG-042: app `dev:staging` báo AI "không hiểu" khi agent đang build test, vì dùng chung thư mục build. Đã tách thư mục.
- BUG-043: thẻ đồng bộ hiện lại sau khi bấm Done nếu vừa đổi danh mục. Đã sửa.

**Test**: Vitest 114/114, E2E staging 91 pass (1 bỏ qua: kéo chuột chỉ chạy trên PC), pgTAP 12/12 file (thêm 012). Lint 37. Build xanh.

**Rủi ro**: kéo bằng ngón tay trên điện thoại thật chưa kiểm tự động được (Playwright không giả lập "giữ rồi kéo"); anh thử giúp.
Production cần chạy migration `20261218100000` trước khi merge `main` (cùng checklist S4).

---

## 2026-12-17: Đồng bộ ngân hàng, sửa hết bug còn lại (BUG-037, 039, 041) + 2 khe "đọc rồi ghi", trên staging

**Đã làm** (anh duyệt sửa DB: "sửa hết lỗi", Q42)
- **BUG-037:** mỗi tài khoản tối đa 60 thông báo/phút; vượt thì từ chối, không lưu (chặn ghi rác khi lộ khóa).
- **BUG-039:** sửa số tiền/ví/loại của dòng đã khớp ngân hàng thì tự bỏ nhãn Bank ✓.
- **BUG-041:** ghi tay đúng lúc ngân hàng ghi cùng khoản: sau khi lưu app kiểm lại, hỏi "bỏ dòng của tôi, giữ dòng ngân hàng" hay giữ cả hai.
  Dòng của anh đã được thông báo khác khớp vào thì không xóa.
- Đổi danh mục (thẻ Dashboard) và "cập nhật dòng ngân hàng" (Q39) qua hàm DB mới chỉ đổi danh mục/mô tả/ghi chú: không thể đưa số tiền về số cũ.
- Sửa số dư ví gửi kèm số dư đang thấy; số dư vừa đổi thì DB từ chối.

**Test**: Vitest, E2E staging, pgTAP 11/11 file (thêm 011): xem commit. Lint 37. Build xanh.

**Reviewer**: 0 Cao. Đã sửa #1 (xóa nhầm dòng đã được khớp), #2 (ghi duyệt, cập nhật ARCHITECTURE/database/spec), #8 (chỉ mục trùng).
Chấp nhận: #3 (xóa rồi cập nhật là 2 lệnh; lỗi giữa chừng chỉ mất mô tả, tiền vẫn đúng), #6 (thông báo gốc vẫn `matched` sau khi bỏ nhãn,
chỉ ảnh hưởng hiển thị), #7 (thông báo vượt giới hạn bị mất, ghi trong spec). #4 đưa vào checklist S4.

---

## 2026-12-16: Đồng bộ ngân hàng, mốc S3 (đối soát số dư, ví âm) + BUG-040, trên staging; gộp vào `overhaul`

**Đã làm**
- Thẻ đồng bộ đầu Dashboard giờ còn **cảnh báo lệch số dư**: "VCB: Budger shows 80,000, the bank says 75,000". Nút **Fix** mở form
  sửa ví với số dư ngân hàng điền sẵn; anh tự bấm Lưu (không tự sửa, Q33). Thẻ tín dụng nói theo dư nợ.
  Chỉ so khi chưa có giao dịch nào sau thông báo đó, nên anh ghi bù khoản thiếu thì cảnh báo tự hết, không gợi ý sai.
- **Cảnh báo ví thường bị âm** do đồng bộ ghi tiền. Ví ẩn thì che số tiền.
- Form sửa ví: nếu số dư vừa đổi trong lúc form mở (ngân hàng ghi thêm) thì không lưu, báo mở lại.
- **BUG-040**: "Process waiting" chạy theo đợt 20 giây, tự gọi tiếp, không còn nguy cơ quá giờ chạy.
- Tự kiểm giao diện bằng ảnh chụp: thẻ đồng bộ và hộp hỏi Q39 ở mobile 390px, light/dark: hiển thị ổn.
- Gộp nhánh `bank-sync` vào `overhaul` (chưa đụng `main`/production).

**Test**: Vitest 116/116. E2E staging 84/84 (thêm N8, ví âm, ghi bù khoản thiếu, thẻ tín dụng, BUG-040). pgTAP 10/10. Lint 37. Build xanh.

**Reviewer**: 1 Cao (nút Fix gợi ý sai sau khi anh ghi bù khoản thiếu) đã sửa bằng cách so lúc hiển thị. Đã sửa: 2 Trung bình (ghi đè
số dư vừa đổi; thẻ tín dụng thiếu test, dễ đọc nhầm dấu), 5 Thấp (con trỏ xử lý lại không tiến, sai độ chính xác, ví ít giao dịch bị
bỏ sót, lộ số ví ẩn, câu mâu thuẫn trong CLAUDE.md). Chấp nhận: cảnh báo ví âm có thể bắt nhầm số âm cũ (DECISIONS).

**Còn lại**: BUG-037 (giới hạn số lần gửi), BUG-039 (nhãn Bank ✓ khi sửa dòng), BUG-041: đều Thấp, đều cần sửa DB/hạ tầng nên chờ anh.

---

## 2026-12-16: Đồng bộ ngân hàng, Q39-Q41 (hỏi trùng khi ghi tay, thẻ tóm tắt Dashboard), trên staging

**Đã làm**
- **Hỏi trùng khi ghi tay (Q39):** lưu một khoản thu/chi mới (form hoặc chat AI) mà ngân hàng đã ghi khoản cùng ví, cùng số tiền
  trong ±2 giờ thì app hỏi: *cập nhật dòng ngân hàng* (không cộng/trừ thêm tiền, chỉ lấy mô tả, danh mục, ghi chú anh vừa nhập) hay
  *ghi mới*. Mua 2 khoản giống hệt thì lần thứ hai được hỏi về dòng ngân hàng còn lại.
- **Thẻ tóm tắt trên Dashboard (Q40, Q41):** "Ngân hàng đã ghi N khoản" kèm danh sách, chọn danh mục ngay tại chỗ, số khoản ngân hàng
  xác nhận khoản anh đã tự ghi, số thông báo chưa đọc được. Bấm Done thì không hiện lại, kể cả trên máy khác. Nút chuông có số đếm.
- **Agent tự chạy pgTAP trên staging** (`npm run test:db:staging`, không cần Docker). Mỗi file chạy rồi hoàn tác, chặn nếu không phải staging.

**Test**: Vitest 112/112. E2E staging 74/74 (thêm Q39 và Q40/Q41 trên mobile + desktop). pgTAP **10/10 file** trên staging (lần
đầu chạy 008, 009; sửa 008 đếm theo user thay vì cả bảng). Lint 37 lỗi (không tăng). Build xanh.

**Reviewer**: 0 Cao. Đã sửa 2 Trung bình: đổi danh mục từ dữ liệu cũ có thể đưa số tiền về giá trị cũ (nay đọc lại dòng ngay trước khi
lưu); 2 khoản giống hệt bị hỏi lại đúng dòng vừa gộp. Đã sửa 4 Thấp: đánh dấu đã xem cả khi lưu lỗi, số trên chuông lệch thẻ và không
tự cập nhật, chờ mạng không giới hạn (nay tối đa 3 giây), script pgTAP chặn file có commit. Còn BUG-041 (Thấp).

**Quyết định mới**: DECISIONS 2026-12-16 (pgTAP qua script Node, hỏi trùng không cần hàm DB mới, đổi danh mục qua save_transaction).

**Chờ anh**: thông báo thật (MoMo tiền ra, HSBC, ZaloPay); danh sách ví + số dư.

**Rủi ro**: BUG-041 (ghi tay đúng lúc thông báo tới, dưới 1 giây). Đổi danh mục vẫn có khe rất nhỏ giữa lúc đọc lại và lúc lưu;
hàm DB "chỉ đổi danh mục" sẽ đóng hẳn nhưng cần sửa DB, để sau nếu cần.

---

## 2026-12-16: Đồng bộ ngân hàng, mốc S2 (ghi tiền từ thông báo), trên staging

**Đã làm**
- Thông báo khớp mẫu thì **tự ghi giao dịch** (Q24) qua một hàm DB duy nhất. Hàm này:
  - **chống trùng**: cùng mã GD, hoặc cùng nguyên văn trong 10 phút (24 giờ nếu thông báo có số dư);
  - **khớp giao dịch anh tự ghi** trước đó (±2 giờ, cùng ví, cùng chiều, cùng số tiền, kể cả chuyển ví 2 phía) thay vì ghi thêm;
  - ghi lại độ lệch giữa số dư Budger và số dư ngân hàng báo (để S3 cảnh báo).
- Không khớp mẫu, mẫu chưa gắn ví, hoặc số tiền đọc không chắc chắn: **không ghi tiền**, thông báo nằm ở danh sách để anh xử lý.
- Màn Bank Sync có phần **mẫu bóc tách**: 5 mẫu có sẵn (VCB chi/thu theo thông báo thật; HSBC, MoMo theo ảnh), xem trước kết quả
  trên một thông báo, tạo mẫu từ một thông báo, nút "Process waiting", "Ignore". Lịch sử giao dịch có nhãn **Bank ✓**.
- `npm run dev:staging`: chạy app trên máy nối vào staging (http://localhost:3001).

**Test**: Vitest 106/106. E2E staging 70/70 (gồm N3, N4 gửi đồng thời, N5, chuyển ví 2 phía, N6, N9, BUG-033, giao diện,
xử lý lại thông báo cũ). Lint 37 lỗi (không tăng). pgTAP `009_bank_sync_s2.sql` **chờ anh chạy** (cùng 008).

**Reviewer**: 0 Cao. Đã sửa: trùng khi đổi mẫu có/không `{ref}` (#1), độ lệch số dư tính sai khi xử lý lại (#2), lỗi xử lý bị
im lặng, nay trả 500 đúng spec (#3), đọc số mơ hồ như "20.5" (#6), số quá lớn (#7), lọc "invalid_" (#5). Còn: BUG-039, 040
(Thấp). **Câu hỏi mới Q39** (ghi tay sau khi ngân hàng đã báo thì bị trừ 2 lần).

**Quyết định mới**: DECISIONS 2026-12-15/16 (khớp theo ảnh hưởng lên ví, thời điểm giao dịch = lúc nhận, `pending` cũ chỉ xử lý
khi anh bấm, dev:staging).

**Chờ anh**: Q39; thông báo thật 3-7 ngày (MoMo tiền ra, HSBC, ZaloPay); danh sách ví + số dư để tạo trên staging; pgTAP 008, 009.

**Rủi ro**: mẫu HSBC/MoMo chưa kiểm trên thông báo thật. Ghi tay sau khi ngân hàng báo vẫn bị trừ 2 lần cho tới khi có Q39.

---

## 2026-12-09: Đồng bộ ngân hàng, mốc S0 + S1 (nhận và lưu thông báo)

**Đã làm**
- S0: lấy code thử nghiệm cũ về nhánh `bank-sync`, gộp 3 migration thành 1, bỏ parser viết cứng (Q34), logic mẫu còn một bản và
  test bằng Vitest. Bỏ hẳn API/server action cũ dùng quyền hệ thống mà không kiểm đăng nhập (D1).
- S1: mỗi tài khoản có **khóa đồng bộ** riêng (tạo ở màn **Bank Sync**, vào bằng nút chuông trên Header; khóa chỉ hiện một lần,
  DB chỉ giữ mã băm). Edge function `notify` kiểm khóa rồi **chỉ lưu** thông báo (chưa ghi tiền). Thông báo, mẫu và khóa đều
  tách theo tài khoản (RLS). Body hỏng vẫn được lưu nguyên văn để không mất. Đã chạy migration và deploy `notify` trên **staging**.
  Hướng dẫn cài điện thoại: `reference/macrodroid-setup.md`.

**Test**: Vitest 70/70. E2E trên staging 52/52 (gồm 8 test mới: tạo khóa, nhận thông báo, khóa sai bị từ chối, body hỏng,
tài khoản khác không thấy). Lint 37 lỗi (không tăng). pgTAP `008_bank_sync_s1.sql` **chờ anh chạy**.

**Reviewer**: 0 mức Cao. 3 mức Trung bình (đọc số "…,00", xóa thông báo đã ghi tiền, body hỏng bị xử lý lại) chỉ gây lỗi khi S2
bật ghi tiền, nên ghi thành BUG-032 đến 034 và là điều kiện bắt buộc của S2. 5 mức Thấp: BUG-035 đến 038; sửa tài liệu ngay.

**Quyết định mới**: DECISIONS 2026-12-08/09 (nhánh, `--project-ref` cho staging, form + JSON, nút chuông, import npm).

**Chờ anh**: tài khoản + khóa trên staging để cài MacroDroid; chạy pgTAP 008.

**Rủi ro**: tên nút và Magic text trong MacroDroid mình chưa kiểm trên máy thật. Điện thoại Oppo/Realme có thể tắt MacroDroid
chạy nền, làm sót thông báo.

---

## 2026-12-07: Nút tạm hiện số dư ví ẩn

- Anh dùng bản production và thấy phải bấm vào từng ví ẩn mới xem được số dư. Giờ Dashboard có nút **"Show hidden"** cạnh
  tiêu đề danh sách ví: bấm thì mọi ví ẩn và ví che số dư hiện số dư thật, bấm lại ("Hide balances") thì che lại.
- Chỉ đổi cách hiển thị: không đổi cài đặt của ví, tổng tài sản không đổi, tải lại trang là che lại.
- Test: Vitest 43/43, E2E 44/44 trên staging (thêm 1 kịch bản x 2 cỡ màn hình), lint không tăng (37), build pass.
- Bỏ công tắc **"Mask Balance"** trong form ví vì trùng chức năng: chỉ còn **"Hide Wallet"** (che số dư và không tính vào tổng tài sản).
  Production không có ví nào đang dùng "Mask Balance" nên không ví nào đổi trạng thái.
- Không đổi DB, không cần migration.

## 2026-12-07: Triển khai production (đóng giai đoạn sửa bug)

- **Sao lưu**: tải toàn bộ dữ liệu production về máy (chỉ đọc): 22 ví, 103 giao dịch, 61 danh mục, 15 đối tác, 74 tin chat.
  Lưu ở `E:\Projects\budger\backups\prod-2026-12-07\` (ngoài repo, không commit).
- **Migration**: đánh dấu baseline là đã có (production vốn có schema đó), rồi chạy 4 migration: cột nguồn giao dịch,
  logic tiền trong DB, ví sinh lời, luật xóa ví và lưu chống trùng. Chạy trên dữ liệu hiện có, không reset (Q18).
- **Kiểm tra**: số dư 22/22 ví trước và sau migration **khớp tuyệt đối**.
- **Code**: merge `overhaul` vào `main` (fast-forward), Vercel tự deploy.
- **Còn lại**: anh dùng thử bản thật để nghiệm thu. Bug mức Thấp còn mở xem `docs/bugs/BUG-LIST.md`.
- Ghi chú: project production từng bị Supabase tạm dừng (gói miễn phí, lâu không dùng); anh đã bật lại.

## 2026-12-07: Báo cáo chốt giai đoạn tìm và sửa bug (B1-B3)

**Đã làm gì**
- Kiểm lại 30 bug và yêu cầu cũ: 25 đạt, 5 còn lỗi đã ghi thành bug mới (B1).
- Có môi trường **staging** riêng (project Supabase thứ hai): agent chạy được test giao diện trên trình duyệt thật mà không cần Docker,
  với 2 lớp chặn để không bao giờ chạm production. Tìm ra nguyên nhân hết RAM trước đây: `npm run dev` để lại hàng trăm process (BUG-026).
- Sửa **toàn bộ bug mức Cao và Trung bình**:
  - BUG-021 (Cao): quay lại tab làm form giao dịch nhảy ví.
  - AI không còn đoán âm thầm: ví đoán thì ghi "(guessed)" và đổi được ngay trên thẻ; loại giao dịch lạ thì khóa Lưu; danh mục lạ thì để trống.
  - Không xóa được ví hoặc đối tác đã có giao dịch (gợi ý ẩn ví).
  - Mạng chập chờn rồi bấm Lưu lại không còn ghi 2 lần.
  - Thêm các bug nhỏ: lịch sử chat, gợi ý icon, ô chọn, form tạo ví.
- Theo yêu cầu của anh: câu báo lỗi AI dễ hiểu; thẻ AI theo Light/Dark; **hỏi lại giao dịch trên 5 triệu** (trừ chuyển ví và điều chỉnh);
  **nhắc cập nhật số dư ví sinh lời** sau 30 ngày.

**Kết quả test**
- Vitest 43/43. E2E 42/42 trên staging (21 kịch bản x 2 cỡ màn hình: 390px và 1440px). Build pass. Lint 37 lỗi (có từ trước, không tăng).
- Chưa chạy: pgTAP trên staging (lệnh bị chặn trên máy agent). Lần chạy pgTAP gần nhất 163/163 (2026-11-16); file 007 (phân quyền 3 bảng) chưa chạy.

**Phát hiện của reviewer** (2 lượt, 0 mức cao)
- Lượt 1: 1 trung bình (sửa ví lỗi nếu code lên trước migration) đã sửa; 5 thấp, sửa 4, 1 vào BACKLOG.
- Lượt 2: 2 trung bình (mã chống trùng có thể nuốt khoản giống hệt, hoặc vẫn trùng khi lỗi 502) đã sửa; 4 thấp: 1 sửa tài liệu, 3 ghi BUG-029, 030, 031.

**Quyết định mới**: xem `docs/DECISIONS.md` các dòng 2026-12-07 (staging, cách sửa BUG-021 và BUG-015, luật xóa ví).

**Câu hỏi mở**: không còn. Q23 đã chốt: migration chạy lên production cùng đợt triển khai.

**Rủi ro còn lại**
- Production **chưa có** 3 migration của đại tu và 2 migration mới (`20261207120000`, `20261207130000`). Phải chạy **trước** khi merge vào `main`,
  nếu không app mới sẽ không lưu được giao dịch. Đã ghi trong checklist triển khai (`.claude/STATUS.md`).
- Bug mức Thấp còn mở (xem `docs/bugs/BUG-LIST.md`), không ảnh hưởng số tiền khi dùng một thiết bị.
- `npm run dev` vẫn có thể để lại process thừa (BUG-026); E2E đã tránh bằng bản build.

## 2026-11-16: Báo cáo mốc M4 (siết đăng nhập)

**Đã làm**
- Mọi trang (trừ trang chủ và trang đăng nhập) đều yêu cầu đăng nhập, kể cả trang mới thêm sau này. Proxy kiểm hạn của token ngay tại chỗ, không làm chậm chuyển trang.
- Hai API gọi AI (`/api/chat`, `/api/suggest-icon`) từ chối người chưa đăng nhập (401), nên người ngoài không xài được quota Gemini.
- Quay lại app sau hơn 1 giờ (token hết hạn nhưng phiên vẫn còn) thì tự về đúng trang đang mở, không bị bắt đăng nhập lại.
- Link đăng nhập không thể bị lợi dụng để chuyển sang trang ngoài.

**Kết quả test**
- Vitest 34/34 (có test cho kiểm hạn token và đường dẫn redirect). Build pass, lint 37 lỗi.
- Đã viết 6 test Playwright A1-A5 (`e2e/auth.spec.ts`) nhưng **chưa chạy** (lý do ở báo cáo M3). Kịch bản thủ công T7-T9.

**Reviewer:** **chưa chạy** cho M4 (anh muốn chốt nhanh). Sẽ gộp vào lượt review ở B2.

**Quyết định mới:** `docs/DECISIONS.md` các dòng 2026-11-16 bắt đầu bằng "M4:".

**Rủi ro còn lại**
- Chưa có test tự động nào chạy được cho phần đăng nhập; dựa vào kịch bản thủ công.
- Dev server từng hết RAM trong lúc chạy E2E (T9). Chưa rõ do máy hay do code; build production vẫn bình thường.

## 2026-11-16: Báo cáo mốc M3 (nối giao diện và AI vào logic tiền mới)

**Đã làm**
- Mọi thao tác ghi tiền trên giao diện (thêm, sửa, xóa giao dịch; tạo ví; sửa số dư; trả nợ; thẻ AI) giờ đi qua các hàm DB của M2.
  Giao diện không còn tự kiểm số dư hay tự ghi thẳng vào bảng. DB là nơi duy nhất quyết định đúng sai.
- Lỗi từ DB hiện bằng câu tiếng Anh dễ hiểu, ví dụ: "Cash" doesn't have enough money. Only 50,000 VND left.
- Màn Nợ: mỗi khoản hiện "còn X / gốc Y", các tag Unpaid / Partially paid / Paid (kèm "trả dư X") / Overdue. Tổng ở đầu trang tính theo số còn nợ.
- Form trả nợ có ô chọn khoản nợ (mặc định khoản cũ nhất) và dòng xem trước tiền sẽ vào khoản nào.
- Lịch sử giao dịch có dòng "Adjustment" (nhãn, icon, bộ lọc riêng). Sửa số dư ví thì có thêm ô ghi chú điều chỉnh.
- Tổng thu/chi tháng ở Dashboard chỉ tính Thu và Chi (trước đây cộng cả cho vay và chuyển ví vào "chi").
- AI: thẻ trả nợ chọn đúng khoản và đúng chiều ("Huy trả tôi 50k" là tiền vào), không có khoản phù hợp thì báo ngay trên thẻ và khóa Save.
  "Nợ Bảo 30k tiền bánh mì" lưu thành chi tiêu + đi vay trên một thẻ, số dư ví không đổi (Q21). "Được bao" ghi đúng số tiền mình trả (Q22).

**Kết quả test**
- Vitest 34/34, pgTAP 163/163, build pass, lint 37 lỗi (mốc trước 39, không tăng).
- Playwright: 12/12 pass **trước** khi sửa theo reviewer; sau khi sửa **chưa chạy lại được** (dev server hết RAM, rồi anh yêu cầu ngừng test bằng Docker). Thay bằng kịch bản thủ công T1-T6 trong `docs/bugs/test-sessions.md`.
- E2E luồng tiền kiểm số dư thật trong DB ở **mọi bước**: điều chỉnh số dư 0 → 1.000.000, chi 200k, chuyển 300k sang ví khác,
  cho vay 100k rồi nhận lại 30k + 70k (khoản nợ thành Paid), chi quá số dư bị chặn với câu báo dễ hiểu. Cuối mỗi luồng còn kiểm
  "số dư = tổng giao dịch" cho mọi ví. D8 và Q21 chạy với Gemini giả lập.

**Reviewer** (11 mục: 0 cao, 5 trung bình, 6 thấp)
- Đã sửa: #1 bật cờ thẻ tín dụng và nhập số âm trong cùng một lần lưu bị báo "không đủ tiền" (giờ đổi cờ trước); #2 ví thường đang âm
  bị giấu dấu trừ và có thể ghi điều chỉnh sai gấp đôi; #4 lỗi thô (kể cả phản hồi của Gemini) lộ ra giao diện; #5 AI trả ngày hẹn sai
  định dạng làm thẻ không lưu được; #7 AI có thể ghi vào ví ẩn trùng tên; #8 thẻ AI 0đ vẫn bấm Save được. Có test cho #4, #5.
- Chưa sửa, ghi vào BUG-LIST: #3 mất phản hồi khi mạng yếu rồi bấm Lưu lại thì ghi 2 lần (**BUG-015**, cần đổi DB nên sẽ hỏi ở cuối B2;
  tạm thời câu báo lỗi mạng nhắc kiểm tra lịch sử trước khi lưu lại); #1 phần gốc (BUG-016); #6, #9, #10, #11 (BUG-017 đến BUG-020).

**Quyết định mới:** `docs/DECISIONS.md`, các dòng 2026-11-15 từ "Mọi thao tác ghi tiền ở giao diện đi qua src/lib/money.ts" và dòng 2026-11-16 "Sửa theo reviewer M3".

**Câu hỏi cần anh trả lời:** không có lúc này. BUG-015 và BUG-016 (đổi DB) sẽ nằm trong danh sách hỏi gộp ở cuối B2.

**Rủi ro còn lại**
- BUG-015: mạng yếu có thể làm ghi trùng nếu bấm Lưu lại mà không kiểm tra lịch sử.
- Hai dòng của ca trả hộ không gắn với nhau; xóa một dòng thì dòng kia vẫn còn (BUG-017).

## 2026-11-15: Báo cáo mốc M2 (logic tiền trong DB)

**Đã làm**
- Số dư ví giờ chỉ thay đổi qua giao dịch. Mỗi giao dịch tự quyết định nó cộng hay trừ bao nhiêu, không còn "đoán" dựa vào giao dịch khác.
  Lỗi cũ "sửa số tiền trả nợ làm lệch ví" (D4) đã hết.
- Trả nợ từng phần: một khoản nợ nhận nhiều lần trả, tự chuyển "Paid" khi trả đủ và quay lại "chưa trả" khi xóa/sửa bớt. Trả lớn hơn số còn
  nợ thì tự chia vào các khoản cũ của cùng người (Q11), dư thì ghi "trả dư" (Q10).
- DB chặn ví thường xuống âm (thẻ tín dụng thì được). Ví đang âm vẫn nhận được tiền vào (Q14).
- Sửa số dư ví và tạo ví có số dư ban đầu đều ghi thành dòng "Adjustment" (Q3). Giao diện không còn ghi thẳng số dư được.
- Lưu nhiều dòng trong một lần bấm (chuẩn bị cho "nợ Bảo 30k tiền bánh mì", Q21): thành công hết hoặc không có gì thay đổi.
- Chặn ghi giao dịch vào ví, danh mục, đối tác của người khác; chặn số tiền 0, âm, số lẻ, NaN.
- Chuyển dữ liệu cũ: **đã diễn tập trên bản sao dữ liệu production ở máy local** (chỉ đọc production): 22 ví giữ nguyên số dư từng đồng,
  103 giao dịch đủ, lịch sử số dư không đổi dòng nào, 13 khoản nợ test "Paid" không có lần trả được mở lại (Q13). Chưa chạy gì lên production.
- Giao diện **chưa** được nối vào các hàm mới (việc của M3). Trên máy local, sửa số dư ví và trả nợ từ giao diện cũ sẽ báo lỗi cho tới M3.

**Kết quả test**
- pgTAP: **163/163 pass** (6 nhóm: phân quyền, giao dịch T1-T10, nợ D1-D7 và D6b, điều chỉnh số dư, chuyển dữ liệu cũ, các lỗi reviewer tìm ra).
- Vitest 9/9, Playwright 4/4 (mobile + PC), build pass, lint 58 lỗi (không tăng).
- Không chạy được trong pgTAP: test hai thao tác **đồng thời thật** (cần hai phiên). Logic dựa vào khóa dòng của Postgres; sẽ thử ở B2.

**Phát hiện trong lúc làm**
- Test chuyển dữ liệu cũ bắt được 2 lỗi mà nếu không có thì **migration sẽ hỏng khi chạy lên production** (do 16 khoản trả mồ côi và
  1 giao dịch 0đ trong dữ liệu test). Đã đổi cách kiểm sang trigger (DECISIONS).
- Các dòng ghi trong cùng một lần lưu từng bị xếp thứ tự ngẫu nhiên trong lịch sử; đã sửa (`clock_timestamp`).

**Reviewer** (13 mục: 1 cao, 5 trung bình, 7 thấp)
- Cao #1 (đổi khoản gốc của lần trả bằng lệnh UPDATE thẳng thì số dư không cập nhật): **đã sửa**, có test.
- Trung bình: #2 lách khóa đổi loại khoản nợ, #3 ca trả hộ bị chặn khi ví ít tiền, #5 không xóa được tài khoản, #6 số tiền NaN: **đã sửa**, có test.
  #4 xóa ví có giao dịch: **chưa sửa**, cần anh chốt luật (ghi vào BUG-010, sẽ đưa phương án ở cuối B2).
- Thấp: #7, #8, #9a, #10, #11 (một phần), #12, #13 **đã sửa**. #9b, #9c, #9d, #11 (chuyển ví mất ví đích) ghi thành BUG-011 đến BUG-014.

**Quyết định mới:** `docs/DECISIONS.md` các dòng 2026-11-15 từ "amount > 0 và lần trả phải trỏ tới khoản nợ" trở xuống
(thêm hàm `create_wallet`, `plan_repayment`, số tiền phải là số nguyên VND, xóa tài khoản bỏ qua kiểm tra…).

**Câu hỏi cần anh trả lời:** không có. (Luật xóa ví sẽ hỏi gộp ở cuối B2, BUG-010.)

**Rủi ro còn lại**
- Giữa M2 và M3, giao diện local chưa dùng được các luồng sửa số dư và trả nợ (không ảnh hưởng production).
- Đồng thời thật chưa được test tự động.
- Xóa ví đang có giao dịch nợ hoặc chuyển ví có thể bị DB từ chối với thông báo khó hiểu (BUG-010).

## 2026-11-15: Đóng M1, so baseline với production (Q9)
- Anh đã liên kết project. Mình chỉ chạy lệnh **đọc** (dump schema, liệt kê edge function), không ghi gì lên production.
- **Kết quả: baseline khớp production.** Mọi bảng, hàm, trigger (kể cả trigger tạo dữ liệu mặc định khi đăng ký), RLS đều giống.
  Khác biệt duy nhất là thứ tự một cột và một dòng chú thích, không ảnh hưởng gì.
- Phát hiện thêm: production **chưa có** cột `source`. Migration `transactions_source` đã chuẩn bị sẵn sẽ thêm nó lúc triển khai.
- Đồng bộ ngân hàng **chưa từng được deploy**: production không có 2 bảng của nó và không có edge function nào.
- M1 hoàn tất.

## 2026-11-15: Báo cáo mốc M1 (nền móng test và migration)
**Đã làm**
- Dựng được DB thử nghiệm trên máy (Docker). Toàn bộ test chạy trên DB này, không bao giờ chạm dữ liệu thật.
- Gộp các file SQL chạy tay thành một migration "baseline". Từ giờ mọi thay đổi DB đều đi qua thư mục migration.
  Baseline hiện là bản **tạm**, dựng lại từ các file trong repo, và sẽ được so với production khi có quyền (Q9).
- Có đủ 3 loại test tự động: test DB (pgTAP), test logic (Vitest), test giao diện chạy trên trình duyệt thật ở cỡ mobile và PC (Playwright).
- Các test đầu tiên ghi lại cách app tính tiền **hiện tại**, làm lưới an toàn trước khi sửa logic tiền ở M2.

**Kết quả test**
- DB: 22/22 pass. Riêng 1 test được đánh dấu "lỗi đã biết": **D4 xác nhận có thật**. Sửa số tiền lần trả nợ 100k thành 120k
  thì ví lệch 40k (ra 930k, đúng phải là 970k). M2 sẽ sửa lỗi này.
- Logic AI: 9/9 pass. Phát hiện 3 bug mới: BUG-007 (số tiền lỗi thành 0đ), BUG-008 (loại lạ thành Chi), BUG-009 (danh mục lạ thành danh mục đầu tiên).
- Giao diện: 4/4 pass (đăng nhập, chặn khi chưa đăng nhập, ở cả mobile và PC). Build pass.
- Lint: 63 lỗi có từ trước đại tu, không tăng thêm (BACKLOG K3).

**Reviewer:** không có vấn đề mức cao. Đã xử lý 3 vấn đề mức trung bình: cột `source` thành migration riêng; tài liệu cách đẩy
baseline lên production an toàn; thêm đối chứng cho test RLS. Đã xử lý các vấn đề mức thấp: chặn E2E gọi Supabase cloud, kiểm
key local, cảnh báo lệnh `--linked`, sắp thứ tự test theo thời gian, test thêm xóa chuyển ví và xóa lần trả nợ.
Còn lại 1 mục, chờ Q9: so baseline với production.

**Quyết định mới:** xem DECISIONS ngày 2026-11-15 (ghim CLI, luật lint tạm, tách hàm AI, chặn E2E, cột source).
**Câu hỏi chờ anh:** Q9 (liên kết project để dump schema).
**Rủi ro:** baseline có thể khác production ở chi tiết nhỏ (thứ tự cột, kiểu của `is_balance_masked`). Sẽ biết khi có Q9.

## 2026-11-15: Chốt thiết kế đại tu
- Người dùng duyệt Q10 (ARCHITECTURE 2-5, spec, roadmap) với một chỉnh sửa: được trả nợ dư. Q11 = A.
- Spec Nợ được cập nhật: chia khoản trả lần lượt từ khoản cũ nhất, phần dư gắn vào khoản cuối.
- Q9: người dùng đã đăng nhập Supabase CLI. Còn chờ liên kết project (bước cần mật khẩu DB, người dùng tự gõ).

## 2026-11-14: Intake đợt đại tu
- Người dùng trả lời Q1-Q8: chốt Stack (ARCHITECTURE mục 1); chọn phương án A cho Q2-Q8.
- Đồng bộ ngân hàng được đưa ra ngoài phạm vi đại tu. Đã đánh giá mức độ hoàn thành của nó (ở mức prototype).
- Viết thiết kế đích (ARCHITECTURE 2.2, 3.2), spec cho 4 tính năng và roadmap M1-M4. Tất cả đang chờ duyệt (Q10).
- Tạo hệ thống ghi bug `docs/bugs/`, quy trình `.claude/rules/bug-hunt.md`, và luật commit trong `CLAUDE.md`.
- Tạo nhánh `overhaul`.

## 2026-11-14: Tái cấu trúc hệ thống tài liệu (chuẩn bị đại tu)
- Gộp 6 tài liệu cũ thành hệ thống mới (xem `docs/README.md`). Bản gốc chuyển vào `docs/archive/`.
- Tạo bộ quy tắc làm việc cho agent: `CLAUDE.md`, `.claude/rules/`, `.claude/agents/reviewer.md`.
- Đọc lại code và ghi các rủi ro tìm thấy vào `BACKLOG.md` và `OPEN-QUESTIONS.md`.

## Đang làm dở (chưa commit lúc 2026-11-14)
- Đồng bộ thông báo ngân hàng: edge function `notify`, bảng `raw_notifications` và `parser_templates`,
  màn `/unparsed` và `/templates`. Xem `product/features/bank-notification-sync.md`.

## v1.1 / v1.0.1: sau vòng test 4
- Cho phép sửa trực tiếp số dư ví.
- Bỏ hẳn nút "Manage" ở Dashboard. Bấm vào thẻ ví là mở form sửa.
- Thêm cột "số dư sau giao dịch" trong lịch sử (`migration_phase7_balance_history.sql`).
- Ghi nhận nhưng chưa sửa: Dashboard và Analytics cập nhật trễ sau khi tạo giao dịch.

## Vòng test 3: "final feedback phase before production"
- Lỗi đổi tab trình duyệt bị reset về Dashboard: sửa trong `AuthProvider` (không chuyển trang khi refresh token).
- Bấm thẻ ví ở Dashboard thì mở form sửa ví (bottom sheet/modal). **Thay thế** yêu cầu cũ "bấm ví thì sang Transactions đã lọc theo ví".
- Bộ lọc đối tác nợ chỉ hiện khi đang lọc theo loại giao dịch nợ.
- Chuyển form sang Zod + react-hook-form + `@hookform/resolvers/zod`, bỏ validate mặc định của HTML.
- Có màn quản lý danh mục riêng, với AI gợi ý icon (prompt tối giản).
- Lịch sử chat AI: chọn ngày/tuần/tháng/năm trên lịch. **Thay thế** yêu cầu "nhóm cố định Today / This Week / This Month" của vòng 2.

## Vòng test 2: Giai đoạn 7, "phase 2 bugs and changes"
- Sửa lỗi `PGRST201`: transactions có 2 khóa ngoại tới wallets, nên phải chỉ rõ `wallets!transactions_wallet_id_fkey`.
- Thay `console.error` và `alert` bằng toast ở luồng AI và luồng Debt.
- Sửa lỗi chữ trùng màu nền ở bộ lọc Analytics. Thay input chọn mặc định của HTML bằng Select tùy biến.
- Ví: chặn âm cho ví thường; thêm cờ thẻ tín dụng (được âm), ví ẩn, che số dư (`is_balance_masked`), chọn màu và icon ví.
- Phân trang và bộ lọc nâng cao cho Transactions và Debt Ledger.
- AI nhận diện TRANSFER (`to_wallet`) và bóc tách `due_date`. Thêm ô ngày hẹn trả trong form tay.
- Biểu đồ donut chuyển được giữa Thu và Chi.
- Component nhập tiền tự thêm dấu chấm hàng nghìn (`money-input.tsx`).
- Bỏ màn Account riêng, đưa thông tin tài khoản vào dropdown trên Header.
- Lưu lịch sử chat AI (`chat_messages`), không tự tải khi mở tab.
- Migration: `migration_phase6.sql`.

## Vòng test 1
- Báo lỗi: chữ trùng màu nền ở bộ lọc Analytics; đổi tab trình duyệt bị reset về Dashboard.
- Yêu cầu đầu tiên về thẻ tín dụng, ví ẩn, chọn màu ví, phân trang, bộ lọc, quản lý danh mục, AI gợi ý icon, due date,
  lưu lịch sử chat, Zod, bỏ màn Account. Phần lớn được làm ở vòng 2.

## Giai đoạn 1-5: xây dựng ban đầu
1. **Hạ tầng**: Next.js + TypeScript + Tailwind + shadcn/ui; tạo project Supabase, 4 bảng lõi, bật RLS; cấu hình biến môi trường.
2. **Giao diện**: layout responsive (bottom nav cho mobile, sidebar cho PC), Light/Dark mode, giao diện 100% tiếng Anh,
   font Plus Jakarta Sans và Lexend; dựng các màn với dữ liệu giả.
3. **Auth và CRUD**: đăng nhập email/mật khẩu, proxy bảo vệ route, tự tạo ví mặc định khi đăng ký, CRUD ví, danh mục, giao dịch;
   trigger cập nhật số dư.
4. **AI**: `/api/chat` với Gemini 2.5 Flash, JSON schema, xoay vòng key, thẻ xác nhận, tự tạo đối tác nợ.
5. **Nợ và báo cáo**: cộng/trừ ví khi vay hoặc cho vay, luồng trả nợ (`repaid_by_transaction_id`), hỏi xác nhận trước khi tạo đối tác mới,
   biểu đồ SVG với dữ liệu thật.

## Giai đoạn 6 (theo kế hoạch cũ): kiểm thử và CI/CD
- Kế hoạch: kiểm thử RLS (user A không thấy dữ liệu user B), đẩy code lên GitHub, nối Vercel, cấu hình redirect của Supabase Auth.
- Trạng thái: Vercel đã chạy. **Chưa có ghi nhận nào về việc kiểm thử RLS.**
