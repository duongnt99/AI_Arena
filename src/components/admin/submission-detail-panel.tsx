import Link from "next/link";
import { Badge, Card } from "@/components/ui/form";
import { formatDateTime } from "@/lib/dates";
import { submissionStatusLabel } from "@/lib/status-labels";

type MemberView = {
  id: string;
  name: string;
  email: string;
  roleLabel: string;
  memberStatus: string;
  institution: string | null;
  facultyOrDepartment: string | null;
  major: string | null;
  studentId: string | null;
  phoneNumber: string | null;
  isOwner: boolean;
  isLeader: boolean;
};

type AssetView = {
  label: string;
  filename: string;
  contentType: string;
  sizeLabel: string;
  openHref: string | null;
  downloadHref: string | null;
  missing?: boolean;
};

type SubmissionDetailView = {
  submissionId: string;
  submissionCode: string;
  registrationId: string;
  registrationCode: string;
  registrationType: string;
  registrationStatus: string;
  teamName: string | null;
  teamCode: string | null;
  status: string;
  submittedAt: string | null;
  lastAutosavedAt: string | null;
  versionNumber: number | null;
  fields: Array<{ label: string; value: string; multiline?: boolean }>;
  links: Array<{ label: string; href: string }>;
  flags: Array<{ label: string; value: boolean }>;
  assets: AssetView[];
  members: MemberView[];
};

function FieldBlock({ label, value, multiline }: { label: string; value: string; multiline?: boolean }) {
  if (!value.trim()) {
    return (
      <div>
        <p className="text-sm font-medium text-slate-700">{label}</p>
        <p className="mt-1 text-sm text-slate-500">—</p>
      </div>
    );
  }
  if (multiline) {
    return (
      <div>
        <p className="text-sm font-medium text-slate-700">{label}</p>
        <p className="mt-1 whitespace-pre-wrap text-sm text-slate-900">{value}</p>
      </div>
    );
  }
  return (
    <div>
      <p className="text-sm font-medium text-slate-700">{label}</p>
      <p className="mt-1 text-sm text-slate-900">{value}</p>
    </div>
  );
}

