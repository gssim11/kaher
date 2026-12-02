// 대한건강운동재활협회 · 진위확인 일일 요약 메일 (Vercel Cron + Resend)
// 매일 1회 자동 실행되어 전날(한국시간) 진위확인 조회 요약을 이메일로 보냅니다.
// 필요한 환경변수(Vercel > Settings > Environment Variables):
//   - RESEND_API_KEY : Resend 대시보드의 API 키
//   - CRON_SECRET    : 아무 임의 문자열(무단 호출 방지용)
//   - RECIPIENT_EMAIL(선택) : 받는 주소. 미설정 시 jjangdal@naver.com
// 2026-12-02 보강: 미등록(위조의심) 조회가 있으면 번호 목록을 함께 보냅니다.
//   목록은 Supabase 함수 verify_daily_notfound 가 '번호 모양' 입력만 돌려줍니다
//   (이름·전화번호 등 다른 입력은 건수만). 함수가 없으면 목록 없이 건수만 보냅니다.

const SUPABASE_URL = "https://ribzwzkejsdvkrpbyppc.supabase.co";
const SUPABASE_ANON = "sb_publishable_ZTzC775HUWiTqB5VX2Th0w_b82IaNQf";
const HEAD = { apikey: SUPABASE_ANON, Authorization: "Bearer " + SUPABASE_ANON };

function rpc(name, body) {
  return fetch(SUPABASE_URL + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: Object.assign({ "Content-Type": "application/json" }, HEAD),
    body: JSON.stringify(body)
  });
}
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

