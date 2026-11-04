"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { LandingPrizeContent, PrizeAward, PrizeBenefitItem } from "@/config/landing-prizes";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/form";
import {
  saveLandingPrizeContentAction,
  type ContentActionState,
} from "@/server/actions/content-actions";

const idle: ContentActionState = { ok: true, message: "" };

function Feedback({ state, pending }: { state: ContentActionState; pending: boolean }) {
  const router = useRouter();
  const refreshedFor = useRef("");

  useEffect(() => {
    if (!state.ok || !state.message || pending) return;
    if (refreshedFor.current === state.message) return;
    refreshedFor.current = state.message;
    router.refresh();
  }, [state.ok, state.message, pending, router]);

  if (pending) return <p className="text-sm text-slate-600">Đang lưu…</p>;
  if (!state.message) return null;
  return (
    <p className={state.ok ? "text-sm text-emerald-700" : "text-sm text-red-700"} role="status">
      {state.message}
    </p>
  );
}

function BenefitEditor({
  benefit,
  onChange,
  onRemove,
  childLabel = "Nội dung con",
}: {
  benefit: PrizeBenefitItem;
  onChange: (benefit: PrizeBenefitItem) => void;
  onRemove: () => void;
  childLabel?: string;
}) {
  const children = benefit.children ?? [];

  return (
    <div className="space-y-3 rounded-xl border border-slate-100 p-3">
      <div className="flex gap-2">
        <Textarea
          value={benefit.text}
          onChange={(event) => onChange({ ...benefit, text: event.target.value })}
          className="min-h-20 flex-1"
          placeholder="Nội dung quyền lợi"
        />
        <Button type="button" variant="outline" size="sm" onClick={onRemove}>
          Xóa
        </Button>
      </div>
      <div className="space-y-2 pl-3 border-l border-slate-200">
        <p className="text-xs font-semibold text-slate-600">{childLabel}</p>
        {children.map((child, index) => (
          <div key={`child-${index}`} className="flex gap-2">
            <Input
              value={child.text}
              onChange={(event) => {
                const nextChildren = [...children];
                nextChildren[index] = { text: event.target.value };
                onChange({ ...benefit, children: nextChildren });
              }}
              className="flex-1"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                onChange({
                  ...benefit,
                  children: children.filter((_, childIndex) => childIndex !== index),
                })
              }
            >
              Xóa
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            onChange({
              ...benefit,
              children: [...children, { text: "" }],
            })
          }
        >
          + Thêm nội dung con
        </Button>
      </div>
    </div>
  );
}

function AwardEditor({
  award,
  onChange,
}: {
  award: PrizeAward;
  onChange: (award: PrizeAward) => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <Label>Tên giải</Label>
        <Input
          value={award.title}
          onChange={(event) => onChange({ ...award, title: event.target.value })}
          className="mt-1"
        />
      </div>
      <div className="space-y-3">
        <p className="text-sm font-semibold text-slate-900">Quyền lợi</p>
        {award.benefits.map((benefit, index) => (
          <BenefitEditor
            key={`${award.key}-benefit-${index}`}
            benefit={benefit}
            onChange={(nextBenefit) => {
              const nextBenefits = [...award.benefits];
              nextBenefits[index] = nextBenefit;
              onChange({ ...award, benefits: nextBenefits });
            }}
            onRemove={() =>
              onChange({
                ...award,
                benefits: award.benefits.filter((_, benefitIndex) => benefitIndex !== index),
              })
            }
          />
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            onChange({
              ...award,
              benefits: [...award.benefits, { text: "" }],
            })
          }
        >
          + Thêm quyền lợi
        </Button>
      </div>
    </div>
  );
}

export function LandingPrizeAdminForm({ content }: { content: LandingPrizeContent }) {
  const [state, action, pending] = useActionState(saveLandingPrizeContentAction, idle);
  const [draft, setDraft] = useState(content);

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="prizeContentJson" value={JSON.stringify(draft)} />

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <Label htmlFor="prize-section-title">Tiêu đề section</Label>
          <Input
            id="prize-section-title"
            value={draft.sectionTitle}
            onChange={(event) => setDraft({ ...draft, sectionTitle: event.target.value })}
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor="prize-section-badge">Nhãn section</Label>
          <Input
            id="prize-section-badge"
            value={draft.sectionBadge}
            onChange={(event) => setDraft({ ...draft, sectionBadge: event.target.value })}
            className="mt-1"
          />
        </div>
      </div>

      {draft.awards.map((award, index) => (
        <details key={award.key} className="rounded-2xl border border-slate-200 p-4" open={index === 0}>
          <summary className="cursor-pointer font-semibold text-slate-900">{award.title}</summary>
          <div className="mt-4 border-t border-slate-200 pt-4">
            <AwardEditor
              award={award}
              onChange={(nextAward) => {
                const nextAwards = [...draft.awards];
                nextAwards[index] = nextAward;
                setDraft({ ...draft, awards: nextAwards });
              }}
            />
          </div>
        </details>
      ))}

      <details className="rounded-2xl border border-slate-200 p-4">
        <summary className="cursor-pointer font-semibold text-slate-900">
          {draft.finalistSection.title}
        </summary>
        <div className="mt-4 space-y-4 border-t border-slate-200 pt-4">
          <div>
            <Label>Tiêu đề</Label>
            <Input
              value={draft.finalistSection.title}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  finalistSection: { ...draft.finalistSection, title: event.target.value },
                })
              }
              className="mt-1"
            />
          </div>
          <div>
            <Label>Tiêu đề bộ quà tặng</Label>
            <Input
              value={draft.finalistSection.giftSetTitle}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  finalistSection: { ...draft.finalistSection, giftSetTitle: event.target.value },
                })
              }
              className="mt-1"
            />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-semibold text-slate-900">Món quà trong bộ quà tặng</p>
            {draft.finalistSection.giftItems.map((item, index) => (
              <div key={`gift-${index}`} className="flex gap-2">
                <Input
                  value={item.label}
                  onChange={(event) => {
                    const nextItems = [...draft.finalistSection.giftItems];
                    nextItems[index] = { label: event.target.value };
                    setDraft({
                      ...draft,
                      finalistSection: { ...draft.finalistSection, giftItems: nextItems },
                    });
                  }}
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      finalistSection: {
                        ...draft.finalistSection,
                        giftItems: draft.finalistSection.giftItems.filter(
                          (_, itemIndex) => itemIndex !== index,
                        ),
                      },
                    })
                  }
                >
                  Xóa
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setDraft({
                  ...draft,
                  finalistSection: {
                    ...draft.finalistSection,
                    giftItems: [...draft.finalistSection.giftItems, { label: "" }],
                  },
                })
              }
            >
              + Thêm món quà
            </Button>
          </div>
          <div className="space-y-3">
            <p className="text-sm font-semibold text-slate-900">Quyền lợi khác</p>
            {draft.finalistSection.benefits.map((benefit, index) => (
              <BenefitEditor
                key={`finalist-benefit-${index}`}
                benefit={benefit}
                onChange={(nextBenefit) => {
                  const nextBenefits = [...draft.finalistSection.benefits];
                  nextBenefits[index] = nextBenefit;
                  setDraft({
                    ...draft,
                    finalistSection: { ...draft.finalistSection, benefits: nextBenefits },
                  });
                }}
                onRemove={() =>
                  setDraft({
                    ...draft,
                    finalistSection: {
                      ...draft.finalistSection,
                      benefits: draft.finalistSection.benefits.filter(
                        (_, benefitIndex) => benefitIndex !== index,
                      ),
                    },
                  })
                }
              />
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setDraft({
                  ...draft,
                  finalistSection: {
                    ...draft.finalistSection,
                    benefits: [...draft.finalistSection.benefits, { text: "" }],
                  },
                })
              }
            >
              + Thêm quyền lợi
            </Button>
          </div>
        </div>
      </details>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Đang lưu…" : "Lưu thay đổi"}
        </Button>
        <Button type="button" variant="outline" onClick={() => setDraft(content)}>
          Hủy / khôi phục
        </Button>
      </div>

      <div>
        <Label htmlFor="prize-content-reason">Lý do thay đổi (tùy chọn)</Label>
        <Input
          id="prize-content-reason"
          name="reason"
          placeholder="Ví dụ: cập nhật cơ cấu giải thưởng theo BTC"
          className="mt-1"
        />
      </div>

      <Feedback state={state} pending={pending} />
    </form>
  );
}
