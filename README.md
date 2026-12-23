# sao-ke-vn

Thu tiền bằng chuyển khoản mà không phải dò tay: tạo mã **VietQR**, đọc **sao kê ngân hàng** `.xlsx`, rồi tìm ra mỗi khoản là **của ai**.

Dùng được cho nơi thu tiền định kỳ của nhiều người: trường học, nhà trọ, lớp học thêm, câu lạc bộ, chung cư. Không phụ thuộc thư viện nào. Chạy trong trình duyệt và Node.js 20 trở lên; sao kê được đọc ngay trên máy, không gửi đi đâu.

*English: a zero-dependency JavaScript library that builds VietQR (NAPAS 247) payloads, parses Vietnamese bank statements (.xlsx) and matches incoming transfers to payers by code or by Vietnamese name, with or without diacritics.*

## Cài đặt

```bash
npm install github:levanthuc18/sao-ke-vn
```

## Dùng nhanh

```js
import { buildVietQR, binOf, docXlsx, layGiaoDichVao, doiSoat } from "sao-ke-vn";

// 1. Mã QR cho từng người, ghi mã riêng vào nội dung. Đưa chuỗi này vào thư viện vẽ QR bất kỳ.
const qr = buildVietQR({ bin: binOf("Vietcombank"), accountNo: "0123456789", amount: 1500000, addInfo: "HSR55Q2 T12" });

// 2. Đọc sao kê (tep là File người dùng chọn), chỉ lấy tiền vào.
const giaoDich = layGiaoDichVao(await docXlsx(await tep.arrayBuffer()));

// 3. Dò từng khoản của ai, cho tháng 12/2026.
const nguoi = [{ id: 1, ten: "Nguyễn Gia Hân", ma: "HSR55Q2", conNo: 1500000 }];
const ketQua = doiSoat(giaoDich, nguoi, 12, 2026);
```

Mỗi kết quả gồm giao dịch gốc (`ngay`, `soTien`, `noiDung`, `ma`) và:

| Trường | Ý nghĩa |
|---|---|
| `phan` | `[{ nguoiId, soTien }]`, khoản này chia cho ai; rỗng là chưa rõ |
| `cach` | `"ma"` khớp mã, `"ten"` khớp họ tên, `"tay"` gán tay, `null` không khớp |
| `chon` | `true` khi đủ chắc để tích sẵn; còn lại cần người xem |
| `lyDo` | vì sao chưa tích: trùng tên, đã đóng đủ, tháng khác, đã ghi lần trước… |
| `khoa` | khóa nhận diện giao dịch; lưu lại để tải trùng sao kê không ghi hai lần |

Chạy thử với số liệu giả:

```bash
node vi-du/doi-soat.mjs
```

## Thư viện xử lý những gì

- Nội dung bị ngân hàng bỏ dấu, viết hoa, xóa khoảng trắng hoặc chèn thêm mã.
- Tên gần giống nhau: tiền của "Văn Anh" không bị tính cho "Văn An". Trùng tên thì để người dùng quyết định.
- Một khoản trả cho nhiều người, hoặc nhiều tháng (`T10-T12`, `tháng 11 đến 1`), kể cả qua năm mới.
- Tiêu đề sao kê một hoặc hai dòng, tiếng Việt lẫn tiếng Anh.

Mã mặc định có dạng `HS` + 5 ký tự. Mã dạng khác thì truyền khuôn, viết thường và không khoảng trắng:

```js
doiSoat(giaoDich, nguoi, 12, 2026, { mauMa: /phong\d{3}/ });
```

Để không ghi trùng, truyền `daGhi: new Set([...])` chứa các `khoa` đã ghi cho từng người. Các hàm khác: `ganTay` gán tay một khoản, `tinhGhiThu` cộng các khoản đã chọn vào phiếu của từng người.

## Giới hạn

- Bài kiểm mới có bố cục sao kê của Vietcombank và Techcombank (dữ liệu giả). Ngân hàng khác đọc được nếu có cột nội dung và cột ghi có với tên thông dụng.
- Không đọc `.xls` cũ, PDF hay tệp có mật khẩu.
- Kết quả là gợi ý. Nên để người dùng xem lại trước khi ghi sổ.
- Danh sách mã ngân hàng (`BANK_BIN`) nhập sẵn; hãy quét thử mã QR trước khi dùng thật.

## Kiểm tra

```bash
npm test
```

Khi báo lỗi, đừng gửi sao kê thật. Hãy thay tên, số tài khoản và nội dung bằng dữ liệu giả.

## Giấy phép

[MIT](LICENSE)
