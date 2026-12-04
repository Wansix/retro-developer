// Each rule is a predicate and its return value. The same rule is compiled for all
// three editors; the receipt examples below independently specify expected results.
function job(id, title, contract, hint, args, rules, examples) {
  const branches = rules.slice(0, -1);
  const fallback = rules.at(-1);
  const lines = (python) => [...branches.flatMap(([when, result]) => python
    ? ["if " + when + ":", "    return " + result]
    : ["if (" + when + ") {", "    return " + result + ";", "}"]),
    "return " + fallback + (python ? "" : ";")];
  const cases = examples.map(([a, b, expected]) => ({ args: [a, b], expected }));
  return {
    id, title, contract, brief: contract, hint, signature: id.replaceAll("-", "_") + "(" + args + ")",
    difficulty: "beginner", minutes: 35, tags: ["주문", "계산"],
    solution: lines(true), variants: { javascript: { solution: lines(false) },
      cpp: { args: ["int", "int"], result: "int", solution: lines(false) } },
    generate: () => ({ public: cases.slice(0, 2), hidden: cases.slice(2) }),
  };
}

const opening = [
  job("basket-pairs","두 개들이 묶음 주문","묶음 수 packs에 한 묶음의 낱개 수 units를 곱해 영수증에 총수량을 찍으세요.","3묶음에 2개씩이면 6개예요.","packs, units",["packs * units"],[[3,2,6],[1,6,6],[4,3,12],[0,2,0]]),
  job("cash-change","계산대 거스름돈","받은 현금 cash에서 결제액 price를 빼고 돌려줄 금액을 구하세요.","5,000원을 받고 3,200원을 결제하면 얼마를 돌려주죠?","cash, price",["cash - price"],[[5000,3200,1800],[900,900,0],[10000,7500,2500],[800,0,800]]),
  job("loose-items","상자에 못 담은 상품","상품 count개를 한 상자에 size개씩 담습니다. 꽉 찬 상자를 보내고 남은 낱개 수를 구하세요. size는 1 이상이에요.","나머지를 구하는 기호는 %예요.","count, size",["count % size"],[[8,3,2],[12,4,0],[2,5,2],[0,4,0]]),
  job("deposit-slip","예약금 영수증","예약금 paid와 오늘 추가로 낸 금액 today를 합쳐 지금까지 받은 금액을 찍으세요.","두 번에 나눠 받은 돈이에요.","paid, today",["paid + today"],[[1000,2500,3500],[700,0,700],[0,900,900],[1500,2300,3800]]),
];
const demo = [
  job("member-cap","회원 할인 한도","회원 할인액은 적립액 credit과 한도 cap 중 작은 값이에요. 사용 가능한 할인액을 시연하세요.","한도가 적립액보다 작은 주문도 확인하세요.","credit, cap",[["credit < cap","credit"],"cap"],[[700,500,500],[200,500,200],[500,500,500],[0,200,0]]),
  job("sample-bonus","시연용 사은품 수량","상품 count개를 사면 기본 샘플 1개, 기준 goal개 이상 사면 샘플 2개입니다. 빈 주문에는 주지 마세요.","0개, 기준 미만, 기준 이상으로 나눠 보세요.","count, goal",[["count == 0","0"],["count >= goal","2"],"1"],[[3,3,2],[2,3,1],[0,3,0],[5,2,2]]),
  job("showroom-points","회원 시연 포인트","행사 회원 tier가 2 이상이면 기본 포인트 points를 두 배, 탈퇴 회원 tier가 0이면 0으로 표시하세요.","일반 회원의 포인트는 그대로예요.","points, tier",[["tier == 0","0"],["tier >= 2","points * 2"],"points"],[[30,2,60],[30,1,30],[20,0,0],[0,3,0]]),
  job("display-bundle","시연대 묶음 가격","수량 qty가 3개 이상이면 개당 100원씩 할인합니다. 단가 price는 100원 이상이에요. 결제 총액을 표시하세요.","할인액도 수량만큼 적용해요.","price, qty",[["qty >= 3","(price - 100) * qty"],"price * qty"],[[500,3,1200],[500,2,1000],[100,5,0],[700,0,0]]),
];
const pickup = [
  job("counter-stock","수령대에서 내줄 수량","주문량 ordered와 매장 재고 stock을 보고 지금 손님에게 내줄 수 있는 수량을 계산하세요.","재고가 더 적을 수 있어요.","ordered, stock",[["ordered > stock","stock"],"ordered"],[[5,3,3],[2,5,2],[0,4,0],[3,3,3]]),
  job("pickup-refund","수령 변경 차액","손님이 이미 낸 배송비 paid와 실제 발생한 운임 fee를 비교해 환불액을 계산하세요. 추가 청구는 여기서 처리하지 않아요.","실제 운임이 더 크면 돌려줄 돈은 0원이에요.","paid, fee",[["paid <= fee","0"],"paid - fee"],[[500,0,500],[500,200,300],[200,500,0],[500,500,0]]),
  job("reserved-counter","예약분을 뺀 매대 재고","매장 재고 stock에서 이미 예약된 수량 held를 빼서 현장 판매 가능 수량을 표시하세요. 음수는 표시하지 마세요.","예약이 재고와 같아도 남은 수량은 0개예요.","stock, held",[["held >= stock","0"],"stock - held"],[[8,3,5],[3,5,0],[4,4,0],[12,0,12]]),
  job("pickup-wrap","방문 수령 포장비","종이봉투 bags개 중 첫 봉투는 무료입니다. 나머지 봉투의 단가 unit으로 포장비를 계산하세요.","봉투 0개와 1개는 모두 무료예요.","bags, unit",[["bags <= 1","0"],"(bags - 1) * unit"],[[3,100,200],[1,100,0],[0,200,0],[4,50,150]]),
];
const rush = [
  job("rush-partial","부분 취소 뒤 배송비","주문액 price에서 취소액 cancel을 뺀 뒤 남은 금액이 0원이면 결제 취소, 2만원 미만이면 배송비 500원을 붙이세요.","무료배송 기준은 취소 후 잔액에 적용해요.","price, cancel",[["price <= cancel","0"],["price - cancel < 20000","price - cancel + 500"],"price - cancel"],[[21000,2000,19500],[21000,1000,20000],[1000,1000,0],[30000,1000,29000]]),
  job("rush-exchange","교환 주문 정산","새 상품값 price에서 교환 크레딧 credit을 빼고, 차액이 양수일 때만 포장비 300원을 붙이세요. 남은 크레딧은 현금으로 청구하지 않아요.","차액 0원 주문에 포장비가 붙는지 확인하세요.","price, credit",[["price <= credit","0"],"price - credit + 300"],[[2000,1500,800],[1500,1500,0],[1200,2000,0],[3000,0,3300]]),
  job("rush-points","쿠폰 적용 후 적립","결제액 price가 쿠폰 coupon 이하이면 적립 0점. 할인 후 실결제가 1만원 이상이면 200점, 그 미만이면 50점이에요.","쿠폰 적용 전 금액으로 등급을 나누지 않게 해요.","price, coupon",[["price <= coupon","0"],["price - coupon >= 10000","200"],"50"],[[10500,500,200],[10000,500,50],[500,500,0],[30000,100,200]]),
  job("rush-box","묶음 주문 보냉비","상품 qty개를 단가 price에 판매합니다. 4개 이상은 보냉 포장비 800원, 1~3개는 300원, 빈 주문은 무료입니다. 총액을 구하세요.","상품 대금과 주문당 포장비를 구분하세요.","qty, price",[["qty == 0","0"],["qty >= 4","qty * price + 800"],"qty * price + 300"],[[4,500,2800],[3,500,1800],[0,100,0],[6,100,1400]]),
];
const final = [
  job("release-diff","납품 검수 · 정산 대조","원장 ledger와 영수증 합계 receipts의 차이를 양수로 돌려주세요. 일치하면 0, 어느 한쪽이 음수면 오류 코드 -1입니다.","잘못된 입력을 먼저 걸러야 해요.","ledger, receipts",[["ledger < 0","-1"],["receipts < 0","-1"],["ledger > receipts","ledger - receipts"],"receipts - ledger"],[[500,500,0],[200,500,300],[-1,300,-1],[200,-1,-1],[700,100,600]]),
  job("release-batch","납품 검수 · 재전송 대상","전체 건수 total과 송신 완료 sent를 보고 남은 건수를 반환하세요. 음수 또는 전체보다 큰 완료 건수는 오류 -1입니다.","불가능한 기록을 성공 0건과 구분하세요.","total, sent",[["sent < 0","-1"],["sent > total","-1"],"total - sent"],[[10,7,3],[8,8,0],[4,5,-1],[0,-1,-1],[-2,0,-1]]),
  job("release-gate","납품 검수 · 장애 등급","치명 오류 critical이 한 건이라도 있으면 배포 중지 0, 경고 warnings가 3건 이상이면 재검수 1, 아니면 승인 2를 반환하세요.","중지 조건은 경고 건수보다 먼저 판정하세요.","critical, warnings",[["critical > 0","0"],["warnings >= 3","1"],"2"],[[1,0,0],[0,3,1],[0,2,2],[1,5,0]]),
  job("release-reserve","납품 검수 · 복구 용량","빈 공간 free에 백업 size를 쓰고도 100 이상 남아야 배포할 수 있어요. 가능하면 남은 공간, 부족하면 -1을 반환하세요. 빈 백업(size=0)도 거절하세요.","백업 크기와 복구 여유 공간을 함께 검사하세요.","free, size",[["size <= 0","-1"],["free - size < 100","-1"],"free - size"],[[350,200,150],[250,200,-1],[300,200,100],[700,0,-1]]),
];
export const SHOP_JOBS = [
  ...opening.map(entry => ({ ...entry, minutes: 30 })),
  ...demo, ...pickup, ...rush,
  ...final.map(entry => ({ ...entry, difficulty: "advanced", minutes: 65 })),
];
const keys = jobs => jobs.map(job => "code:" + job.id);
export const STORY_POOLS = {
  opening: ["code:order-total", ...keys(opening)],
  demo: ["code:demo-discount", ...keys(demo)],
  pickup: ["code:pickup-receipt", ...keys(pickup)],
  rush: ["code:coupon-shipping", ...keys(rush)],
  final: ["story:deployment", ...keys(final)],
};
const stages = Object.keys(STORY_POOLS);
export function storyProblem(seed, stage) {
  const place = stages.indexOf(stage);
  return STORY_POOLS[stage][Math.floor(seed / 5 ** place) % 5];
}

// Encode the draws in the seed so saves, server validation and replays never need browser history.
export function drawStorySeed(history, random) {
  let digits = 0;
  for (const [i, stage] of stages.entries()) {
    const pool = STORY_POOLS[stage];
    const seen = Array.isArray(history?.[stage]) ? history[stage] : [];
    let eligible = pool.filter(key => !seen.includes(key));
    if (!eligible.length) eligible = pool.filter(key => key !== seen.at(-1));
    const pick = eligible[Math.floor(random() * eligible.length)];
    digits += pool.indexOf(pick) * 5 ** i;
  }
  const stride = 5 ** stages.length;
  return Math.floor(random() * Math.floor(2 ** 32 / stride)) * stride + digits;
}

export function recordStoryDraw(history, stage, key, runId) {
  if (!STORY_POOLS[stage]?.includes(key) || history?.last?.[stage] === runId) return history;
  const previous = Array.isArray(history?.[stage]) ? history[stage] : [];
  const cycle = previous.length >= STORY_POOLS[stage].length ? [] : previous;
  return { ...history, [stage]: [...cycle.filter(value => value !== key), key],
    last: { ...history?.last, [stage]: runId } };
}