module.exports = async (req, res) => {
  // 무단 호출 방지: CRON_SECRET 설정 시 Vercel Cron 요청만 허용
  if (process.env.CRON_SECRET && req.headers.authorization !== "Bearer " + process.env.CRON_SECRET) {
    return res.status(401).json({ error: "unauthorized" });
  }
  const RECIPIENT = process.env.RECIPIENT_EMAIL || "jjangdal@naver.com";
  try {
    // 전날(한국시간 KST) 날짜 계산
    const kst = new Date(Date.now() + 9 * 3600 * 1000);
    kst.setUTCDate(kst.getUTCDate() - 1);
    const day = kst.toISOString().slice(0, 10);

    // 1) 집계 숫자 (개인정보 없음)
    const r = await rpc("verify_daily_summary", { day });
    const data = await r.json();
    const s = Array.isArray(data) ? (data[0] || {}) : (data || {});
    const total = Number(s.total || 0), found = Number(s.found || 0), notFound = Number(s.not_found || 0);

    // 2) 미등록 번호 목록 — 없거나 실패하면 null
    let nf = null;
    if (notFound > 0) {
      try {
        const nr = await rpc("verify_daily_notfound", { day });
        if (nr.ok) {
          const j = await nr.json();
          nf = Array.isArray(j) ? (j[0] || null) : j;
          if (nf && !Array.isArray(nf.serials)) nf = null;
        }
      } catch (e) { nf = null; }
    }

    // 3) 현재 등록된 증서 수 (공개표 건수)
    let registered = null;
    try {
      const cr = await fetch(SUPABASE_URL + "/rest/v1/public_certificates?select=serial", {
        headers: Object.assign({ Prefer: "count=exact", Range: "0-0" }, HEAD)
      });
      const m = /\/(\d+)\s*$/.exec(cr.headers.get("content-range") || "");
      if (m) registered = Number(m[1]);
    } catch (e) { registered = null; }

    const warn = notFound > 0
      ? '<p style="margin:14px 0 10px;padding:12px 14px;background:#fdeceb;border:1px solid #f1b6ae;border-radius:8px;color:#922b21;"><b>⚠ 위조의심(미등록 번호) 조회 ' + notFound + '건</b> — 발급 기록에 없는 번호로 조회가 있었습니다.</p>'
      : '<p style="margin:14px 0;color:#1f8a4c;">✅ 위조의심 조회 없음</p>';

    let list = "";
    if (notFound > 0 && nf) {
      const rows = nf.serials.map((x) =>
        '<tr>' +
        '<td style="padding:7px 0;border-top:1px solid #f3d6d2;font-family:Consolas,Menlo,monospace;font-weight:bold;color:#1c2430;">' + esc(x.serial) + '</td>' +
        '<td style="padding:7px 0;border-top:1px solid #f3d6d2;text-align:right;">' + Number(x.n || 0) + '회</td>' +
        '<td style="padding:7px 0 7px 12px;border-top:1px solid #f3d6d2;text-align:right;color:#667;">' + esc(x.first_at || "") + '</td>' +
        '</tr>').join("");
      const other = Number(nf.other || 0);
      list =
        '<div style="margin:0 0 6px;padding:14px;border:1px solid #f1b6ae;border-radius:8px;">' +
        '<p style="margin:0 0 6px;font-weight:bold;color:#922b21;">미등록 번호 <span style="font-weight:normal;color:#667;font-size:13px;">(조회 횟수 · 첫 조회 시각)</span></p>' +
        (rows ? '<table style="width:100%;border-collapse:collapse;font-size:14px;">' + rows + '</table>' : '') +
        (nf.more ? '<p style="margin:6px 0 0;font-size:12.5px;color:#667;">그 밖에 ' + Number(nf.more) + '개 번호가 더 있습니다.</p>' : '') +
        (other ? '<p style="margin:8px 0 0;font-size:13px;color:#667;">번호 형식이 아닌 입력 ' + other + '건 — 개인정보 보호를 위해 내용은 표시하지 않습니다.</p>' : '') +
        '<p style="margin:10px 0 0;font-size:12.5px;line-height:1.65;color:#556;">확인 순서: ① 새로 발급했는데 온라인 등록을 빠뜨린 증서인지 ② 등록된 번호와 한두 글자 다른 오타인지 ③ 둘 다 아니면 위조 가능성이 있으니 증서를 낸 사람에게 원본 확인을 요청하세요.</p>' +
        '</div>';
    } else if (notFound > 0) {
      list = '<p style="margin:0 0 6px;font-size:12.5px;color:#667;">미등록 번호 목록은 Supabase 대시보드 › Table Editor › verify_logs 에서 확인할 수 있습니다.</p>';
    }

    const html =
      '<div style="font-family:Apple SD Gothic Neo,Malgun Gothic,sans-serif;max-width:520px;margin:auto;color:#1c2430;">' +
      '<div style="background:#16385c;color:#fff;padding:18px 20px;border-radius:10px 10px 0 0;">' +
      '<h2 style="margin:0;font-size:17px;">대한건강운동재활협회</h2>' +
      '<div style="font-size:12px;opacity:.85;">자격증 진위확인 · 일일 요약</div></div>' +
      '<div style="border:1px solid #dde3ec;border-top:none;border-radius:0 0 10px 10px;padding:20px;">' +
      '<p style="margin:0 0 10px;color:#667;">대상일자: <b>' + day + '</b> (한국시간 기준)</p>' +
      '<table style="width:100%;border-collapse:collapse;font-size:15px;">' +
      '<tr><td style="padding:8px 0;color:#667;">총 진위확인 조회</td><td style="text-align:right;font-weight:bold;">' + total + ' 건</td></tr>' +
      '<tr><td style="padding:8px 0;color:#667;">정상(발급 확인)</td><td style="text-align:right;font-weight:bold;color:#1f8a4c;">' + found + ' 건</td></tr>' +
      '<tr><td style="padding:8px 0;color:#667;">미등록(위조의심)</td><td style="text-align:right;font-weight:bold;color:#c0392b;">' + notFound + ' 건</td></tr>' +
      (registered != null ? '<tr><td style="padding:8px 0;color:#667;">현재 등록된 증서</td><td style="text-align:right;font-weight:bold;">' + registered + ' 건</td></tr>' : '') +
      '</table>' + warn + list +
      '<p style="font-size:12px;color:#8a94a3;margin-top:16px;line-height:1.6;">본 메일은 자동 발송되었습니다. 조회 기록 원본은 Supabase 대시보드 › Table Editor › verify_logs 에 있습니다.</p>' +
      '</div></div>';

    const emailBody = JSON.stringify({
      from: "KAHER <onboarding@resend.dev>",
      to: [RECIPIENT],
      subject: "[KAHER] 자격증 진위확인 일일요약 (" + day + ")" + (notFound > 0 ? " · 미등록 " + notFound + "건" : ""),
      html
    });
    const er = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json; charset=utf-8" },
      // 한글(멀티바이트) 본문을 UTF-8 바이트로 인코딩해 전송 (ByteString 오류 방지)
      body: new TextEncoder().encode(emailBody)
    });
    const eb = await er.json();
    return res.status(200).json({ ok: true, day, total, found, notFound, listed: nf ? nf.serials.length : null, registered, email: eb });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e) });
  }
};
