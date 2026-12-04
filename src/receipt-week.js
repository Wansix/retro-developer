// Store examples double as test cases in all three supported languages.
function receiptJob(id, title, contract, hint, signature, secondArgType, py, js, cpp, cases) {
  const example = ([args, expected]) => ({ args, expected });
  return {
    id, title, contract, brief: contract, hint, signature, minutes: 35,
    difficulty: "beginner", tags: ["주문", "조건문"], solution: py,
    variants: {
      javascript: { solution: js },
      cpp: { args: ["int", secondArgType], result: "int", solution: cpp },
    },
    generate: () => ({ public: cases.slice(0, 2).map(example), hidden: cases.slice(2).map(example) }),
  };
}

export const RECEIPT_JOBS = [
  receiptJob("demo-discount", "시연대의 회원 영수증", "같은 3,000원 상품인데 회원 영수증은 2,500원, 일반 손님은 3,000원이에요. 회원에게만 500원을 할인하고 결제액은 0원 아래로 내려가지 않게 하세요.",
    "회원인지 먼저 살펴보세요. 500원보다 싼 상품도 있어요.", "sale(price, member)", "bool",
    ["if member:", "    return max(0, price - 500)", "return price"],
    ["if (member) {", "    return Math.max(0, price - 500);", "}", "return price;"],
    ["if (member) {", "    return price > 500 ? price - 500 : 0;", "}", "return price;"],
    [[[3000,true],2500],[[3000,false],3000],[[200,true],0],[[8000,true],7500]]),
  receiptJob("pickup-receipt", "방문 수령 손님의 영수증", "같은 3,000원 주문인데 방문 수령은 3,000원, 택배는 3,500원이에요. 받는 방법에 맞춰 결제액을 계산하세요.",
    "두 손님이 물건을 어떻게 받아 갔는지 보세요. 택배 배송비는 500원이에요.", "bill(price, pickup)", "bool",
    ["if pickup:", "    return price", "return price + 500"],
    ["if (pickup) {", "    return price;", "}", "return price + 500;"],
    ["if (pickup) {", "    return price;", "}", "return price + 500;"],
    [[[3000,true],3000],[[3000,false],3500],[[1000,true],1000],[[7000,false],7500]]),
  receiptJob("coupon-shipping", "쿠폰을 쓰면 사라지는 무료배송", "안내문에는 ‘상품 합계 30,000원부터 무료배송’이라고 적혀 있어요. 30,000원 주문에 500원 쿠폰을 쓰면 29,500원, 29,000원 주문에 쓰면 배송비 500원을 포함해 29,000원이어야 해요.",
    "무료배송을 정하는 기준은 쿠폰을 쓰기 전 상품 합계예요. 쿠폰은 상품값을 넘지 않아요.", "checkout(price, coupon)", "int",
    ["shipping = 500", "if price >= 30000:", "    shipping = 0", "return price - coupon + shipping"],
    ["var shipping = 500;", "if (price >= 30000) {", "    shipping = 0;", "}", "return price - coupon + shipping;"],
    ["int shipping = 500;", "if (price >= 30000) {", "    shipping = 0;", "}", "return price - coupon + shipping;"],
    [[[30000,500],29500],[[29000,500],29000],[[35000,8000],27000],[[29999,0],30499]]),
];
