"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Input, Label } from "@/components/ui/form";
import { FIELD_LIMITS } from "@/config/field-limits";
import { CUSTOM_INSTITUTION_FIELD_LABEL } from "@/config/participant-profile-fields";
import { isSelectableInstitution } from "@/server/domain/institution-normalization";

export type InstitutionValue = {
  mode: "catalog" | "custom";
  institutionId: string | null;
  customInstitutionName: string | null;
  label: string;
};

type InstitutionOption = {
  id: string;
  code: string;
  name: string;
  label: string;
};

export function InstitutionCombobox({
  value,
  onChange,
  required = true,
}: {
  value: InstitutionValue;
  onChange: (value: InstitutionValue) => void;
  required?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value.mode === "catalog" ? value.label : "");
  const [options, setOptions] = useState<InstitutionOption[]>([]);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (query.trim()) params.set("q", query.trim());
        params.set("limit", "40");
        const response = await fetch(`/api/institutions/search?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!response.ok) return;
        const data = (await response.json()) as { items: InstitutionOption[] };
        setOptions(data.items);
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [open, query]);

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const displayOptions = useMemo(
    () => options.filter((option) => isSelectableInstitution(option.code, option.name)),
    [options],
  );

  return (
    <div ref={containerRef} className="md:col-span-2 space-y-3">
      <div>
        <Label htmlFor="institution-search">Trường {required ? "*" : ""}</Label>
        <p
          id="institution-field-hint"
          className="mt-1 text-sm leading-relaxed text-slate-600"
        >
          Chọn đúng trường/đơn vị thành viên đang theo học. Mã chung VNU hoặc ĐHQGHN không còn trong danh sách.
        </p>
        <Input
          id="institution-search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Tìm theo mã hoặc tên trường..."
          className="mt-2"
          autoComplete="off"
          aria-describedby="institution-field-hint"
          required={required && value.mode === "catalog" && !value.institutionId}
        />
        {open ? (
          <div className="relative z-20">
            <ul className="absolute mt-1 max-h-64 w-full overflow-auto rounded-xl border border-slate-200 bg-white shadow-lg">
              {loading ? <li className="px-3 py-2 text-sm text-slate-500">Đang tìm…</li> : null}
              {!loading && displayOptions.length === 0 ? (
                <li className="px-3 py-2 text-sm text-slate-500">Không có kết quả</li>
              ) : null}
              {displayOptions.map((option) => (
                <li key={option.id}>
                  <button
                    type="button"
                    className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
                    onClick={() => {
                      onChange({
                        mode: "catalog",
                        institutionId: option.id,
                        customInstitutionName: null,
                        label: option.label,
                      });
                      setQuery(option.label);
                      setOpen(false);
                    }}
                  >
                    {option.label}
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  className="w-full border-t px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-amber-50"
                  onClick={() => {
                    onChange({
                      mode: "custom",
                      institutionId: null,
                      customInstitutionName: value.customInstitutionName ?? "",
                      label: "",
                    });
                    setQuery("");
                    setOpen(false);
                  }}
                >
                  Khác / chưa có trong danh sách
                </button>
              </li>
            </ul>
          </div>
        ) : null}
      </div>

      <input type="hidden" name="institutionId" value={value.institutionId ?? ""} />
      <input type="hidden" name="institutionMode" value={value.mode} />
      <input
        type="hidden"
        name="institution"
        value={value.mode === "catalog" ? value.label : value.customInstitutionName ?? ""}
      />

      {value.mode === "custom" ? (
        <div>
          <Label htmlFor="customInstitutionName">{CUSTOM_INSTITUTION_FIELD_LABEL} *</Label>
          <Input
            id="customInstitutionName"
            name="customInstitutionName"
            value={value.customInstitutionName ?? ""}
            onChange={(event) =>
              onChange({
                mode: "custom",
                institutionId: null,
                customInstitutionName: event.target.value,
                label: event.target.value,
              })
            }
            maxLength={FIELD_LIMITS.CUSTOM_INSTITUTION_NAME}
            required
            className="mt-1"
          />
        </div>
      ) : null}
    </div>
  );
}
