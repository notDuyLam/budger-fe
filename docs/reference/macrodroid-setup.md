# Cài MacroDroid để chuyển tiếp thông báo ngân hàng

> Dành cho chủ dự án, làm trên điện thoại Android. Khoảng 10 phút. Quyết định Q35 = MacroDroid.
> Tên nút trong MacroDroid có thể hơi khác tùy phiên bản và ngôn ngữ. Chỗ nào không khớp thì chụp màn hình gửi lại.

## Cần có trước
- **Địa chỉ nhận** và **khóa đồng bộ**. Lấy ở màn **Bank Sync** của Budger (nút chuông trên cùng): bấm "Create sync key",
  rồi copy khóa (chỉ hiện một lần) và copy địa chỉ.
  Giai đoạn thu thử (S1-S3), địa chỉ là của **staging**, không phải bản thật.

## 1. Cài và cấp quyền
1. Cài **MacroDroid** từ Google Play (bản miễn phí đủ dùng: cần 1 macro).
2. Cho MacroDroid quyền **truy cập thông báo** (Notification access). App sẽ tự hỏi khi tạo trigger ở bước 2.
3. Điện thoại Oppo/Realme/Xiaomi hay tự tắt app chạy nền. Vào Cài đặt → Pin → MacroDroid:
   chọn **Không hạn chế / Không tối ưu**, và bật **Tự khởi chạy** (Auto-start) nếu có.

## 2. Tạo macro
1. **Add Macro** → đặt tên "Budger sync".
2. **Trigger**: *Device Events* (hoặc *Notifications*) → **Notification** → *Notification Received*.
   - Chọn app: **VCB Digibank**, **MoMo**, **HSBC**, **Zalopay** (và app ngân hàng khác nếu có).
   - Nội dung: *Any* (bắt mọi thông báo; lọc là việc của Budger).
3. **Action**: *Connectivity* → **HTTP Request**.
   - Tab **Settings**: Method **POST**; URL = địa chỉ nhận **thêm đuôi** `?app={not_app_name}`
     (gõ `?app=` rồi bấm nút **…** cạnh ô để chèn Magic text *tên app*). Ví dụ:
     `https://<project>.supabase.co/functions/v1/notify?app={not_app_name}`
   - Tab **Header Params**: thêm `x-sync-key` = khóa đồng bộ.
   - Tab **Content Body**: Content type = **text/plain**, chọn **Text**, ô nội dung chèn bằng nút **…**:
     Magic text *tiêu đề thông báo*, một dấu cách, rồi Magic text *nội dung thông báo* (thường là `{not_title} {notification}`).
   - Vì sao text/plain: nội dung đi nguyên văn, giữ đúng dấu `+` (ví dụ `+500,000 VND`), `&`, `"` và xuống dòng.
     **Không** dùng `application/x-www-form-urlencoded` với ô Text gõ tay: dấu `+` sẽ bị đọc thành dấu cách.
4. Lưu macro, bật macro.

## 3. Kiểm tra
1. Chạy thử: trong màn sửa macro, **chạm vào ô action HTTP Request** → chọn **Test action** (Thử hành động). Không thấy thì mở
   menu **⋮** của macro → **Test macro** (Chạy thử). Lúc chạy thử chưa có thông báo thật, nên nội dung gửi lên có thể rỗng.
2. Xem kết quả: MacroDroid thường không hiện mã trả về. Báo agent "đã test lúc HH:MM", agent sẽ đọc staging và xác nhận
   (bản web hiện tại trỏ vào production, nên chưa xem được màn Bank Sync của staging).
3. Cách chắc nhất: tạo một thông báo thật, ví dụ chuyển 1.000đ giữa hai tài khoản của mình, rồi báo agent kiểm.
4. Dùng điện thoại bình thường 3-7 ngày (chi tiêu, nhận tiền, chuyển khoản qua cả 4 app). Thông báo thật sẽ tự về staging.

## Khi lộ khóa hoặc đổi điện thoại
Vào Bank Sync → "Create new key" (bấm 2 lần để xác nhận). Khóa cũ hết tác dụng ngay. Dán khóa mới vào header `x-sync-key`.
