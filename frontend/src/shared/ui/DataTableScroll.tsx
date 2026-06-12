import { MouseEvent, PointerEvent, ReactNode, useRef, useState } from "react";
import { Table } from "@mantine/core";

export const DATA_TABLE_CELL_MIN_WIDTH = 160;
export const DATA_TABLE_PRIMARY_CELL_MIN_WIDTH = 280;
export const DATA_TABLE_PRIMARY_CELL_CLASS = "data-table-primary-cell";
export const DATA_TABLE_ACTIONS_CELL_CLASS = "data-table-actions-cell";
const TABLE_DRAG_ACTIVATION_PX = 4;

export function getDataTableScrollClassName(isDragging: boolean): string {
  return isDragging
    ? "data-table-scroll data-table-scroll--dragging"
    : "data-table-scroll";
}

export function shouldActivateTableDrag(deltaX: number, deltaY: number): boolean {
  return (
    Math.abs(deltaX) > TABLE_DRAG_ACTIVATION_PX ||
    Math.abs(deltaY) > TABLE_DRAG_ACTIVATION_PX
  );
}

interface DataTableScrollProps {
  children: ReactNode;
  minWidth: number;
}

export function DataTableScroll({ children, minWidth }: DataTableScrollProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const dragState = useRef({
    active: false,
    moved: false,
    pointerId: -1,
    x: 0,
    y: 0,
    scrollLeft: 0,
    scrollTop: 0,
  });
  const [isDragging, setIsDragging] = useState(false);

  const stopDragging = (event?: PointerEvent<HTMLDivElement>) => {
    const element = scrollRef.current;
    if (element && event && dragState.current.pointerId === event.pointerId) {
      try {
        element.releasePointerCapture(event.pointerId);
      } catch {
        // Pointer capture can already be released by the browser.
      }
    }
    dragState.current.active = false;
    dragState.current.pointerId = -1;
    setIsDragging(false);
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !scrollRef.current) return;

    const target = event.target as HTMLElement;
    if (target.closest("button,a,input,textarea,select,[role='button']")) return;

    dragState.current = {
      active: true,
      moved: false,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      scrollLeft: scrollRef.current.scrollLeft,
      scrollTop: scrollRef.current.scrollTop,
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const element = scrollRef.current;
    if (!element || !dragState.current.active) return;

    const deltaX = event.clientX - dragState.current.x;
    const deltaY = event.clientY - dragState.current.y;

    if (shouldActivateTableDrag(deltaX, deltaY)) {
      if (!dragState.current.moved) {
        try {
          element.setPointerCapture(event.pointerId);
        } catch {
          // Pointer capture is progressive enhancement for smoother dragging.
        }
      }
      dragState.current.moved = true;
    }

    if (!dragState.current.moved) return;

    element.scrollLeft = dragState.current.scrollLeft - deltaX;
    element.scrollTop = dragState.current.scrollTop - deltaY;
    setIsDragging(true);
    event.preventDefault();
  };

  const handleClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (dragState.current.moved) {
      dragState.current.moved = false;
      event.preventDefault();
      event.stopPropagation();
    }
  };

  return (
    <Table.ScrollContainer
      ref={scrollRef}
      minWidth={minWidth}
      type="native"
      className={getDataTableScrollClassName(isDragging)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={stopDragging}
      onPointerCancel={stopDragging}
      onPointerLeave={stopDragging}
      onClickCapture={handleClickCapture}
    >
      {children}
    </Table.ScrollContainer>
  );
}
