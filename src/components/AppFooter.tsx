/**
 * 하단 사업자 정보 footer — 토스페이먼츠(PG) 카드사 심사 필수 표기.
 * 당근 · 네이버 부동산 스타일과 어울리게 작고 단정한 회색 텍스트로만 표시한다.
 * 통신판매업 신고번호는 발급 후 교체한다.
 */
export const BUSINESS_INFO = {
  name: '피씨라인',
  representative: '박규태',
  registrationNumber: '560-09-03220',
  address: '경기도 의정부시 범골로82번길 52, 203호(의정부동)',
  contact: '010-3333-6024',
  mailOrderNumber: '신고 진행 중',
} as const;

export function AppFooter() {
  return (
    <footer className="app-footer" aria-label="사업자 정보">
      <p className="app-footer-line">
        <span>상호 {BUSINESS_INFO.name}</span>
        <span aria-hidden="true">·</span>
        <span>대표자 {BUSINESS_INFO.representative}</span>
        <span aria-hidden="true">·</span>
        <span>사업자등록번호 {BUSINESS_INFO.registrationNumber}</span>
        <span aria-hidden="true">·</span>
        <span>통신판매업 신고번호 {BUSINESS_INFO.mailOrderNumber}</span>
      </p>
      <p className="app-footer-line">
        <span>사업장 소재지 {BUSINESS_INFO.address}</span>
        <span aria-hidden="true">·</span>
        <span>고객문의 {BUSINESS_INFO.contact}</span>
      </p>
    </footer>
  );
}
