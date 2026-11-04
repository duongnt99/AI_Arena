import Link from "next/link";
import { formatInTimeZone } from "date-fns-tz";
import { prisma } from "@/lib/db/prisma";
import { APP_TIMEZONE } from "@/lib/dates";
import { Badge, Card } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { AuditionContentAdminForm } from "@/components/admin/audition-content-admin-form";
import { LandingFinalFormatAdminForm } from "@/components/admin/landing-final-format-admin-form";
import { LandingPrizeAdminForm } from "@/components/admin/landing-prize-admin-form";
import {
  LandingOverviewForm,
  LandingResourcesForm,
  StaticPageForm,
  TimelineItemDeleteForm,
  TimelineItemForm,
} from "@/components/admin/cms-forms";
import { parseAuditionContent } from "@/config/audition-content";
import { parseLandingFinalFormat } from "@/config/landing-final-format";
import { parseLandingPrizeContent } from "@/config/landing-prizes";
import { requirePermission } from "@/lib/auth/guards";
import { getProductionCompetition } from "@/server/services/competition-service";
import { contentStatusLabel } from "@/lib/status-labels";

function tone(status: string) {
  if (status === "PUBLISHED") return "green" as const;
  if (status === "DRAFT") return "gold" as const;
  if (status === "SCHEDULED") return "blue" as const;
  return "slate" as const;
}

function toDatetimeLocal(value: Date | null) {
  if (!value) return "";
  return formatInTimeZone(value, APP_TIMEZONE, "yyyy-MM-dd'T'HH:mm");
}

