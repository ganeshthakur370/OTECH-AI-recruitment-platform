import { useMemo, useState, type ReactNode } from "react";

export type VirtualizedListProps<T> = {
  items: T[];
  itemHeight: number;
  height?: number;
  overscan?: number;
  getKey: (item: T, index: number) => string;
  renderItem: (item: T, index: number) => ReactNode;
  label: string;
};

export function VirtualizedList<T>({
  items,
  itemHeight,
  height = 560,
  overscan = 6,
  getKey,
  renderItem,
  label,
}: VirtualizedListProps<T>) {
  const [scrollTop, setScrollTop] = useState(0);
  const totalHeight = items.length * itemHeight;
  const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
  const visibleCount = Math.ceil(height / itemHeight) + overscan * 2;
  const endIndex = Math.min(items.length, startIndex + visibleCount);
  const visibleItems = useMemo(
    () => items.slice(startIndex, endIndex),
    [items, startIndex, endIndex],
  );

  return (
    <div
      role="list"
      aria-label={label}
      tabIndex={0}
      className="relative overflow-y-auto rounded-md border border-hairline outline-none focus-visible:ring-2 focus-visible:ring-accent"
      style={{ height, contain: "strict" }}
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
    >
      <div style={{ height: totalHeight, position: "relative" }}>
        <div
          style={{
            position: "absolute",
            insetInline: 0,
            top: startIndex * itemHeight,
          }}
        >
          {visibleItems.map((item, offset) => {
            const index = startIndex + offset;
            return (
              <div
                key={getKey(item, index)}
                role="listitem"
                aria-posinset={index + 1}
                aria-setsize={items.length}
                style={{ height: itemHeight, overflow: "hidden" }}
              >
                {renderItem(item, index)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
