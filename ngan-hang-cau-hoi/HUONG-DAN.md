# Hướng dẫn cài đặt chế độ đăng nhập & phân quyền (Supabase)

Làm một lần, khoảng 10 phút. Không cấu hình thì công cụ vẫn chạy ở chế độ cục bộ (không đăng nhập, dữ liệu lưu trong trình duyệt).

1. Vào https://supabase.com → đăng ký → **New project** (đặt tên, mật khẩu cơ sở dữ liệu, chọn vùng Singapore). Chờ vài phút cho dự án tạo xong.
2. Vào **SQL Editor → New query**, dán toàn bộ nội dung file `supabase/schema.sql`, bấm **Run**. Phải báo *Success*.
3. Vào **Project Settings → API**, chép hai giá trị: **Project URL** và **anon public key**. Dán vào file `config.js`:
   ```js
   window.NHCH_CONFIG={supabaseUrl:'https://xxxx.supabase.co',supabaseKey:'eyJ...'};
   ```
   (anon key là khóa công khai, an toàn khi để trên GitHub; dữ liệu được bảo vệ bằng phân quyền trong cơ sở dữ liệu. **Không dùng service_role key.**)
4. Vào **Authentication → Providers → Email**: có thể tắt *Confirm email* nếu muốn thầy cô dùng ngay không cần xác nhận thư. Ở **Authentication → URL Configuration** đặt *Site URL* là địa chỉ trang web (để email đặt lại mật khẩu quay về đúng chỗ).
5. Mở trang web và **người đăng ký đầu tiên (thầy) sẽ tự động là Quản trị**. Đăng ký ngay sau bước 4, trước khi gửi link cho ai.
6. Gửi link cho các thầy cô tự đăng ký. Thầy vào tab **Quản trị**: tích “Đã duyệt” (và đổi vai trò nếu cần). Giảng viên được duyệt đăng nhập được ngay, tự tạo học phần của mình, tải tài liệu lên; thầy cũng có thể phân công thêm học phần cho giảng viên.

## Bật tính năng soạn câu hỏi bằng AI (tùy chọn)
Tab **8. Soạn bằng AI** cần một Edge Function và khóa API của Anthropic. Không cài thì các tab khác vẫn dùng bình thường.
1. Vào https://console.anthropic.com → tạo **API key** (cần nạp tiền trước; mỗi lần soạn khoảng vài trăm đồng đến vài nghìn đồng tùy độ dài tài liệu).
2. Trong Supabase: **Edge Functions → Deploy a new function → Via Editor**, đặt tên đúng là `nhch-ai`, dán toàn bộ nội dung file `supabase/functions/nhch-ai/index.ts`, bấm **Deploy** (giữ nguyên bật *Verify JWT*).
3. **Edge Functions → Secrets** (hoặc Project Settings → Edge Functions): thêm `ANTHROPIC_API_KEY` = khóa vừa tạo. Có thể thêm `ANTHROPIC_MODEL` nếu muốn đổi mô hình (mặc định `claude-sonnet-5-5`).
4. Quy trình dùng: giảng viên tải giáo trình (.docx/.txt/.md) ở tab *Tài liệu* → tab *Soạn bằng AI* → đọc tài liệu → chọn dạng câu, CLO, nội dung, mức độ → *Soạn câu hỏi* (hoặc *Soạn đủ số câu còn thiếu theo ma trận*). Câu sinh ra ở trạng thái **Nháp**, gắn nhãn AI, giảng viên phải rà soát và đánh dấu TC1–TC8 mới chuyển sang “Đạt”.
- **Bảo mật:** đoạn tài liệu được gửi tới dịch vụ AI bên ngoài; phần mềm luôn hỏi xác nhận trước mỗi lần gọi. Chỉ dùng với tài liệu được phép.
- Chưa đọc được PDF (chuyển sang Word trước).

## Vai trò
| Vai trò | Quyền |
|---|---|
| Quản trị | Xóa học phần, duyệt người dùng, phân công, xem và sửa tất cả |
| Giảng viên biên soạn | Tự tạo học phần của mình hoặc được phân công; chỉ thấy học phần của mình; sửa khi trạng thái “Đang biên soạn”/“Cần chỉnh sửa”; gửi thẩm định |
| Trưởng bộ môn / thẩm định | Xem mọi học phần; sửa, trả về chỉnh sửa, xác nhận thẩm định, nghiệm thu |

Quy trình trạng thái: Đang biên soạn → Chờ thẩm định → (Cần chỉnh sửa ↔) Đã thẩm định → Đã nghiệm thu (khóa).

## Giữ cho Supabase không bị tạm dừng
Repo có sẵn lịch tự động `.github/workflows/supabase-keepalive.yml` (chạy mỗi ngày). Trong GitHub repo: **Settings → Secrets and variables → Actions → New repository secret**, tạo 2 secret `SUPABASE_URL` (Project URL) và `SUPABASE_ANON_KEY` (anon public key). Vào tab **Actions** bấm *Run workflow* để thử, phải báo HTTP 200.

## Lưu ý
- Nên sao lưu `.json` định kỳ.
- Dữ liệu NHCH là tài liệu “Tối mật”: chỉ phân công đúng người; không đưa nội dung câu hỏi vào repo GitHub.
