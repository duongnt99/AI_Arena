"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Badge } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { registrationStatusLabel } from "@/lib/status-labels";
import type { SchoolStatisticsPayload } from "@/server/services/school-statistics-service";
import type { SchoolInstitutionDrillDown, SchoolStatisticsTeamRow } from "@/server/domain/school-statistics-drilldown";

type InstitutionRow = SchoolStatisticsPayload["institutions"][number];

type DrillDownResponse = SchoolInstitutionDrillDown & { generatedAt: string };

function institutionTitle(row: InstitutionRow) {
  if (row.code) {
    const shortName = row.label.includes("—") ? row.label.split("—").slice(1).join("—").trim() : row.label;
    return `${row.code} — ${shortName}`;
  }
  return row.label;
}

function TeamList({
  teams,
  variant,
}: {
  teams: SchoolStatisticsTeamRow[];
  variant: "table" | "cards";
}) {
  if (teams.length === 0) {
    return <p className="text-sm text-slate-500">Không có đội trong nhóm này.</p>;
  }

  if (variant === "cards") {
    return (
      <ul className="space-y-3">
        {teams.map((team) => (
          <li key={team.registrationId} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-slate-900">{team.teamName}</p>
                <p className="text-slate-600">{team.code}</p>
              </div>
              <Badge>{registrationStatusLabel(team.status)}</Badge>
            </div>
            <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-slate-600">
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-500">Nhóm trưởng</dt>
                <dd>{team.leaderName}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-500">Thành viên</dt>
                <dd>{team.memberCount}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs uppercase tracking-wide text-slate-500">TV thuộc trường</dt>
                <dd>{team.membersFromInstitution}</dd>
              </div>
            </dl>
            <Link
              href={`/admin/registrations/${team.registrationId}`}
              className="mt-3 inline-flex text-sm font-medium text-slate-900 underline"
            >
              Xem hồ sơ
            </Link>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="min-w-[640px] w-full text-sm">
        <thead className="bg-slate-50 text-left text-slate-600">
          <tr>
            <th className="px-2 py-2">Mã hồ sơ</th>
            <th className="px-2 py-2">Tên đội</th>
            <th className="px-2 py-2">Nhóm trưởng</th>
            <th className="px-2 py-2">Thành viên</th>
            <th className="px-2 py-2">TV trường</th>
            <th className="px-2 py-2">Trạng thái</th>
            <th className="px-2 py-2" />
          </tr>
        </thead>
        <tbody>
          {teams.map((team) => (
            <tr key={team.registrationId} className="border-t">
              <td className="px-2 py-2 font-medium">{team.code}</td>
              <td className="px-2 py-2">{team.teamName}</td>
              <td className="px-2 py-2">{team.leaderName}</td>
              <td className="px-2 py-2">{team.memberCount}</td>
              <td className="px-2 py-2">{team.membersFromInstitution}</td>
              <td className="px-2 py-2">
                <Badge>{registrationStatusLabel(team.status)}</Badge>
              </td>
              <td className="px-2 py-2">
                <Link
                  href={`/admin/registrations/${team.registrationId}`}
                  className="font-medium text-slate-900 underline"
                >
                  Xem hồ sơ
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SchoolInstitutionDrilldownBody({
  institution,
  isMobileLayout,
}: {
  institution: InstitutionRow;
  isMobileLayout: boolean;
}) {
  const [tab, setTab] = useState<"representative" | "participating">("representative");
  const [data, setData] = useState<DrillDownResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/admin/school-statistics/${encodeURIComponent(institution.key)}`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    })
      .then(async (response) => {
        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as { error?: string } | null;
          throw new Error(body?.error ?? `HTTP ${response.status}`);
        }
        return (await response.json()) as DrillDownResponse;
      })
      .then((payload) => {
        if (cancelled) return;
        setData(payload);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setData(null);
        setError(cause instanceof Error ? cause.message : "Không tải được danh sách đội.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [institution.key]);

  const teams =
    tab === "representative" ? data?.representativeTeams ?? [] : data?.participatingTeams ?? [];
  const summary = data?.institution ?? institution;

  return (
    <>
      <div className="flex flex-wrap gap-2 border-b border-slate-200 px-4 py-3 sm:px-6">
        <button
          type="button"
          className={`rounded-full px-3 py-1.5 text-sm ${
            tab === "representative" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-800"
          }`}
          onClick={() => setTab("representative")}
        >
          Đội đại diện ({data?.representativeTeams.length ?? summary.representativeTeamCount})
        </button>
        <button
          type="button"
          className={`rounded-full px-3 py-1.5 text-sm ${
            tab === "participating" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-800"
          }`}
          onClick={() => setTab("participating")}
        >
          Đội có thành viên ({data?.participatingTeams.length ?? summary.participatingTeamCount})
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        {loading ? <p className="text-sm text-slate-600">Đang tải danh sách đội…</p> : null}
        {error ? <p className="text-sm text-amber-800" role="alert">{error}</p> : null}
        {!loading && !error && data ? (
          <TeamList teams={teams} variant={isMobileLayout ? "cards" : "table"} />
        ) : null}
      </div>
    </>
  );
}

export function SchoolInstitutionDrilldownDialog({
  institution,
  open,
  onOpenChange,
}: {
  institution: InstitutionRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [isMobileLayout, setIsMobileLayout] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobileLayout(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const summary = institution;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-900/40" />
        <Dialog.Content
          className={`fixed z-50 flex flex-col overflow-hidden bg-white shadow-xl outline-none ${
            isMobileLayout
              ? "inset-x-0 bottom-0 top-12 max-h-[calc(100vh-3rem)] rounded-t-2xl"
              : "left-1/2 top-1/2 max-h-[min(90vh,52rem)] w-[calc(100%-1.5rem)] max-w-4xl -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200"
          }`}
        >
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-6">
            <div className="min-w-0">
              <Dialog.Title className="text-lg font-semibold text-slate-900 sm:text-xl">
                {summary ? institutionTitle(summary) : "Chi tiết trường"}
              </Dialog.Title>
              {summary ? (
                <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
                  <span>Tổng thành viên: {summary.memberCount}</span>
                  <span>Đội đại diện: {summary.representativeTeamCount}</span>
                  <span>Đội có thành viên: {summary.participatingTeamCount}</span>
                </p>
              ) : null}
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200"
                aria-label="Đóng"
              >
                <X className="h-5 w-5" />
              </button>
            </Dialog.Close>
          </div>

          {open && institution ? (
            <SchoolInstitutionDrilldownBody
              key={institution.key}
              institution={institution}
              isMobileLayout={isMobileLayout}
            />
          ) : null}

          <div className="border-t border-slate-200 px-4 py-3 sm:px-6">
            <Dialog.Close asChild>
              <Button type="button" variant="outline" size="sm">
                Đóng
              </Button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
