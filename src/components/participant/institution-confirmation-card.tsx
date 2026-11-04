"use client";

import { useState } from "react";
import { useActionState } from "react";
import { confirmInstitutionAction } from "@/server/actions/participant-actions";
import { InstitutionCombobox, type InstitutionValue } from "@/components/forms/institution-combobox";
import { Button } from "@/components/ui/button";
import { Card, Input, Label } from "@/components/ui/form";

const emptyCatalog: InstitutionValue = {
  mode: "catalog",
  institutionId: null,
  customInstitutionName: null,
  label: "",
};

export function InstitutionConfirmationCard({
  relatedToVnu,
  schools,
}: {
  relatedToVnu: boolean;
  schools: Array<{ id: string; code: string; name: string }>;
}) {
  const [state, action, pending] = useActionState(
    async (_prev: { ok: boolean; message: string } | null, formData: FormData) => confirmInstitutionAction(formData),
    null,
  );
  const [choice, setChoice] = useState("");
  const [customName, setCustomName] = useState("");
  const [catalogValue, setCatalogValue] = useState<InstitutionValue>(emptyCatalog);
  const other = choice === "other";

  return (
    <Card>
      <h2 className="font-semibold">Vui lòng xác nhận lại trường/đơn vị</h2>
      <p className="mt-1 text-sm text-slate-600">
        Trường đang lưu chưa phải một đơn vị cụ thể trong danh mục. Chọn trường thành viên hoặc trường khác. Bước này không chặn nộp bài.
      </p>
      <form action={action} className="mt-3 space-y-3">
        {relatedToVnu ? (
          <>
            <input type="hidden" name="institutionMode" value={other ? "custom" : "catalog"} />
            <input type="hidden" name="institutionId" value={other ? "" : choice} />
            <div>
              <Label htmlFor="vnu-school">Trường thành viên VNU</Label>
              <select
                id="vnu-school"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                value={choice}
                onChange={(event) => setChoice(event.target.value)}
                required
              >
                <option value="">Chọn trường</option>
                {schools.map((school) => (
                  <option key={school.id} value={school.id}>
                    {school.code} — {school.name}
                  </option>
                ))}
                <option value="other">Khác / chưa có trong danh sách</option>
              </select>
            </div>
            {other ? (
              <div>
                <Label htmlFor="customInstitutionName">Tên trường/đơn vị</Label>
                <Input
                  id="customInstitutionName"
                  name="customInstitutionName"
                  value={customName}
                  onChange={(event) => setCustomName(event.target.value)}
                  required
                  className="mt-1"
                />
              </div>
            ) : null}
          </>
        ) : (
          <InstitutionCombobox value={catalogValue} onChange={setCatalogValue} />
        )}
        <Button type="submit" disabled={pending}>
          {pending ? "Đang lưu…" : "Xác nhận trường"}
        </Button>
        {state?.message ? <p className="text-sm text-slate-600">{state.message}</p> : null}
      </form>
    </Card>
  );
}
