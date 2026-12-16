/** 슬롯 이름이 합격(OK)인지. '사양'의 '양'처럼 한 글자만으로는 보지 않는다. */
export function isOkSlotLabel(label: string) {
  const text = label.trim();
  if (isNgSlotLabel(text)) return false;
  const upper = text.toUpperCase();
  return (
    upper === 'O' ||
    upper.includes('OK') ||
    text === '양' ||
    text.includes('양호') ||
    text.includes('합격')
  );
}

/** 슬롯 이름이 불합격(NG)인지. */
export function isNgSlotLabel(label: string) {
  const text = label.trim();
  const upper = text.toUpperCase();
  return (
    upper === 'X' ||
    upper.includes('NG') ||
    text === '불' ||
    text.includes('불량') ||
    text.includes('불합격')
  );
}

export function isJudgmentSlotLabel(label: string) {
  return isOkSlotLabel(label) || isNgSlotLabel(label);
}
