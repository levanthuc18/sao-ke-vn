// saoKe.js — Đọc file sao kê ngân hàng (.xlsx) và dò giao dịch tiền vào với từng người phải đóng.
// Không cần thư viện ngoài: tự giải nén .xlsx (zip) bằng DecompressionStream của trình duyệt.
// So khớp KHÔNG phân biệt hoa thường, có dấu hay không dấu đều khớp ("Nguyễn Hân" = "nguyen han").

export const boDau = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
// Chuẩn hóa để so: chữ thường không dấu, chỉ giữ chữ + số, 1 khoảng trắng giữa các từ.
export const chuan = (s) => boDau(s).replace(/[^a-z0-9]+/g, " ").trim();

/* ---------------- 1. Đọc .xlsx → mảng các dòng (mỗi dòng là mảng ô) ---------------- */

async function inflateRaw(bytes) {
  const ds = new DecompressionStream("deflate-raw");
  const buf = await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();
  return new Uint8Array(buf);
}

// Trả về { "xl/worksheets/sheet1.xml": Uint8Array, ... } (chỉ đọc các tệp cần).
async function moZip(buf, can) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) {
    // File Excel đặt mật khẩu (hoặc .xls đời cũ) có dạng OLE, không phải zip.
    if (u8[0] === 0xd0 && u8[1] === 0xcf && u8[2] === 0x11 && u8[3] === 0xe0) throw new Error("File Excel có mật khẩu hoặc dạng .xls cũ. Hãy mở file rồi lưu lại dạng .xlsx không mật khẩu");
    throw new Error("Không phải file Excel (.xlsx)");
  }
  const soTep = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const out = {};
  let coXlsxTrong = false;
  for (let k = 0; k < soTep; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const flag = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    if (/\.xlsx$/i.test(name)) coXlsxTrong = true;
    if (!can(name)) continue;
    if (flag & 1) throw new Error("File có mật khẩu, hãy mở file rồi lưu lại không mật khẩu");
    const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
    const data = u8.subarray(start, start + csize);
    out[name] = method === 0 ? data : await inflateRaw(data);
  }
  // Ngân hàng (vd Techcombank) gửi sao kê dạng .zip có mật khẩu chứa file .xlsx bên trong.
  if (!Object.keys(out).length && coXlsxTrong) throw new Error("Đây là file nén .zip. Hãy giải nén (nhập mật khẩu ngân hàng gửi nếu có) rồi chọn file .xlsx bên trong");
  return out;
}

const giaiXml = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&amp;/g, "&");
const layChu = (xml) => { let s = ""; const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g; let m; while ((m = re.exec(xml))) s += m[1]; return giaiXml(s); };
const cotSo = (ref) => { const m = /^([A-Z]+)/.exec(ref || ""); if (!m) return -1; let n = 0; for (const ch of m[1]) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };

// Phần thuần (không cần trình duyệt): XML sheet + sharedStrings → dòng.
export function xmlRaDong(sheetXml, sstXml = "") {
  const sst = [];
  const reSi = /<si>([\s\S]*?)<\/si>/g; let m;
  while ((m = reSi.exec(sstXml))) sst.push(layChu(m[1]));
  const rows = [];
  const reRow = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  while ((m = reRow.exec(sheetXml))) {
    const row = [];
    const reC = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g; let c, idx = 0;
    while ((c = reC.exec(m[1]))) {
      const attr = c[1], body = c[2] || "";
      const r = /\br="([A-Z]+\d+)"/.exec(attr); if (r) idx = cotSo(r[1]);
      const t = (/\bt="(\w+)"/.exec(attr) || [])[1];
      const v = (/<v>([\s\S]*?)<\/v>/.exec(body) || [])[1];
      let val = "";
      if (t === "s") val = sst[+v] ?? "";
      else if (t === "inlineStr") val = layChu(body);
      else if (v != null) val = t === "str" || t === "e" || t === "b" ? giaiXml(v) : (isFinite(+v) ? +v : giaiXml(v));
      row[idx++] = val;
    }
    rows.push(Array.from(row, (x) => x ?? ""));
  }
  return rows;
}

