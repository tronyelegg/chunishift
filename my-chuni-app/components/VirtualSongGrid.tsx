"use client";

import React, { useEffect, useRef, useState } from "react";

interface VirtualSongGridProps<T> {
  items: T[];
  renderItem: (item: T, index: number) => React.ReactNode;
  getKey: (item: T, index: number) => string | number;
}

function getResponsiveCols(width: number): number {
  if (width >= 1280) return 4; // xl
  if (width >= 1024) return 3; // lg
  if (width >= 640) return 2; // sm
  return 1;
}

export default function VirtualSongGrid<T>({
  items,
  renderItem,
  getKey,
}: VirtualSongGridProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const firstCardRef = useRef<HTMLDivElement>(null);

  const [cols, setCols] = useState<number>(4);
  const [rowHeight, setRowHeight] = useState<number>(188);
  const [range, setRange] = useState<{ startRow: number; endRow: number }>({
    startRow: 0,
    endRow: 8,
  });

  const gap = cols === 1 ? 12 : 16;
  const totalRows = Math.ceil(items.length / cols);

  // 반응형 컬럼 및 첫 번째 카드 실측 높이 추적
  useEffect(() => {
    const updateCols = () => {
      setCols(getResponsiveCols(window.innerWidth));
    };
    updateCols();
    window.addEventListener("resize", updateCols, { passive: true });
    return () => window.removeEventListener("resize", updateCols);
  }, []);

  useEffect(() => {
    const el = firstCardRef.current;
    if (!el) return;

    const measure = () => {
      const h = el.getBoundingClientRect().height;
      if (h > 40) {
        setRowHeight(Math.round(h + gap));
      }
    };
    measure();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
    }
  }, [gap, items.length]);

  // 스크롤 위치 기반 가상화 윈도우 계산
  useEffect(() => {
    if (items.length <= 24) {
      setRange({ startRow: 0, endRow: totalRows });
      return;
    }

    let rafId = 0;

    const updateVisibleRange = () => {
      const container = containerRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const offsetTop = -rect.top; // 뷰포트 상단이 컨테이너 상단보다 얼마나 아래 있는지

      const overscan = 4;
      const visibleTop = Math.max(0, offsetTop);
      const visibleBottom = Math.max(0, offsetTop + viewportHeight);

      const nextStart = Math.max(0, Math.floor(visibleTop / rowHeight) - overscan);
      const nextEnd = Math.min(
        totalRows,
        Math.ceil(visibleBottom / rowHeight) + overscan
      );

      setRange((prev) =>
        prev.startRow === nextStart && prev.endRow === nextEnd
          ? prev
          : { startRow: nextStart, endRow: nextEnd }
      );
    };

    const onScrollOrResize = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateVisibleRange);
    };

    updateVisibleRange();
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [items.length, totalRows, rowHeight]);

  // 항목 수가 적을 때는 스페이서 없이 즉시 전체 렌더링
  if (items.length <= 24) {
    return (
      <div
        ref={containerRef}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4"
      >
        {items.map((item, idx) => (
          <div key={getKey(item, idx)} ref={idx === 0 ? firstCardRef : undefined}>
            {renderItem(item, idx)}
          </div>
        ))}
      </div>
    );
  }

  const clampedStart = Math.min(range.startRow, Math.max(0, totalRows - 1));
  const clampedEnd = Math.min(totalRows, Math.max(clampedStart + 1, range.endRow));
  const startIndex = clampedStart * cols;
  const endIndex = Math.min(items.length, clampedEnd * cols);

  const topSpacerHeight = clampedStart * rowHeight;
  const bottomSpacerHeight = Math.max(0, (totalRows - clampedEnd) * rowHeight);
  const visibleSlice = items.slice(startIndex, endIndex);

  return (
    <div ref={containerRef} className="w-full">
      {topSpacerHeight > 0 && (
        <div style={{ height: `${topSpacerHeight}px` }} aria-hidden="true" />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
        {visibleSlice.map((item, localIdx) => {
          const globalIdx = startIndex + localIdx;
          return (
            <div
              key={getKey(item, globalIdx)}
              ref={localIdx === 0 ? firstCardRef : undefined}
            >
              {renderItem(item, globalIdx)}
            </div>
          );
        })}
      </div>

      {bottomSpacerHeight > 0 && (
        <div style={{ height: `${bottomSpacerHeight}px` }} aria-hidden="true" />
      )}
    </div>
  );
}
