// Chạy: node vi-du/doi-soat.mjs [sao-ke.xlsx]   (không có tệp thì dùng số liệu giả)
import { readFile } from "node:fs/promises";
import { docXlsx, layGiaoDichVao, doiSoat, buildVietQR, binOf } from "../src/index.js";

const nguoi = [
  { id: 1, ten: "Nguyễn Gia Hân", ma: "HSR55Q2", conNo: 1500000 },
  { id: 2, ten: "Trần Minh Khôi", ma: "HS7KQ2M", conNo: 1200000 },
];
const dong = process.argv[2] ? await docXlsx(new Uint8Array(await readFile(process.argv[2])).buffer) : [
  ["Ngày", "Diễn giải", "Ghi nợ", "Ghi có", "Số bút toán"],
  ["18/12/2026", "MBVCB.123.hsr55q2 t12 gia han", "", "1,500,000", "FT001"],
  ["18/12/2026", "TRAN MINH KHOI dong tien thang 12", "", "1,200,000", "FT002"],
  ["19/12/2026", "chuyen tien", "", "300,000", "FT003"],
];
for (const k of doiSoat(layGiaoDichVao(dong), nguoi, 12, 2026))
  console.log(k.ngay, k.soTien.toLocaleString("vi-VN"), "→", k.phan.map((p) => nguoi.find((n) => n.id === p.nguoiId).ten).join(", ") || "(chưa rõ của ai)", k.chon ? "✓" : k.lyDo);
console.log("\nMã QR:", buildVietQR({ bin: binOf("Vietcombank"), accountNo: "0123456789", amount: 1500000, addInfo: "HSR55Q2 T12" }));
