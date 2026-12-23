// Mọi tên, số tài khoản, mã giao dịch ở đây đều là dữ liệu giả.
import test from "node:test";
import assert from "node:assert/strict";
import { xmlRaDong, layGiaoDichVao, doiSoat, ganTay, tinhGhiThu, cacThang, soTien, ngayGD, chuan } from "../src/index.js";
const bé = (x) => x.phan.map((p) => p.nguoiId).join(",") || null;
const ok = test;

const HS = [
  { id: "a", ten: "Nguyễn Gia Hân", ma: "HSR55Q2", conNo: 1500000, daGhi: new Set() },
  { id: "b", ten: "Trần Minh Khôi", ma: "HS7KQ2M", conNo: 1200000, daGhi: new Set() },
  { id: "c", ten: "Lê Bảo An", ma: "HS9XYZ3", conNo: 0, daGhi: new Set() },
];
const gd = (noiDung, soTien = 1500000, ngay = "2026-12-18") => ({ ngay, soTien, noiDung, ma: "" });

ok("chuẩn hóa: hoa thường, có dấu hay không dấu như nhau", () => {
  assert.equal(chuan("NGUYỄN Gia  hân"), chuan("nguyen gia han"));
  assert.equal(chuan("Đặng ĐỨC"), "dang duc");
});
ok("khớp theo mã, kể cả chữ thường và ngân hàng bỏ khoảng trắng", () => {
  const [x, y] = doiSoat([gd("HSR55Q2 T12 nguyen han"), gd("MBVCB.123.hs7kq2mt12tran khoi.CT tu 0123")], HS, 12, 2026);
  assert.equal(bé(x), "a"); assert.equal(x.cach, "ma"); assert.equal(x.chon, true);
  assert.equal(bé(y), "b"); assert.equal(y.cach, "ma"); assert.equal(y.chon, true);
});
ok("không có mã: khớp họ tên có dấu / không dấu / viết hoa", () => {
  const r = doiSoat([gd("Hoc phi NGUYEN GIA HAN T12"), gd("học phí trần minh khôi tháng 12")], HS, 12, 2026);
  assert.equal(bé(r[0]), "a"); assert.equal(r[0].cach, "ten"); assert.equal(r[0].chon, true);
  assert.equal(bé(r[1]), "b"); assert.equal(r[1].chon, true);
});
ok("ghi tháng khác hoặc chuyển ngoài tháng → không tích sẵn", () => {
  const r = doiSoat([gd("HSR55Q2 T11 nguyen han"), gd("Nguyen Gia Han dong tien", 1500000, "2026-10-25")], HS, 12, 2026);
  assert.equal(r[0].chon, false); assert.match(r[0].lyDo, /tháng 11/);
  assert.equal(r[1].chon, false); assert.equal(bé(r[1]), "a");
});
ok("bé đã đóng đủ, đã ghi lần trước, không khớp → không tích", () => {
  const hs = HS.map((h) => h.id === "b" ? { ...h, daGhi: new Set(["2026-12-18|1500000|hs7kq2mt12"]) } : h);
  const r = doiSoat([gd("HS9XYZ3 T12"), gd("HS7KQ2M T12"), gd("chuyen tien an trua")], hs, 12, 2026);
  assert.equal(r[0].chon, false); assert.match(r[0].lyDo, /đủ/);
  assert.equal(r[1].chon, false); assert.match(r[1].lyDo, /lần trước/);
  assert.equal(bé(r[2]), null);
});
ok("đọc số tiền và ngày kiểu Việt Nam", () => {
  assert.equal(soTien("1.500.000"), 1500000); assert.equal(soTien("1,500,000.00"), 1500000); assert.equal(soTien(""), 0);
  assert.equal(ngayGD("18/12/2026 09:01:22"), "2026-12-18"); assert.equal(ngayGD(46374), "2026-12-18");
});
ok("đọc XML trang tính: tiêu đề 2 dòng, chỉ lấy tiền vào", () => {
  const sst = ["Ngày giao dịch", "Diễn giải", "Nợ", "Có", "Transaction Date", "Details", "Debit", "Credit", "HSR55Q2 T12 nguyen han", "Phi dich vu"]
    .map((t) => `<si><t>${t}</t></si>`).join("");
  const row = (i, cells) => `<row r="${i}">${cells}</row>`;
  const sheet = row(1, `<c r="A1" t="inlineStr"><is><t>SAO KÊ</t></is></c>`)
    + row(3, `<c r="A3" t="s"><v>0</v></c><c r="B3" t="s"><v>1</v></c><c r="C3" t="s"><v>2</v></c><c r="D3" t="s"><v>3</v></c>`)
    + row(4, `<c r="A4" t="s"><v>4</v></c><c r="B4" t="s"><v>5</v></c><c r="C4" t="s"><v>6</v></c><c r="D4" t="s"><v>7</v></c>`)
    + row(5, `<c r="A5" t="str"><v>18/12/2026</v></c><c r="B5" t="s"><v>8</v></c><c r="D5"><v>1500000</v></c>`)
    + row(6, `<c r="A6" t="str"><v>18/12/2026</v></c><c r="B6" t="s"><v>9</v></c><c r="C6"><v>11000</v></c>`);
  const g = layGiaoDichVao(xmlRaDong(sheet, `<sst>${sst}</sst>`));
  assert.deepEqual(g, [{ ngay: "2026-12-18", soTien: 1500000, noiDung: "HSR55Q2 T12 nguyen han", ma: "" }]);
});
ok("mẫu Vietcombank: tiêu đề 1 dòng xuống dòng, ô ngày + số CT, dòng Tổng số", () => {
  const rows = [
    ["", "Chủ tài khoản/ Account name: ", "", "NGUYEN VAN A"],
    ["", "Từ/ From:", "", "01/12/2026", "Đến/ To:", "18/12/2026"],
    ["", "STT\nNo.", "Ngày/\nTNX Date/ Số CT/ Doc No", "Số tiền ghi nợ/\nDebit", "Số tiền ghi có/\nCredit", "Số dư/\nBalance", "Nội dung chi tiết/\nTransactions in detail"],
    ["", "1", "15/12/2026\n5091 - 12345", "50,000", "", "1,000,000", "MB.1234 phi"],
    ["", "2", "18/12/2026\n5091 - 12346", "", "1,500,000", "2,500,000", "MBVCB.999.HSR55Q2 T12 nguyen han.CT tu 0123"],
    [],
    ["", "Tổng số/ Total:", "", "", "1,450,000 VND"],
  ];
  const g = layGiaoDichVao(rows);
  assert.equal(g.length, 1);
  assert.equal(g[0].ngay, "2026-12-18"); assert.equal(g[0].soTien, 1500000);
  const [x] = doiSoat(g, HS, 12, 2026);
  assert.equal(bé(x), "a"); assert.equal(x.chon, true);
});
ok("một khoản cho 2 anh em: chia theo phần còn nợ, dư cộng bé đầu", () => {
  const [x] = doiSoat([gd("HSR55Q2 HS7KQ2M T12", 3000000)], HS, 12, 2026);
  assert.deepEqual(x.phan, [{ nguoiId: "a", soTien: 1800000 }, { nguoiId: "b", soTien: 1200000 }]);
  assert.equal(x.chon, true);
  const [y] = doiSoat([gd("hoc phi nguyen gia han va tran minh khoi T12", 2700000)], HS, 12, 2026);
  assert.equal(bé(y), "a,b"); assert.equal(y.cach, "ten");
  const hai = [...HS, { id: "d", ten: "Nguyen Gia Han", ma: "HSABCDE", conNo: 1, daGhi: new Set() }];
  const [z] = doiSoat([gd("Nguyen Gia Han T12")], hai, 12, 2026);
  assert.equal(bé(z), null); assert.match(z.lyDo, /Trùng tên/);
});
ok("một khoản trả nhiều tháng: ghi vào 1 tháng, dư tự sang tháng sau", () => {
  assert.deepEqual(cacThang("hoc phi T10-T12"), [10, 11, 12]);
  assert.deepEqual(cacThang("thang 11 den 1"), [11, 12, 1]);
  const ahead = gd("HSR55Q2 T12 T1", 3000000, "2026-11-28"); // trả trước cuối T11
  assert.equal(doiSoat([ahead], HS, 12, 2026)[0].chon, true);
  assert.match(doiSoat([ahead], HS, 1, 2027)[0].lyDo, /tính vào tháng 12/);
  const behind = gd("HSR55Q2 T10 T11", 3000000, "2026-12-05"); // trả bù trong T12
  assert.equal(doiSoat([behind], HS, 11, 2026)[0].chon, true);
  assert.match(doiSoat([behind], HS, 10, 2026)[0].lyDo, /tính vào tháng 11/);
  const inMonth = doiSoat([gd("HSR55Q2 T12+T1", 3000000)], HS, 12, 2026)[0];
  assert.equal(inMonth.chon, true); assert.match(inMonth.ghiChu, /dư/);
  assert.equal(inMonth.phan[0].soTien, 3000000);
});
ok("gán tay giao dịch không khớp cho 1 bé", () => {
  const [x] = doiSoat([gd("chuyen tien me be")], HS, 12, 2026);
  assert.equal(bé(x), null);
  const y = ganTay(x, HS[1], 12, 2026);
  assert.equal(bé(y), "b"); assert.equal(y.cach, "tay"); assert.equal(y.chon, true);
  const z = ganTay(x, { ...HS[1], daGhi: new Set([x.khoa]) }, 12, 2026);
  assert.equal(z.chon, false); assert.match(z.lyDo, /lần trước/);
});
ok("mẫu Techcombank: dòng Số dư đầu kỳ dưới tiêu đề, cột Số bút toán, dòng Cộng", () => {
  const rows = [
    ["", "", "", "NGÂN HÀNG TMCP KỸ THƯƠNG VIỆT NAM"],
    ["", "Ngày giao dịch (1)\nTransaction Date", "", "", "", "", "Đối tác\nRemitter", "", "Diễn giải\nDetails", "Số bút toán\nTransaction No", "Nợ TKTT\nDebit", "Có TKTT\nCredit", "Số dư (2)\nBalance"],
    ["", "Số dư đầu kỳ/ Opening balance", "", "", "", "", "", "", "", "", "", "", "5,000,000"],
    ["", "16/11/2026", "", "", "", "", "", "", "HSR55Q2 T12 nguyen han", "FT26320000000001\\BNK", "", "1,500,000", "6,500,000"],
    ["", "17/11/2026", "", "", "", "", "NGUYEN VAN A", "", "chuyen tien", "FT26320000000002\\BNK", "200,000", "", "6,300,000"],
    ["", "Cộng phát sinh/Total", "", "", "", "", "", "", "", "", "200,000", "1,500,000", ""],
  ];
  const g = layGiaoDichVao(rows);
  assert.equal(g.length, 1); assert.equal(g[0].ngay, "2026-11-16"); assert.match(g[0].ma, /^FT/);
  assert.equal(doiSoat(g, HS, 12, 2026)[0].chon, true); // ghi T12 dù chuyển trong T11
});
ok("anh em đã đóng đủ cả: chia đều, vẫn hiện đủ tên", () => {
  const hs = [{ ...HS[0], conNo: 0 }, { ...HS[1], conNo: 0 }];
  const [x] = doiSoat([gd("HSR55Q2 HS7KQ2M T12", 3000001)], hs, 12, 2026);
  assert.deepEqual(x.phan, [{ nguoiId: "a", soTien: 1500000 }, { nguoiId: "b", soTien: 1500001 }]);
  assert.equal(x.chon, false);
});
ok("gán tay khoản chuyển ngoài tháng đang xem: không tích sẵn", () => {
  const [x] = doiSoat([gd("chuyen tien", 500000, "2026-12-11")], HS, 1, 2027);
  const y = ganTay(x, HS[1], 1, 2027);
  assert.equal(bé(y), "b"); assert.equal(y.chon, false); assert.match(y.lyDo, /ngoài tháng/);
  assert.equal(ganTay(x, HS[1], 12, 2026).chon, true);
});
const be = (id, ten, conNo) => ({ id, ten, ma: "HS" + id, conNo, daGhi: new Set() });
const GAN = [be("an", "Nguyễn Văn An", 1000000), be("anh", "Nguyễn Văn Anh", 2000000), be("binh", "Trần Bình", 1000000), be("chi", "Trần Chi", 1000000)];
ok("tên gần giống: tiền của bé Văn Anh không chia sang bé Văn An", () => {
  for (const nd of ["NGUYEN VAN ANH dong hoc phi", "NGUYENVANANH dong hoc phi", "nguyen vananh hp"]) {
    const [x] = doiSoat([gd(nd, 2000000)], GAN, 12, 2026);
    assert.deepEqual(x.phan, [{ nguoiId: "anh", soTien: 2000000 }], nd);
  }
  assert.deepEqual(doiSoat([gd("Hocphi NGUYENVANAN T12", 1000000)], GAN, 12, 2026)[0].phan, [{ nguoiId: "an", soTien: 1000000 }]);
  assert.equal(doiSoat([gd("nguyen van anh ck", 1000000)], GAN.slice(0, 1), 12, 2026)[0].phan.length, 0); // trường không có bé Văn Anh
});
ok("tên viết dính với chữ khác: chỉ gợi ý, không tích sẵn", () => {
  const [x] = doiSoat([gd("HOCPHINGUYENVANANT12", 1000000)], GAN, 12, 2026);
  assert.equal(x.phan[0].nguoiId, "an"); assert.equal(x.chon, false); assert.match(x.lyDo, /dính liền/);
});
ok("chuyển 2 lần cho 2 anh em: lần sau trả cho bé còn nợ", () => {
  const r = doiSoat([gd("Tran Binh va Tran Chi lan 1", 1000000, "2026-12-03"), gd("Tran Binh va Tran Chi lan 2", 1000000, "2026-12-04")], GAN, 12, 2026);
  assert.deepEqual(r.map((x) => x.phan[0].nguoiId), ["binh", "chi"]);
});
ok("sao kê dài sang năm khác: T1 năm ngoái không tính cho T1 năm nay", () => {
  const f = (ngay, nd, m, y) => doiSoat([gd(nd, 1000000, ngay)], GAN, m, y)[0];
  const x = f("2026-01-05", "Tran Binh T1", 1, 2027); assert.equal(x.chon, false); assert.match(x.lyDo, /1\/2026/);
  assert.equal(f("2025-12-05", "Tran Binh thang 12", 12, 2026).chon, false);
  for (const [ngay, nd, m, y] of [["2026-12-28", "Tran Binh T1", 1, 2027], ["2027-01-03", "Tran Binh T12", 12, 2026], ["2026-12-05", "Tran Binh T12", 12, 2026]]) assert.equal(f(ngay, nd, m, y).chon, true, ngay);
});
ok("máy khác vừa ghi giao dịch này: không cộng lần nữa", () => {
  const ds = doiSoat([gd("HSR55Q2 T12", 500000), gd("HS7KQ2M T12", 300000)], HS, 12, 2026), rec = { a: { thucThu: 500000, ckDaGhi: [ds[0].khoa] }, b: { thucThu: 100000 } };
  const r = tinhGhiThu(ds, (id) => rec[id]);
  assert.deepEqual([r.boQua, r.tong, r.pairs.map((p) => [p.sid, p.thucThu])], [1, 300000, [["b", 400000]]]);
  // Chưa ai ghi thì ghi đủ; đã ghi từ trước mà người dùng vẫn tự tích thì vẫn ghi.
  assert.equal(tinhGhiThu(ds, () => ({ thucThu: 0 })).tong, 800000);
  const lai = doiSoat([gd("HSR55Q2 T12", 500000)], [{ ...HS[0], daGhi: new Set([ds[0].khoa]) }], 12, 2026);
  assert.equal(lai[0].chon, false); assert.equal(tinhGhiThu(lai, (id) => rec[id]).pairs[0].thucThu, 1000000);
});