export default async function Page() {
  await requirePermission("content:manage");
  const competition = await getProductionCompetition();
  const [pages, timeline] = competition
    ? await Promise.all([
        prisma.staticPage.findMany({
          where: { competitionId: competition.id },
          orderBy: { slug: "asc" },
        }),
        prisma.timelineItem.findMany({
          where: { competitionId: competition.id },
          orderBy: [{ displayOrder: "asc" }, { createdAt: "asc" }],
        }),
      ])
    : [[], []];
  const criteriaPage = pages.find((page) => page.slug === "tieu-chi-cham");
  const rulesPage = pages.find((page) => page.slug === "the-le");
  const regularPages = pages.filter(
    (page) => page.slug !== "tieu-chi-cham" && page.slug !== "the-le",
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="display text-3xl">Quản lý nội dung</h1>
          <p className="mt-1 text-sm text-slate-600">
            Chỉnh nội dung trang chủ và các trang thông tin. Thay đổi được ghi vào hệ thống ngay khi lưu.
          </p>
        </div>
        <Button asChild variant="primary">
          <Link href="/admin/content/new">Tạo trang tĩnh</Link>
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Card className="p-4">
          <p className="font-semibold">Giới thiệu trang chủ</p>
          <p className="mt-1 text-sm text-slate-600">Ba đoạn văn giới thiệu dưới tiêu đề trang chủ.</p>
          <Link href="#gioi-thieu-trang-chu" className="mt-3 inline-block text-sm font-semibold text-blue-700 underline">
            Chỉnh nội dung
          </Link>
        </Card>
        <Card className="p-4">
          <p className="font-semibold">Lịch trình</p>
          <p className="mt-1 text-sm text-slate-600">
            {timeline.length > 0
              ? `${timeline.length} mốc đang được quản lý.`
              : "Chưa có mốc trong hệ thống — trang chủ đang hiển thị lịch trình mặc định."}
          </p>
          <Link href="#lich-trinh" className="mt-3 inline-block text-sm font-semibold text-blue-700 underline">
            Chỉnh lịch trình
          </Link>
        </Card>
        <Card className="p-4">
          <p className="font-semibold">Vòng chung kết</p>
          <p className="mt-1 text-sm text-slate-600">Thêm/sửa/sắp xếp card thể thức và link tiêu đề section.</p>
          <Link href="#vong-chung-ket" className="mt-3 inline-block text-sm font-semibold text-blue-700 underline">
            Chỉnh nội dung
          </Link>
        </Card>
        <Card className="p-4">
          <p className="font-semibold">Thể lệ</p>
          <p className="mt-1 text-sm text-slate-600">Nội dung trang /the-le — cập nhật khi BTC thay đổi thể lệ.</p>
          <Link href="#the-le" className="mt-3 inline-block text-sm font-semibold text-blue-700 underline">
            Chỉnh thể lệ
          </Link>
        </Card>
        <Card className="p-4">
          <p className="font-semibold">Tiêu chí chấm điểm</p>
          <p className="mt-1 text-sm text-slate-600">Nội dung giới thiệu và các rubric đang kích hoạt.</p>
          <Link href="#tieu-chi-cham" className="mt-3 inline-block text-sm font-semibold text-blue-700 underline">
            Mở tùy chọn
          </Link>
        </Card>
        <Card className="p-4">
          <p className="font-semibold">Tài nguyên khác</p>
          <p className="mt-1 text-sm text-slate-600">Thẻ VibeCoding và danh sách liên kết tài liệu trên trang chủ.</p>
          <Link href="#tai-nguyen" className="mt-3 inline-block text-sm font-semibold text-blue-700 underline">
            Chỉnh nội dung
          </Link>
        </Card>
        <Card className="p-4">
          <p className="font-semibold">Cơ cấu giải thưởng</p>
          <p className="mt-1 text-sm text-slate-600">Nội dung phần giải thưởng trên trang chủ.</p>
          <Link href="#co-cau-giai-thuong" className="mt-3 inline-block text-sm font-semibold text-blue-700 underline">
            Chỉnh giải thưởng
          </Link>
        </Card>
        <Card className="p-4">
          <p className="font-semibold">Audition</p>
          <p className="mt-1 text-sm text-slate-600">Đề thi chung và cấu hình form nộp bài của thí sinh.</p>
          <Link href="#audition" className="mt-3 inline-block text-sm font-semibold text-blue-700 underline">
            Chỉnh Audition
          </Link>
        </Card>
      </div>

      <section id="gioi-thieu-trang-chu" className="scroll-mt-24 space-y-4">
        <div>
          <h2 className="display text-2xl">Giới thiệu trên trang chủ</h2>
          <p className="mt-1 text-sm text-slate-600">
            Chỉnh ba đoạn văn hiển thị ngay dưới tiêu đề ảnh ở đầu trang chủ. Tiêu đề ảnh và các nút hành động không chỉnh tại đây.
          </p>
        </div>
        {competition ? (
          <Card>
            <LandingOverviewForm key={`overview-${competition.version}`} settings={competition.settings} />
          </Card>
        ) : (
          <Card><p className="text-sm text-red-700">Chưa có cuộc thi production để lưu nội dung.</p></Card>
        )}
      </section>

      <section id="lich-trinh" className="scroll-mt-24 space-y-4">
        <div>
          <h2 className="display text-2xl">Quản lý lịch trình cuộc thi</h2>
          <p className="mt-1 text-sm text-slate-600">
            Nguồn dữ liệu chung cho section &quot;Lịch trình cuộc thi&quot; trên trang chủ và trang /lich-trinh.
            Chỉ mốc <strong>Đã đăng</strong> hiển thị công khai. Thời gian theo múi giờ Asia/Ho_Chi_Minh.
          </p>
        </div>

        <Card>
          <details>
            <summary className="cursor-pointer font-semibold text-slate-900">+ Tạo mốc lịch trình mới</summary>
            <div className="mt-5 border-t border-slate-200 pt-5">
              <TimelineItemForm />
            </div>
          </details>
        </Card>

        {timeline.length === 0 ? (
          <p className="text-sm text-slate-600">Chưa có mốc nào. Trang công khai đang dùng nội dung mặc định.</p>
        ) : null}
        {timeline.map((item) => (
          <Card key={item.id} className="p-0">
            <details>
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-5">
                <span>
                  <span className="font-semibold">{item.title}</span>
                  <span className="ml-2 text-xs text-slate-500">Thứ tự {item.displayOrder}</span>
                </span>
                <Badge tone={tone(item.status)}>{contentStatusLabel(item.status)}</Badge>
              </summary>
              <div className="border-t border-slate-200 p-5">
                <TimelineItemForm
                  item={{
                    id: item.id,
                    title: item.title,
                    description: item.description,
                    startAt: toDatetimeLocal(item.startAt),
                    endAt: toDatetimeLocal(item.endAt),
                    statusLabel: item.statusLabel,
                    displayOrder: item.displayOrder,
                    status: item.status,
                  }}
                />
                <TimelineItemDeleteForm itemId={item.id} />
              </div>
            </details>
          </Card>
        ))}
      </section>

      <section id="vong-chung-ket" className="scroll-mt-24 space-y-4">
        <div>
          <h2 className="display text-2xl">Thể thức vòng Chung kết</h2>
          <p className="mt-1 text-sm text-slate-600">
            Chỉnh tiêu đề và nội dung 3 giai đoạn Challenge Reveal, Sprint / Build và Pitching trên trang chủ.
            Thay đổi được áp dụng ngay sau khi lưu.
          </p>
        </div>
        {competition ? (
          <Card>
            <LandingFinalFormatAdminForm
              key={`final-format-${competition.version}`}
              content={parseLandingFinalFormat(competition.settings.landingFinalFormat)}
            />
          </Card>
        ) : (
          <Card>
            <p className="text-sm text-red-700">Chưa có cuộc thi production để lưu nội dung.</p>
          </Card>
        )}
      </section>

      <section id="co-cau-giai-thuong" className="scroll-mt-24 space-y-4">
        <div>
          <h2 className="display text-2xl">Cơ cấu giải thưởng</h2>
          <p className="mt-1 text-sm text-slate-600">
            Chỉnh nội dung phần giải thưởng trên trang chủ. Thay đổi được áp dụng ngay sau khi lưu.
          </p>
        </div>
        {competition ? (
          <Card>
            <LandingPrizeAdminForm
              key={`landing-prize-${competition.version}`}
              content={parseLandingPrizeContent(competition.settings.landingPrizeContent)}
            />
          </Card>
        ) : (
          <Card><p className="text-sm text-red-700">Chưa có cuộc thi production để lưu nội dung.</p></Card>
        )}
      </section>

      <section id="audition" className="scroll-mt-24 space-y-4">
        <div>
          <h2 className="display text-2xl">Audition — Đề thi &amp; Form nộp bài</h2>
          <p className="mt-1 text-sm text-slate-600">
            Quản lý đề thi chung cho toàn bộ đội và cấu hình các trường form nộp bài của thí sinh.
          </p>
        </div>
        {competition ? (
          <Card>
            <AuditionContentAdminForm
              key={`audition-content-${competition.version}`}
              content={parseAuditionContent(competition.settings.auditionContent)}
            />
          </Card>
        ) : (
          <Card><p className="text-sm text-red-700">Chưa có cuộc thi production để lưu nội dung.</p></Card>
        )}
      </section>

      <section id="tai-nguyen" className="scroll-mt-24 space-y-4">
        <div>
          <h2 className="display text-2xl">Tài nguyên khác</h2>
          <p className="mt-1 text-sm text-slate-600">
            Chỉnh tiêu đề, mô tả, liên kết cẩm nang và danh sách tài liệu Google AI Studio trên trang chủ.
          </p>
        </div>
        {competition ? (
          <Card>
            <LandingResourcesForm
              key={`landing-resources-${competition.version}`}
              settings={competition.settings}
            />
          </Card>
        ) : (
          <Card><p className="text-sm text-red-700">Chưa có cuộc thi production để lưu nội dung.</p></Card>
        )}
      </section>

      <section id="the-le" className="scroll-mt-24 space-y-4">
        <div>
          <h2 className="display text-2xl">Thể lệ</h2>
          <p className="mt-1 text-sm text-slate-600">
            Chỉnh nội dung trang <strong>/the-le</strong>. Khi trạng thái là <strong>Đã đăng</strong>, nội dung này
            thay thế bản thể lệ mặc định trên website.
          </p>
        </div>
        {rulesPage ? (
          <Card className="p-0">
            <div className="border-b border-slate-200 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold">{rulesPage.title}</p>
                  <p className="text-sm text-slate-600">/{rulesPage.slug}</p>
                </div>
                <Badge tone={tone(rulesPage.status)}>{contentStatusLabel(rulesPage.status)}</Badge>
              </div>
            </div>
            <div className="p-5">
              <StaticPageForm
                key={`${rulesPage.id}-${rulesPage.updatedAt.toISOString()}`}
                page={{
                  id: rulesPage.id,
                  slug: rulesPage.slug,
                  title: rulesPage.title,
                  bodyMarkdown: rulesPage.bodyMarkdown,
                  status: rulesPage.status,
                }}
              />
            </div>
          </Card>
        ) : (
          <Card>
            <p className="text-sm text-slate-600">Chưa có trang thể lệ trong hệ thống.</p>
            <Button asChild variant="outline" size="sm" className="mt-4">
              <Link href="/admin/content/new">Tạo trang the-le</Link>
            </Button>
          </Card>
        )}
      </section>

      <section id="tieu-chi-cham" className="scroll-mt-24 space-y-4">
        <div>
          <h2 className="display text-2xl">Tiêu chí chấm điểm</h2>
          <p className="mt-1 text-sm text-slate-600">
            Phần này đã có hai form chuyên biệt nên được liên kết lại, không tạo dữ liệu trùng.
          </p>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <Card>
            <p className="font-semibold">Tiêu đề và đoạn giới thiệu</p>
            <p className="mt-1 text-sm text-slate-600">Nội dung từ trang tĩnh /tieu-chi-cham.</p>
            {criteriaPage ? (
              <Button asChild variant="outline" size="sm" className="mt-4">
                <Link href={`/admin/content/${criteriaPage.id}`}>Chỉnh nội dung giới thiệu</Link>
              </Button>
            ) : (
              <Button asChild variant="outline" size="sm" className="mt-4">
                <Link href="/admin/content/new">Tạo trang tieu-chi-cham</Link>
              </Button>
            )}
          </Card>
          <Card>
            <p className="font-semibold">Trọng số, tên và mô tả tiêu chí</p>
            <p className="mt-1 text-sm text-slate-600">
              Các thẻ trên trang chủ lấy từ rubric Vòng tuyển chọn đang được kích hoạt.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-4">
              <Link href="/admin/rubrics">Quản lý rubric</Link>
            </Button>
          </Card>
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="display text-2xl">Các trang nội dung tĩnh khác</h2>
          <p className="mt-1 text-sm text-slate-600">
            Thể lệ, giới thiệu, hướng dẫn Audition, liên hệ… Chỉ mục Đã đăng mới hiện trên website.
          </p>
        </div>
        <div className="space-y-3">
          {regularPages.length === 0 ? <p className="text-sm text-slate-600">Chưa có trang tĩnh.</p> : null}
          {regularPages.map((page) => (
            <Link key={page.id} href={`/admin/content/${page.id}`}>
              <Card className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">{page.title}</p>
                  <p className="text-sm text-slate-600">/{page.slug}</p>
                </div>
                <Badge tone={tone(page.status)}>{contentStatusLabel(page.status)}</Badge>
              </Card>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
