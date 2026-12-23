function tokens(value: string): string[] {
  return value.toLocaleLowerCase("en-US").match(/[\p{L}\p{N}+#.]+/gu) ?? [];
}

export function findEvidenceItems(
  textItems: string[],
  excerpts: string[],
): Set<number> {
  const pageTokens: Array<{ value: string; itemIndex: number }> = [];
  textItems.forEach((text, itemIndex) => {
    for (const value of tokens(text)) {
      if (value.length >= 2) pageTokens.push({ value, itemIndex });
    }
  });
  const highlighted = new Set<number>();
  const normalizedPage = pageTokens.map((entry) => entry.value);

  for (const excerpt of excerpts) {
    const excerptTokens = tokens(excerpt).filter((token) => token.length >= 2);

    if (excerptTokens.length < 2) continue;
    let exactMatch = false;
    if (excerptTokens.length <= normalizedPage.length) {
      for (
        let start = 0;
        start <= normalizedPage.length - excerptTokens.length;
        start += 1
      ) {
        const matches = excerptTokens.every(
          (token, offset) => normalizedPage[start + offset] === token,
        );
        if (!matches) continue;
        exactMatch = true;
        for (let offset = 0; offset < excerptTokens.length; offset += 1) {
          highlighted.add(pageTokens[start + offset].itemIndex);
        }
      }
    }
    if (exactMatch) continue;

    const distinct = [...new Set(excerptTokens)];
    const pageTokenSet = new Set(normalizedPage);
    const matches = distinct.filter((token) => pageTokenSet.has(token));
    const threshold =
      distinct.length === 1
        ? distinct[0].length >= 7
          ? 1
          : 2
        : Math.max(2, Math.ceil(distinct.length * 0.7));
    if (matches.length < threshold) continue;
    for (const entry of pageTokens) {
      if (matches.includes(entry.value)) highlighted.add(entry.itemIndex);
    }
  }
  return highlighted;
}
