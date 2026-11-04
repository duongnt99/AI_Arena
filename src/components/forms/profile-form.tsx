"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { saveProfileAction } from "@/server/actions/participant-actions";
import { FIELD_LIMITS } from "@/config/field-limits";
import { PARTICIPANT_PROFILE_TEXT_FIELDS } from "@/config/participant-profile-fields";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/form";
import { InstitutionCombobox, type InstitutionValue } from "@/components/forms/institution-combobox";

type Profile = {
  fullName: string;
  phoneNumber?: string | null;
  institution?: string | null;
  institutionId?: string | null;
  customInstitutionName?: string | null;
  facultyOrDepartment?: string | null;
  major?: string | null;
  studentId?: string | null;
  academicYear?: string | null;
  provinceOrCity?: string | null;
  shortBio?: string | null;
};

type ProfileActionState = { ok: boolean; message: string };

const idle: ProfileActionState = { ok: false, message: "" };

function initialInstitutionValue(profile: Profile): InstitutionValue {
  if (profile.institutionId) {
    return {
      mode: "catalog",
      institutionId: profile.institutionId,
      customInstitutionName: null,
      label: profile.institution ?? "",
    };
  }
  if (profile.customInstitutionName) {
    return {
      mode: "custom",
      institutionId: null,
      customInstitutionName: profile.customInstitutionName,
      label: profile.customInstitutionName,
    };
  }
  if (profile.institution) {
    return {
      mode: "custom",
      institutionId: null,
      customInstitutionName: profile.institution,
      label: profile.institution,
    };
  }
  return {
    mode: "catalog",
    institutionId: null,
    customInstitutionName: null,
    label: "",
  };
}

export function ProfileForm({ profile }: { profile: Profile }) {
  const router = useRouter();
  const refreshedFor = useRef("");
  const [institutionValue, setInstitutionValue] = useState<InstitutionValue>(() => initialInstitutionValue(profile));
  const [state, action, pending] = useActionState(
    async (_prev: ProfileActionState, formData: FormData): Promise<ProfileActionState> => {
      const result = await saveProfileAction(formData);
      if (result.ok) return { ok: true, message: "Đã lưu" };
      return { ok: false, message: result.message ?? "Không lưu được." };
    },
    idle,
  );

  useEffect(() => {
    if (!state.ok || !state.message || pending) return;
    if (refreshedFor.current === state.message) return;
    refreshedFor.current = state.message;
    router.refresh();
  }, [state.ok, state.message, pending, router]);

  const textFields = PARTICIPANT_PROFILE_TEXT_FIELDS.filter(
    (field) => field.key !== "phoneNumber" && field.key !== "fullName" && field.key !== "shortBio",
  );

  return (
    <form className="grid gap-4 md:grid-cols-2" action={action}>
      <p className="md:col-span-2 text-sm text-slate-600">Các trường có dấu * là bắt buộc.</p>

      <div>
        <Label htmlFor="fullName">Họ và tên *</Label>
        <Input
          id="fullName"
          name="fullName"
          defaultValue={profile.fullName}
          maxLength={FIELD_LIMITS.PROFILE_FULL_NAME}
          required
          className="mt-1"
        />
      </div>

      <div>
        <Label htmlFor="phoneNumber">Số điện thoại *</Label>
        <Input
          id="phoneNumber"
          name="phoneNumber"
          defaultValue={profile.phoneNumber ?? ""}
          maxLength={FIELD_LIMITS.PROFILE_PHONE}
          required
          className="mt-1"
        />
      </div>

      <InstitutionCombobox value={institutionValue} onChange={setInstitutionValue} required />

      {textFields.map(({ key, label, maxLength }) => (
        <div key={key}>
          <Label htmlFor={key}>{label} *</Label>
          <Input
            id={key}
            name={key}
            defaultValue={profile[key] ?? ""}
            maxLength={maxLength}
            required
            className="mt-1"
          />
        </div>
      ))}

      <div className="md:col-span-2">
        <Label htmlFor="shortBio">Giới thiệu ngắn *</Label>
        <Textarea
          id="shortBio"
          name="shortBio"
          defaultValue={profile.shortBio ?? ""}
          maxLength={FIELD_LIMITS.PROFILE_SHORT_BIO}
          required
          className="mt-1"
        />
      </div>

      <div className="md:col-span-2 flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Đang lưu…" : "Lưu hồ sơ"}
        </Button>
        {state.message ? (
          <p className={state.ok ? "text-sm text-emerald-700" : "text-sm text-red-700"} role="status">
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