export function SubmissionDetailPanel({ data }: { data: SubmissionDetailView }) {
  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">Thông tin hồ sơ</h2>
          <Badge>{submissionStatusLabel(data.status)}</Badge>
          <Badge tone="blue">{data.registrationType === "TEAM" ? "Đội" : "Cá nhân"}</Badge>
        </div>
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-slate-600">Mã bài (AUD)</dt>
            <dd className="font-mono font-medium">{data.submissionCode}</dd>
          </div>
          <div>
            <dt className="text-slate-600">Trạng thái bài nộp</dt>
            <dd className="font-medium">{submissionStatusLabel(data.status)}</dd>
          </div>
          <div>
            <dt className="text-slate-600">Mã hồ sơ</dt>
            <dd className="font-medium">{data.registrationCode}</dd>
          </div>
          {data.teamName ? (
            <div>
              <dt className="text-slate-600">Tên đội</dt>
              <dd className="font-medium">{data.teamName}</dd>
            </div>
          ) : null}
          {data.teamCode ? (
            <div>
              <dt className="text-slate-600">Mã đội</dt>
              <dd className="font-medium">{data.teamCode}</dd>
            </div>
          ) : null}
          <div>
            <dt className="text-slate-600">Trạng thái đăng ký</dt>
            <dd className="font-medium">{data.registrationStatus}</dd>
          </div>
          <div>
            <dt className="text-slate-600">Nộp bài lúc</dt>
            <dd className="font-medium">{data.submittedAt ? formatDateTime(data.submittedAt) : "—"}</dd>
          </div>
          <div>
            <dt className="text-slate-600">Lưu nháp lần cuối</dt>
            <dd className="font-medium">
              {data.lastAutosavedAt ? formatDateTime(data.lastAutosavedAt) : "—"}
            </dd>
          </div>
          {data.versionNumber ? (
            <div>
              <dt className="text-slate-600">Phiên bản bài nộp</dt>
              <dd className="font-medium">v{data.versionNumber}</dd>
            </div>
          ) : null}
        </dl>
        <p className="mt-4 text-sm">
          <Link href={`/admin/registrations/${data.registrationId}`} className="text-slate-700 underline">
            Xem hồ sơ đăng ký →
          </Link>
        </p>
      </Card>

      <Card>
        <h2 className="font-semibold">Thành viên</h2>
        <p className="mt-1 text-sm text-slate-600">
          {data.registrationType === "TEAM"
            ? "Tất cả thành viên đội gắn với hồ sơ này."
            : "Thí sinh đăng ký cá nhân."}
        </p>
        <div className="mt-4 space-y-4">
          {data.members.map((member) => (
            <div key={member.id} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium">{member.name}</p>
                {member.isLeader ? <Badge tone="blue">Nhóm trưởng</Badge> : null}
                {member.isOwner ? <Badge>Chủ hồ sơ</Badge> : null}
              </div>
              <p className="mt-1 text-sm text-slate-600">{member.email}</p>
              <p className="text-sm text-slate-600">
                {member.roleLabel}
                {member.memberStatus !== "OWNER" ? ` · ${member.memberStatus}` : ""}
              </p>
              <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-slate-600">Trường / đơn vị</dt>
                  <dd>{member.institution ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-slate-600">Khoa / bộ môn</dt>
                  <dd>{member.facultyOrDepartment ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-slate-600">Ngành</dt>
                  <dd>{member.major ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-slate-600">MSSV</dt>
                  <dd>{member.studentId ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-slate-600">Số điện thoại</dt>
                  <dd>{member.phoneNumber ?? "—"}</dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="font-semibold">Nội dung bài Audition</h2>
        <div className="mt-4 space-y-5">
          {data.fields.map((field) => (
            <FieldBlock key={field.label} label={field.label} value={field.value} multiline={field.multiline} />
          ))}
        </div>
      </Card>

      {data.links.length > 0 ? (
        <Card>
          <h2 className="font-semibold">Liên kết</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {data.links.map((link) => (
              <li key={link.label}>
                <span className="font-medium text-slate-700">{link.label}: </span>
                <a href={link.href} target="_blank" rel="noreferrer" className="break-all text-blue-700 underline">
                  {link.href}
                </a>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {data.assets.length > 0 ? (
        <Card>
          <h2 className="font-semibold">Tệp đính kèm (phiên bản hiện tại)</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-600">
                  <th className="py-2 pr-3 font-medium">Loại</th>
                  <th className="py-2 pr-3 font-medium">Tên file</th>
                  <th className="py-2 pr-3 font-medium">MIME</th>
                  <th className="py-2 pr-3 font-medium">Kích thước</th>
                  <th className="py-2 font-medium">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {data.assets.map((asset) => (
                  <tr key={asset.label} className="border-b border-slate-100 align-top">
                    <td className="py-3 pr-3 font-medium text-slate-700">{asset.label}</td>
                    <td className="py-3 pr-3">{asset.filename}</td>
                    <td className="py-3 pr-3 text-slate-600">{asset.contentType}</td>
                    <td className="py-3 pr-3 text-slate-600">{asset.sizeLabel}</td>
                    <td className="py-3">
                      {asset.missing || !asset.openHref || !asset.downloadHref ? (
                        <span className="text-red-700">Tệp không còn trong kho lưu trữ</span>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <a
                            href={asset.openHref}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded border border-slate-300 px-2 py-1 text-slate-800 hover:bg-slate-50"
                          >
                            Mở
                          </a>
                          <a
                            href={asset.downloadHref}
                            className="rounded bg-slate-900 px-2 py-1 text-white hover:bg-slate-800"
                          >
                            Tải xuống
                          </a>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      <Card>
        <h2 className="font-semibold">Cam kết</h2>
        <ul className="mt-4 space-y-2 text-sm">
          {data.flags.map((flag) => (
            <li key={flag.label}>
              <span className="font-medium text-slate-700">{flag.label}: </span>
              {flag.value ? "Có" : "Không"}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
