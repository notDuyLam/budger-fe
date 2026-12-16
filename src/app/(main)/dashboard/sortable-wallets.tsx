"use client";

import React from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

// Kéo thả sắp xếp ví. Chỉ bật khi `enabled` (chế độ Reorder), để chạm vào ví vẫn mở form như cũ.
export function SortableWallets<T extends { id: string }>({ items, enabled, onReorder, children }: {
  items: T[];
  enabled: boolean;
  onReorder: (next: T[]) => void;
  children: React.ReactNode;
}) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // Giữ 200ms rồi mới kéo: vuốt nhanh vẫn cuộn được danh sách ví trên điện thoại.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = items.findIndex((w) => w.id === active.id);
    const to = items.findIndex((w) => w.id === over.id);
    if (from < 0 || to < 0) return;
    onReorder(arrayMove(items, from, to));
  };
  if (!enabled) return <>{children}</>;
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={items.map((w) => w.id)} strategy={rectSortingStrategy}>
        {children}
      </SortableContext>
    </DndContext>
  );
}

export function SortableWalletItem({ id, enabled, className, label, children }: {
  id: string;
  enabled: boolean;
  className: string;
  label: string;
  children: React.ReactNode;
}) {
  if (!enabled) return <div className={className}>{children}</div>;
  return <ActiveItem id={id} className={className} label={label}>{children}</ActiveItem>;
}

function ActiveItem({ id, className, label, children }: { id: string; className: string; label: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      aria-label={`Move ${label}`}
      data-testid={`wallet-drag-${label}`}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : undefined }}
      className={`${className} cursor-grab active:cursor-grabbing rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring ${isDragging ? "opacity-80" : ""}`}
    >
      {children}
    </div>
  );
}