export async function docXlsx(buf) {
  const files = await moZip(buf, (n) => n === "xl/sharedStrings.xml" || n === "xl/workbook.xml" || n === "xl/_rels/workbook.xml.rels" || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const dec = new TextDecoder();
  // Lấy sheet đầu tiên theo workbook (không mặc định sheet1 vì có file đặt tên khác).
  let path = Object.keys(files).filter((n) => n.startsWith("xl/worksheets/")).sort()[0];
  try {
    const wb = dec.decode(files["xl/workbook.xml"]), rels = dec.decode(files["xl/_rels/workbook.xml.rels"]);
    const rid = (/<sheet\b[^>]*r:id="([^"]+)"/.exec(wb) || [])[1];
    const tg = rid && (new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*Target="([^"]+)"`).exec(rels) || new RegExp(`<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${rid}"`).exec(rels) || [])[1];
    if (tg) { const full = tg.startsWith("/") ? tg.slice(1) : "xl/" + tg.replace(/^\.\//, ""); if (files[full]) path = full; }
  } catch {}
  if (!path) throw new Error("File không có trang tính nào");
  const sst = files["xl/sharedStrings.xml"] ? dec.decode(files["xl/sharedStrings.xml"]) : "";
  return xmlRaDong(dec.decode(files[path]), sst);
}

/* ---------------- 2. Tìm dòng tiêu đề và lấy giao dịch tiền vào ---------------- */

const laCot = {
  noiDung: (s) => /\b(dien giai|noi dung|mo ta|description|details|remarks?|narrative|transaction details)\b/.test(s),
  co: (s) => /\b(credit|ghi co|phat sinh co|so tien vao|tien vao|so tien co)\b/.test(s) || /^co\b/.test(s),
  no: (s) => /\b(debit|ghi no|phat sinh no|so tien ra|tien ra|so tien no)\b/.test(s) || /^no\b/.test(s),
  ngay: (s) => /\b(ngay|date)\b/.test(s),
  ma: (s) => /\b(so but toan|so tham chieu|ma giao dich|so giao dich|reference|ref no|transaction no|so ct)\b/.test(s),
};

export function soTien(v) {
  if (typeof v === "number") return v;
  let s = String(v ?? "").trim();
  if (!s) return 0;
  s = s.replace(/[.,]\d{2}$/, ""); // bỏ phần lẻ ",00" / ".00"
  const n = Number(s.replace(/[^\d-]/g, ""));
  return isFinite(n) ? n : 0;
}

const p2 = (n) => String(n).padStart(2, "0");
export function ngayGD(v) {
  if (typeof v === "number" && v > 20000 && v < 80000) { // số ngày kiểu Excel
    const d = new Date(Math.round((v - 25569) * 86400000));
    return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
  }
  const m = /(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/.exec(String(v ?? ""));
  if (m) return `${m[3]}-${p2(m[2])}-${p2(m[1])}`;
  const m2 = /(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? ""));
  return m2 ? `${m2[1]}-${m2[2]}-${m2[3]}` : "";
}

// rows → [{ ngay, soTien, noiDung, ma }] chỉ giao dịch tiền VÀO.
export function layGiaoDichVao(rows) {
  for (let h = 0; h < Math.min(rows.length, 60); h++) {
    // Tiêu đề có thể nằm trên 1 hoặc 2 dòng (dòng tiếng Việt + dòng tiếng Anh) → ghép 2 dòng.
    const hd = (rows[h] || []).map((x, i) => chuan(`${x} ${(rows[h + 1] || [])[i] ?? ""}`));
    const tim = (f) => hd.findIndex((s) => s && f(s));
    const cND = tim(laCot.noiDung), cCo = hd.findIndex((s, i) => s && laCot.co(s) && !laCot.noiDung(s) && i !== cND);
    if (cND < 0 || cCo < 0) continue;
    const cNgay = tim(laCot.ngay), cMa = tim(laCot.ma);
    const out = [];
    for (let i = h + 1; i < rows.length; i++) {
      const r = rows[i] || [];
      const tien = soTien(r[cCo]);
      const nd = String(r[cND] ?? "").trim();
      if (!(tien > 0) || !nd) continue;
      out.push({ ngay: cNgay >= 0 ? ngayGD(r[cNgay]) : "", soTien: tien, noiDung: nd, ma: cMa >= 0 ? String(r[cMa] ?? "").trim() : "" });
    }
    return out;
  }
  throw new Error("Không tìm thấy cột Diễn giải / Số tiền ghi có trong file");
}

/* ---------------- 3. Dò giao dịch với từng người ---------------- */

// Khóa nhận diện 1 giao dịch, để tải lại cùng sao kê không bị ghi thu 2 lần.
const DA_GHI = "Đã ghi thu lần trước";
export const khoaGD = (g) => g.ma ? `ma:${g.ma}` : `${g.ngay}|${g.soTien}|${chuan(g.noiDung).replace(/ /g, "").slice(0, 40)}`;

// Các tháng ghi trong nội dung: "T12", "thang 12", "T11+T12", khoảng "T10-T12" / "thang 11 den 1".
export function cacThang(noiDung) {
  const s = boDau(noiDung), out = new Set();
  const ok = (n) => n >= 1 && n <= 12;
  const reKhoang = /\b(?:t|thang)\s?(\d{1,2})\s*(?:-|den|toi)\s*(?:t|thang)?\s?(\d{1,2})\b/g; let m;
  while ((m = reKhoang.exec(s))) {
    let a = +m[1]; const b = +m[2];
    if (!ok(a) || !ok(b)) continue;
    for (let k = 0; k < 12; k++) { out.add(a); if (a === b) break; a = a % 12 + 1; }
  }
  const reDon = /\b(?:t|thang)\s?(\d{1,2})(?!\d)/g;
  while ((m = reDon.exec(s))) if (ok(+m[1])) out.add(+m[1]);
  return [...out];
}

// Tháng sẽ ghi khoản này: tháng chuyển nếu nội dung có ghi; không thì tháng ghi trong nội dung gần tháng chuyển nhất
// (trả trước T12+T1 vào cuối T11 → ghi T12, phần dư tự chuyển sang T1; trả bù T10+T11 vào T12 → ghi T11, nợ T10 đã cộng dồn vào T11).
function thangGhi(ms, thangChuyen) {
  if (!ms.length) return thangChuyen || null;
  if (!thangChuyen || ms.includes(thangChuyen)) return thangChuyen || ms[0];
  const kc = (x) => { const d = Math.abs(x - thangChuyen); return Math.min(d, 12 - d); };
  return [...ms].sort((a, b) => kc(a) - kc(b))[0];
}

// Tháng `th` ghi trong nội dung là của năm nào: lấy năm gần ngày chuyển nhất (chuyển 28/12/2026 ghi "T1" → 2027-01; chuyển 05/01/2026 → 2026-01).
export function ymCuaThang(th, ngay) {
  if (!ngay) return null;
  const y = +ngay.slice(0, 4), m = +ngay.slice(5, 7), lech = ((th - m + 18) % 12) - 6, k = y * 12 + (m - 1) + lech;
  return `${Math.floor(k / 12)}-${p2(k % 12 + 1)}`;
}

// Chia 1 khoản cho nhiều người (vd anh chị em, nhiều phòng trọ): lần lượt trả đủ phần còn nợ của từng người, dư thì cộng vào người đầu.
export function chiaTien(tien, dsHS) {
  if (dsHS.length > 1 && !dsHS.some((h) => (h.conNo || 0) > 0)) { // mọi người đều đã đủ (vd trả trước) → chia đều
    const moi = Math.floor(tien / dsHS.length);
    return dsHS.map((h, i) => ({ nguoiId: h.id, soTien: i === dsHS.length - 1 ? tien - moi * (dsHS.length - 1) : moi }));
  }
  let con = tien;
  const phan = dsHS.map((h) => { const a = Math.min(con, Math.max(0, h.conNo || 0)); con -= a; return { nguoiId: h.id, soTien: a }; });
  phan[0].soTien += con;
  const co = phan.filter((p) => p.soTien > 0);
  return co.length ? co : [phan[0]];
}

// ten (viết liền) có đúng bằng một hay nhiều chữ liền nhau trong s không: "nguyenvan an" khớp "nguyenvanan", "nguyenvananh" thì không.
function tronTu(s, ten) {
  const tu = s.split(" ");
  for (let i = 0; i < tu.length; i++) { let g = ""; for (let j = i; j < tu.length && g.length < ten.length; j++) { g += tu[j]; if (g === ten) return true; } }
  return false;
}

// Xếp trạng thái (tích sẵn hay không, lý do) cho 1 giao dịch đã biết của ai.
function danhGia(kq, dsHS, month, ymXem) {
  kq.lyDo = ""; kq.chon = false;
  if (dsHS.some((h) => h.daGhi && h.daGhi.has(kq.khoa))) { kq.lyDo = DA_GHI; return kq; }
  const tg = kq.thangGhi;
  if (kq.cacThang.length) {
    const ymTg = ymCuaThang(tg, kq.ngay);
    if (tg === month && ymTg && ymTg !== ymXem) { kq.lyDo = `Của tháng ${tg}/${ymTg.slice(0, 4)}`; return kq; } // sao kê dài sang năm khác
    if (tg !== month) { kq.lyDo = kq.cacThang.length > 1 ? `Trả T${kq.cacThang.join(", T")}, tính vào tháng ${tg}` : `Ghi tháng ${tg}`; return kq; }
  } else if (kq.ngay && kq.ngay.slice(0, 7) !== ymXem) { kq.lyDo = kq.cach === "tay" ? "Chuyển ngoài tháng này, xem đã ghi ở tháng khác chưa" : "Chuyển ngoài tháng này"; return kq; }
  if (!dsHS.some((h) => h.conNo > 0) && kq.cach !== "tay") { kq.lyDo = dsHS.length > 1 ? "Những người này đã đóng đủ" : "Đã đóng đủ"; return kq; }
  kq.chon = true;
  return kq;
}

/** Mã mặc định: "HS" + 5 chữ/số (bỏ 0 O 1 I L cho khỏi đọc nhầm), vd HS7KQ2M. Mã dạng khác thì truyền { mauMa: /phong\d{3}/ } (viết thường). */
export const MAU_MA = /hs[2-9a-hj-km-np-z]{5}/;

/**
 * gd: giao dịch từ layGiaoDichVao. hs: [{ id, ten, ma, conNo, daGhi: Set khóa đã ghi }]
 * month/year: tháng đang xem. Mỗi giao dịch trả kèm: phan [{nguoiId, soTien}] (rỗng = không khớp),
 * cach ("ma" | "ten" | "tay"), chon (tích sẵn?), lyDo, ghiChu, thangGhi.
 */
export function doiSoat(gd, hs, month, year, { mauMa = MAU_MA } = {}) {
  const theoMa = new Map(hs.filter((h) => h.ma).map((h) => [h.ma.toLowerCase(), h]));
  const tenDu = hs.map((h) => ({ h, ten: chuan(h.ten) })).filter((x) => x.ten.split(" ").length >= 2);
  const ymXem = `${year}-${p2(month)}`;
  const con = new Map(hs.map((h) => [h.id, h.conNo || 0])); // còn nợ sau các giao dịch đã tích sẵn ở trên
  return gd.map((g) => {
    const s = chuan(g.noiDung), dinh = s.replace(/ /g, "");
    const ms = cacThang(g.noiDung);
    const kq = { ...g, khoa: khoaGD(g), phan: [], cach: null, chon: false, lyDo: "", ghiChu: "" };
    // 1) Mã riêng — ngân hàng có thể bỏ khoảng trắng nên dò trên chuỗi dính liền. Nhiều mã = trả chung cho nhiều người.
    let dsHS = [];
    const reMa = new RegExp(mauMa.source, "g"); let m;
    while ((m = reMa.exec(dinh))) {
      const h = theoMa.get(m[0]);
      if (h) {
        if (!dsHS.includes(h)) dsHS.push(h);
        const sau = /^t(\d{1,2})(?!\d)/.exec(dinh.slice(m.index + m[0].length)); // "hs7kq2mt12" (dính liền)
        if (sau && +sau[1] >= 1 && +sau[1] <= 12 && !ms.includes(+sau[1])) ms.push(+sau[1]);
        reMa.lastIndex = m.index + m[0].length;
      } else reMa.lastIndex = m.index + 1;
    }
    if (dsHS.length) kq.cach = "ma";
    // 2) Không có mã → dò họ tên đầy đủ. Nhiều tên khác nhau = trả chung; 2 người cùng tên thì không đoán.
    else {
      // Tên viết tách từng chữ → chắc chắn. Tên viết dính liền ("NGUYENVANAN") → phải trọn đầu đuôi, kẻo "…VANANH" bị nhận là "…Văn An".
      // Dính cả với chữ khác ("HOCPHINGUYENVANAN") → chỉ gợi ý, không tích sẵn.
      let khop = tenDu.filter((x) => ` ${s} `.includes(` ${x.ten} `) || (x.ten.length >= 8 && tronTu(s, x.ten.replace(/ /g, ""))));
      let doan = false;
      if (!khop.length) { khop = tenDu.filter((x) => x.ten.length >= 8 && ` ${s} `.split(" ").some((tu) => tu.includes(x.ten.replace(/ /g, "")))); doan = khop.length > 0; }
      // Tên nằm gọn trong tên dài hơn cũng đang khớp ("Văn An" trong "Văn An Khang") → chỉ lấy tên dài.
      khop = khop.filter((x) => !khop.some((y) => y.ten.length > x.ten.length && y.ten.replace(/ /g, "").includes(x.ten.replace(/ /g, "")) && s.replace(/ /g, "").split(y.ten.replace(/ /g, "")).every((p) => !p.includes(x.ten.replace(/ /g, "")))));
      const dem = {}; khop.forEach((x) => { dem[x.ten] = (dem[x.ten] || 0) + 1; });
      const trung = Object.values(dem).some((c) => c > 1);
      if (trung) kq.lyDo = `Trùng tên ${khop.length} người`;
      else if (khop.length) { dsHS = khop.map((x) => x.h); kq.cach = "ten"; kq.doan = doan; }
    }
    kq.cacThang = ms;
    kq.thangGhi = thangGhi(ms, g.ngay ? +g.ngay.slice(5, 7) : null) || month;
    if (!dsHS.length) return kq;
    kq.phan = chiaTien(g.soTien, dsHS.map((h) => ({ ...h, conNo: con.get(h.id) }))); // trừ dần: chuyển làm 2 lần thì lần sau trả cho người còn nợ
    if (ms.length > 1) kq.ghiChu = `trả T${ms.join(", T")}, phần dư tính sang tháng sau`;
    danhGia(kq, dsHS, month, ymXem);
    if (kq.doan && kq.chon) { kq.chon = false; kq.lyDo = "Tên viết dính liền, xem lại đúng người chưa"; }
    if (kq.chon) kq.phan.forEach((p) => con.set(p.nguoiId, (con.get(p.nguoiId) || 0) - p.soTien));
    return kq;
  });
}

// Gán tay 1 giao dịch cho 1 người (giao dịch không khớp, trùng tên…). Cả khoản tính cho người đó.
export function ganTay(kq, h, month, year) {
  const x = { ...kq, phan: [{ nguoiId: h.id, soTien: kq.soTien }], cach: "tay", thangGhi: month, cacThang: [] };
  return danhGia(x, [h], month, `${year}-${p2(month)}`);
}

/** Các giao dịch đã chọn → số phải ghi cho từng người, tính trên phiếu ĐANG HIỆN. recCua(id) = phiếu { thucThu, ckDaGhi } của người đó.
 *  ⛔ Danh sách dò từ trước có thể đã cũ: máy khác vừa ghi giao dịch này rồi thì bỏ qua, cộng nữa là thu gấp đôi.
 *  Giao dịch đã báo "ghi lần trước" mà người dùng vẫn tự tích thì theo ý người dùng. */
export function tinhGhiThu(ds, recCua) {
  const nhom = {}; let boQua = 0, tong = 0;
  ds.forEach((x) => {
    let co = false;
    x.phan.forEach((p) => {
      const rec = recCua(p.nguoiId); if (!rec) return;
      if (x.lyDo !== DA_GHI && (rec.ckDaGhi || []).includes(x.khoa)) return;
      const g = (nhom[p.nguoiId] ||= { rec, tien: 0, khoa: [] }); g.tien += p.soTien; g.khoa.push(x.khoa); tong += p.soTien; co = true;
    });
    if (!co) boQua++;
  });
  return { boQua, tong, pairs: Object.entries(nhom).map(([sid, g]) => ({ sid, thucThu: (g.rec.thucThu || 0) + g.tien, ckDaGhi: [...(g.rec.ckDaGhi || []), ...g.khoa].slice(-60) })) };
}
