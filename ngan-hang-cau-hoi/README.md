# Xây dựng ngân hàng câu hỏi thi (NHCH 2026)

Công cụ web cho giảng viên: lập ma trận NHCH-03, soạn câu hỏi (mã CC-DD-aa-bb), tự kiểm tra theo QĐ 2117/QĐ-TDTTBN, tổ hợp đề, xuất Word, tải tài liệu lên.

- **Chế độ cục bộ** (mặc định): không đăng nhập, dữ liệu lưu trong trình duyệt, chia sẻ qua file .json.
- **Chế độ nhiều người dùng**: đăng nhập, phân quyền (quản trị / giảng viên / trưởng bộ môn), quy trình thẩm định, tải tài liệu — xem `HUONG-DAN.md` để cài Supabase.
- **Không đưa nội dung câu hỏi, đáp án lên repo** (NHCH là tài liệu "Tối mật").
