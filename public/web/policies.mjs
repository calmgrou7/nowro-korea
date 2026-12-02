// Privacy notice and terms shared by the v3 and v4 homepages.
// Status: working draft based on what the code actually does. It must be
// reviewed before it is published as the final policy. Values in [brackets]
// are placeholders the operator must fill in.
export const POLICY_VERSION = "2026-12-02-draft";
export const CONTACT = {
  // No public email has been provided yet; the phone number is the contact point.
  email: "",
  phone: "010-8950-6400",
  company: { ko: "채움파트너스", en: "Chaeum Partners" },
  officer: { ko: "이헌영 (대표, 개인정보 보호책임자)", en: "Lee Heonyoung (Representative, Privacy Officer)" },
  registration: "610-25-24495",
  address: { ko: "부산광역시 서구 보수대로 141, 401호", en: "Unit 401, 141 Bosu-daero, Seo-gu, Busan, Republic of Korea" },
  replyDays: 10,
};
export function businessLine(en) {
  const l = en ? "en" : "ko";
  return en
    ? `${CONTACT.company.en} · Representative ${CONTACT.officer.en.split(" (")[0]} · Business reg. no. ${CONTACT.registration} · ${CONTACT.address.en} · Tel ${CONTACT.phone}`
    : `${CONTACT.company.ko} · 대표 이헌영 · 사업자등록번호 ${CONTACT.registration} · ${CONTACT.address.ko} · 전화 ${CONTACT.phone}`;
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const rows = (list) => "<div class=\"table-wrap\"><table><tbody>" + list.map((r) => "<tr>" + r.map((c, i) => (i ? "<td>" : "<th scope=\"row\">") + esc(c) + (i ? "</td>" : "</th>")).join("") + "</tr>").join("") + "</tbody></table></div>";

export function policyHtml(view, en) {
  const t = (ko, e) => (en ? e : ko);
  const draft = "<p class=\"notice\">" + t("초안입니다 · 법률 검토 후 확정됩니다 · 버전 ", "Draft · to be finalised after legal review · version ") + POLICY_VERSION + "</p>";
  const contact = "<h2>" + t("문의와 권리 행사", "Contact and your rights") + "</h2><p>" +
    t("열람·정정·삭제·처리정지, 동의 철회는 아래로 요청하세요. ", "Ask for access, correction, deletion, restriction or to withdraw consent here. ") +
    t("영업일 기준 " + CONTACT.replyDays + "일 안에 답합니다.", "We reply within " + CONTACT.replyDays + " business days.") + "</p>" +
    rows([
      [t("전화", "Phone"), CONTACT.phone],
      ...(CONTACT.email ? [[t("이메일", "Email"), CONTACT.email]] : []),
      [t("개인정보 보호책임자", "Privacy officer"), en ? CONTACT.officer.en : CONTACT.officer.ko],
      [t("상호", "Company"), en ? CONTACT.company.en : CONTACT.company.ko],
      [t("사업자등록번호", "Business registration no."), CONTACT.registration],
      [t("주소", "Address"), en ? CONTACT.address.en : CONTACT.address.ko],
    ]);
  if (view === "privacy")
    return "<article class=\"article policy\">" + draft +
      "<h2>" + t("수집하는 정보와 이유", "What we collect and why") + "</h2>" +
      rows([
        [t("이메일, 로그인 식별자", "Email, sign-in identifier"), t("회원 로그인(이메일 인증번호 또는 Google). 탈퇴 시 삭제", "Account sign-in (email code or Google). Deleted when you close the account")],
        [t("저장한 코스, 쿠폰, 스탬프", "Saved routes, coupons, stamps"), t("서비스 제공. 직접 삭제하거나 탈퇴 시 삭제", "To provide the service. Deleted by you or when you close the account")],
        [t("출발 위치(GPS)", "Start location (GPS)"), t("선택 사항. 위치 동의를 한 경우에만 저장하고, 동의를 철회하면 저장된 좌표를 동네 중심점으로 바꿉니다. 동의하지 않으면 동네를 직접 고릅니다", "Optional. Stored only with location consent; withdrawing replaces stored coordinates with the district centre. Without consent you pick a district")],
        [t("이용 통계(선택)", "Usage statistics (optional)"), t("분석 동의 시에만 기록. 철회하면 즉시 삭제", "Recorded only with analytics consent; deleted when withdrawn")],
        [t("동의 기록", "Consent records"), t("동의·철회 시각과 문구 버전을 증빙으로 보관", "Time and policy version of each grant and withdrawal, kept as proof")],
        [t("업체 신청 정보", "Business applications"), t("상호, 담당자 연락처, 주소, 사업자등록증 이미지, 매장 사진. 심사에만 사용하고 등록증과 연락처는 공개하지 않음", "Business name, contact, address, registration certificate image, shop photos. Used for review only; the certificate and contacts are never published")],
      ]) +
      "<h2>" + t("매장에 제공하는 정보", "What shops see") + "</h2><p>" + t("쿠폰을 쓸 때 매장은 쿠폰 사용 가능 여부만 확인합니다. 이름, 연락처, 이동 경로는 매장에 제공하지 않습니다.", "When you use a coupon the shop only sees whether it is valid. Your name, contact details and movements are not shared with shops.") + "</p>" +
      "<h2>" + t("처리를 맡기는 곳", "Service providers") + "</h2>" +
      rows([
        ["Supabase", t("로그인·인증 메일", "Sign-in and verification email")],
        ["Render", t("서버 호스팅", "Server hosting")],
        ["Google", t("Google 로그인을 고른 경우", "Only if you choose Google sign-in")],
        [t("한국관광공사 등 공공데이터", "Public tourism data (KTO etc.)"), t("관광 정보를 받아오기만 하고 개인정보를 보내지 않음", "We only receive tourism data; no personal data is sent")],
      ]) +
      "<p>" + t("국외 이전 여부와 국가, 보관 기간은 법률 검토 후 이 표에 확정합니다.", "Whether data leaves Korea, the countries and retention periods will be confirmed here after legal review.") + "</p>" +
      "<h2>" + t("만 14세 미만", "Children under 14") + "</h2><p>" + t("만 14세 미만은 회원가입을 할 수 없습니다.", "Children under 14 cannot create an account.") + "</p>" +
      contact + "</article>";
  if (view === "terms")
    return "<article class=\"article policy\">" + draft +
      "<h2>" + t("서비스 범위", "What NOWRO does") + "</h2><p>" + t("나우로는 부산의 행사·관광지·제휴 매장 정보를 모아 코스로 추천합니다. 행사 일정, 영업 여부, 가격은 제공처 사정으로 바뀔 수 있으니 방문 전 확인하세요.", "NOWRO combines Busan events, sights and partner shops into suggested routes. Event dates, opening hours and prices can change, so check with the provider before you go.") + "</p>" +
      "<h2>" + t("정보 출처", "Sources") + "</h2><p>" + t("관광 정보는 한국관광공사 TourAPI, 부산광역시 공공데이터, KOPIS 등에서 받아오며 각 항목에 출처와 확인 시각을 표시합니다.", "Tourism data comes from the Korea Tourism Organization TourAPI, Busan open data and KOPIS. Each item shows its source and when it was checked.") + "</p>" +
      "<h2>" + t("쿠폰", "Coupons") + "</h2><p>" + t("쿠폰 조건(할인, 기간, 시간, 최소 주문, 수량, 중복 사용)은 매장이 정하고 매장이 할인을 제공합니다. 매장 휴업이나 품절로 쓰지 못한 쿠폰은 문의 창구로 알려주세요.", "Coupon terms (discount, dates, hours, minimum order, quantity, combining) are set by each shop, which also provides the discount. Tell us through the contact below if a closed shop or sold-out item stopped you using one.") + "</p>" +
      "<h2>" + t("제휴 매장", "Partner shops") + "</h2><p>" + t("매장은 심사를 거쳐 등록되며, 허위 정보나 권리 침해가 확인되면 노출을 중단할 수 있습니다. 유료로 노출되는 매장에는 '광고'를 표시합니다.", "Shops are listed after review and can be hidden if information is false or infringes rights. Paid placements are labelled as ads.") + "</p>" +
      contact + "</article>";
  return "<article class=\"article policy\">" + contact + "<p>" + t("문제가 있는 정보는 각 항목의 '문제 신고'로 알려주세요.", "Use 'Report a problem' on any item to flag wrong information.") + "</p></article>";
}
