import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { docXlsx, layGiaoDichVao, doiSoat, buildVietQR, binOf } from "../src/index.js";

// Đóng gói một tệp .xlsx tối thiểu để thử trọn đường đi: tệp → giải nén → dòng → giao dịch.
function zip(files) {
  const phan = [], muc = []; let off = 0;
  for (const [ten, chu] of Object.entries(files)) {
    const n = Buffer.from(ten), goc = Buffer.from(chu), d = deflateRawSync(goc);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(goc.length, 22); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(goc.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42);
    phan.push(h, n, d); muc.push(c, n); off += 30 + n.length + d.length;
  }
  const cd = Buffer.concat(muc), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(files).length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  const b = Buffer.concat([...phan, cd, e]); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
}
const o = (ref, chu) => `<c r="${ref}" t="inlineStr"><is><t>${chu}</t></is></c>`;

test("đọc thẳng từ tệp .xlsx rồi dò ra người đóng", async () => {
  const buf = zip({
    "xl/workbook.xml": `<workbook><sheets><sheet name="SK" sheetId="1" r:id="rId9"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships><Relationship Id="rId9" Target="worksheets/sheet2.xml"/></Relationships>`,
    "xl/worksheets/sheet1.xml": `<worksheet><sheetData/></worksheet>`,
    "xl/worksheets/sheet2.xml": `<worksheet><sheetData><row r="1">${o("A1", "Ngày")}${o("B1", "Diễn giải")}${o("C1", "Ghi có")}</row><row r="2">${o("A2", "18/12/2026")}${o("B2", "PHONG 101 tien nha T12")}<c r="C2"><v>2000000</v></c></row></sheetData></worksheet>`,
  });
  const gd = layGiaoDichVao(await docXlsx(buf));
  assert.deepEqual(gd, [{ ngay: "2026-12-18", soTien: 2000000, noiDung: "PHONG 101 tien nha T12", ma: "" }]);
  // Mã dạng khác "HS…": tự đặt khuôn mã.
  const [x] = doiSoat(gd, [{ id: 1, ten: "Lê Thị Hoa", ma: "PHONG101", conNo: 2000000 }], 12, 2026, { mauMa: /phong\d{3}/ });
  assert.deepEqual([x.cach, x.chon, x.phan], ["ma", true, [{ nguoiId: 1, soTien: 2000000 }]]);
});
test("tệp không phải Excel, tệp có mật khẩu: báo lỗi dễ hiểu", async () => {
  await assert.rejects(docXlsx(new Uint8Array(40).buffer), /Không phải file Excel/);
  const ole = new Uint8Array(40); ole.set([0xd0, 0xcf, 0x11, 0xe0]);
  await assert.rejects(docXlsx(ole.buffer), /mật khẩu/);
});
test("chuỗi VietQR đúng cấu trúc và mã kiểm tra", () => {
  assert.equal(buildVietQR({ bin: "970403", accountNo: "0011012345678", amount: 180000, addInfo: "thanh toan don hang" }),
    "00020101021238570010A00000072701270006970403011300110123456780208QRIBFTTA530370454061800005802VN62230819thanh toan don hang63045FAB");
  assert.equal(binOf("Vietcombank"), "970436"); assert.equal(binOf("không có"), null);
});
