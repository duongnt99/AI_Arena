"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ChevronDown, ChevronUp, GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/form";
import {
  DEFAULT_FINALIST_PROFILE_SECTION_ORDER,
  FINALIST_PROFILE_SECTION_LABELS,
  type FinalistProfileSectionId,
} from "@/server/domain/finalist-profile-section-order";
import {
  resetFinalistSectionOrderAction,
  saveFinalistSectionOrderAction,
  type FinalistProfileAdminState,
} from "@/server/actions/finalist-public-profile-actions";

const idle: FinalistProfileAdminState = { ok: true, message: "" };

function moveItem(order: FinalistProfileSectionId[], from: number, to: number): FinalistProfileSectionId[] {
  if (to < 0 || to >= order.length) return order;
  const next = [...order];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function FinalistSectionOrderEditor({
  finalistId,
  slug,
  published,
  initialOrder,
  usesCustomOrder,
}: {
  finalistId: string;
  slug: string;
  published: boolean;
  initialOrder: FinalistProfileSectionId[];
  usesCustomOrder: boolean;
}) {
  const [order, setOrder] = useState(initialOrder);
  const [message, setMessage] = useState<FinalistProfileAdminState>(idle);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  function save(orderToSave: FinalistProfileSectionId[]) {
    startTransition(async () => {
      const result = await saveFinalistSectionOrderAction(finalistId, orderToSave);
      setMessage(result);
    });
  }

  function resetDefault() {
    const defaults = [...DEFAULT_FINALIST_PROFILE_SECTION_ORDER];
    setOrder(defaults);
    startTransition(async () => {
      const result = await resetFinalistSectionOrderAction(finalistId);
      setMessage(result);
    });
  }

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="font-semibold">Sắp xếp thứ tự hiển thị</h2>
        <p className="mt-1 text-sm text-slate-600">
          Kéo thả hoặc dùng nút lên/xuống. Hero (ảnh, tên đội, seed) luôn ở trên cùng.
          {usesCustomOrder ? " Đội này đang dùng thứ tự tùy chỉnh." : " Đang dùng thứ tự mặc định."}
        </p>
      </div>

      <ol className="space-y-2" aria-label="Thứ tự section trang công khai">
        {order.map((sectionId, index) => (
          <li
            key={sectionId}
            draggable
            onDragStart={() => setDragIndex(index)}
            onDragEnd={() => setDragIndex(null)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (dragIndex == null || dragIndex === index) return;
              setOrder(moveItem(order, dragIndex, index));
              setDragIndex(null);
            }}
            className={`flex items-center gap-2 rounded-xl border bg-white px-3 py-2 shadow-sm ${
              dragIndex === index ? "border-blue-400 ring-2 ring-blue-200" : "border-slate-200"
            }`}
          >
            <span className="cursor-grab text-slate-400" aria-hidden>
              <GripVertical className="h-5 w-5" />
            </span>
            <span className="flex-1 text-sm font-medium text-slate-800">
              {index + 1}. {FINALIST_PROFILE_SECTION_LABELS[sectionId]}
            </span>
            <div className="flex gap-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={`Đưa ${FINALIST_PROFILE_SECTION_LABELS[sectionId]} lên`}
                disabled={index === 0 || pending}
                onClick={() => setOrder(moveItem(order, index, index - 1))}
              >
                <ChevronUp className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={`Đưa ${FINALIST_PROFILE_SECTION_LABELS[sectionId]} xuống`}
                disabled={index === order.length - 1 || pending}
                onClick={() => setOrder(moveItem(order, index, index + 1))}
              >
                <ChevronDown className="h-4 w-4" />
              </Button>
            </div>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={pending} onClick={() => save(order)}>
          {pending ? "Đang lưu…" : "Lưu thứ tự"}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={resetDefault}>
          Khôi phục mặc định
        </Button>
        {published ? (
          <Link
            href={`/finalists/${slug}`}
            target="_blank"
            className="inline-flex items-center rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50"
          >
            Xem trước
          </Link>
        ) : (
          <span className="text-sm text-amber-700 self-center">Xem trước khi đội đã công bố.</span>
        )}
      </div>

      {message.message ? (
        <p className={message.ok ? "text-sm text-emerald-700" : "text-sm text-red-700"} role="status">
          {message.message}
        </p>
      ) : null}
    </Card>
  );
}
