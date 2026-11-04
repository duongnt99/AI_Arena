import Link from "next/link";
import {
  DocList,
  DocListItem,
  DocParagraph,
  DocSection,
  DocSubsection,
} from "@/components/public/the-le/rules-primitives";

const docLinkClass =
  "font-medium text-[#2565c7] underline decoration-[#4285F4]/40 underline-offset-2 hover:text-[#174b9c]";

function appUrl(path: string) {
  const base = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
  return `${base}${path}`;
}

export function ParticipantGuidePage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 md:px-6">
      <header className="space-y-1 text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-[#424753]">Đại học Quốc gia Hà Nội</p>
        <p className="text-sm font-semibold uppercase tracking-wide text-[#424753]">Trường Đại học Công nghệ</p>
        <p className="pt-4 text-sm font-bold uppercase tracking-[0.14em] text-[#1c1b1b]">Hướng dẫn thí sinh</p>
        <h1 className="display pt-2 text-3xl font-extrabold text-[#1c1b1b] md:text-4xl">
          Hướng dẫn đăng ký và nộp bài Audition trên hệ thống
        </h1>
        <p className="text-lg font-semibold text-[#424753]">AI Arena Viet Nam 2026</p>
      </header>

      <DocParagraph>
        Chào các đội thi <strong className="font-semibold text-[#1c1b1b]">AI Arena Viet Nam</strong>,
      </DocParagraph>
      <DocParagraph>
        Dưới đây là quy trình sử dụng hệ thống từ lúc có tài khoản đến khi nộp bài{" "}
        <strong className="font-semibold text-[#1c1b1b]">Audition</strong>. Nên làm theo thứ tự để tránh lỗi “chưa
        được phép nộp bài”.
      </DocParagraph>

      <div className="mt-10 space-y-10">
        <DocSection title="Bước 1 — Đăng nhập">
          <DocList>
            <DocListItem>
              Truy cập{" "}
              <Link href="/dang-nhap" className={docLinkClass}>
                {appUrl("/dang-nhap")}
              </Link>
            </DocListItem>
            <DocListItem>
              Chưa có tài khoản: đăng ký tại{" "}
              <Link href="/dang-ky" className={docLinkClass}>
                {appUrl("/dang-ky")}
              </Link>
            </DocListItem>
            <DocListItem>
              Sau khi đăng nhập, mở <strong className="font-semibold text-[#1c1b1b]">Bảng điều khiển</strong> (menu{" "}
              <strong className="font-semibold text-[#1c1b1b]">Tổng quan</strong>)
            </DocListItem>
          </DocList>
        </DocSection>

        <DocSection title="Bước 2 — Hoàn thiện hồ sơ cá nhân">
          <DocList>
            <DocListItem>
              Vào <strong className="font-semibold text-[#1c1b1b]">Hồ sơ</strong> (
              <Link href="/dashboard/ho-so" className={docLinkClass}>
                /dashboard/ho-so
              </Link>
              )
            </DocListItem>
            <DocListItem>
              Điền{" "}
              <strong className="font-semibold text-[#1c1b1b]">
                họ tên, số điện thoại, trường, khoa/đơn vị, ngành, mã sinh viên, khóa, tỉnh/thành
              </strong>{" "}
              (các trường bắt buộc theo yêu cầu của Ban Tổ chức)
            </DocListItem>
            <DocListItem>
              Bấm <strong className="font-semibold text-[#1c1b1b]">Lưu hồ sơ</strong> và kiểm tra thông tin vẫn hiển
              thị đúng sau khi lưu
            </DocListItem>
          </DocList>
        </DocSection>

        <DocSection title="Bước 3 — Đăng ký dự thi theo đội">
          <DocList>
            <DocListItem>
              Vào <strong className="font-semibold text-[#1c1b1b]">Đăng ký</strong> (
              <Link href="/dashboard/dang-ky" className={docLinkClass}>
                /dashboard/dang-ky
              </Link>
              )
            </DocListItem>
            <DocListItem>
              Cuộc thi thi theo đội: <strong className="font-semibold text-[#1c1b1b]">đội thi gồm từ 02 đến 03 thành viên</strong>.
              Nhóm trưởng có thể tạo hồ sơ nháp khi chỉ có một mình, sau đó mời thành viên trước khi nộp.
            </DocListItem>
            <DocListItem>
              Nhập <strong className="font-semibold text-[#1c1b1b]">tên đội</strong> (có thể chỉnh lại khi hồ sơ còn ở
              trạng thái nháp hoặc cần bổ sung)
            </DocListItem>
            <DocListItem>
              Bấm <strong className="font-semibold text-[#1c1b1b]">Tạo hồ sơ</strong> để tạo hồ sơ nháp
            </DocListItem>
            <DocListItem>
              Chỉ <strong className="font-semibold text-[#1c1b1b]">nhóm trưởng</strong> (người tạo hồ sơ) được nộp hồ
              sơ và nộp bài Audition
            </DocListItem>
            <DocListItem>
              Mời thành viên bằng <strong className="font-semibold text-[#1c1b1b]">email</strong> đã đăng ký trong hệ
              thống (mục <strong className="font-semibold text-[#1c1b1b]">Thêm thành viên</strong> trên trang Đăng ký).
              Lời mời chưa được chấp nhận chưa được tính vào sĩ số đội.
            </DocListItem>
            <DocListItem>
              Thành viên xem lời mời tại <strong className="font-semibold text-[#1c1b1b]">Đội thi</strong> (
              <Link href="/dashboard/doi-thi" className={docLinkClass}>
                /dashboard/doi-thi
              </Link>
              ) hoặc <strong className="font-semibold text-[#1c1b1b]">Thông báo</strong> (
              <Link href="/dashboard/thong-bao" className={docLinkClass}>
                /dashboard/thong-bao
              </Link>
              )
            </DocListItem>
          </DocList>

          <DocSubsection title="Hoàn tất đăng ký">
            <DocList>
              <DocListItem>
                Tích các ô <strong className="font-semibold text-[#1c1b1b]">đồng ý thể lệ</strong> và{" "}
                <strong className="font-semibold text-[#1c1b1b]">xử lý dữ liệu</strong> (theo form)
              </DocListItem>
              <DocListItem>
                Bấm <strong className="font-semibold text-[#1c1b1b]">Nộp hồ sơ</strong> — hệ thống cấp{" "}
                <strong className="font-semibold text-[#1c1b1b]">mã hồ sơ</strong> khi nộp thành công
              </DocListItem>
              <DocListItem>
                Xem biên nhận tại <strong className="font-semibold text-[#1c1b1b]">Biên nhận</strong> (
                <Link href="/dashboard/bien-nhan" className={docLinkClass}>
                  /dashboard/bien-nhan
                </Link>
                )
              </DocListItem>
            </DocList>
          </DocSubsection>
        </DocSection>

        <DocSection title="Bước 4 — Nộp bài Audition">
          <DocList>
            <DocListItem>
              Chức năng nộp bài chỉ được mở sau khi hồ sơ đăng ký của đội đã được nộp thành công.
            </DocListItem>
            <DocListItem>
              Truy cập <strong className="font-semibold text-[#1c1b1b]">Audition</strong> (
              <Link href="/dashboard/audition" className={docLinkClass}>
                /dashboard/audition
              </Link>
              ).
            </DocListItem>
            <DocListItem>
              Đọc kỹ <strong className="font-semibold text-[#1c1b1b]">Đề thi Audition</strong> do Ban Tổ chức công bố ở
              đầu trang. Tất cả các đội thực hiện cùng một đề thi; thí sinh không cần lựa chọn hoặc nhập lại đề bài.
            </DocListItem>
            <DocListItem>
              Hoàn thiện phần trình bày giải pháp của đội theo các nội dung trên biểu mẫu, bao gồm:
              <DocList>
                <DocListItem>Tên giải pháp;</DocListItem>
                <DocListItem>Nhu cầu người dùng và tình huống sử dụng;</DocListItem>
                <DocListItem>Tóm tắt giải pháp;</DocListItem>
                <DocListItem>Tác động kỳ vọng;</DocListItem>
                <DocListItem>Hướng tiếp cận và giải pháp kỹ thuật;</DocListItem>
                <DocListItem>Cách sử dụng Gemini;</DocListItem>
                <DocListItem>Chiến lược và quy trình prompting.</DocListItem>
              </DocList>
            </DocListItem>
            <DocListItem>
              Cung cấp đầy đủ các minh chứng của sản phẩm theo yêu cầu trên biểu mẫu, gồm:
              <DocList>
                <DocListItem>URL video giới thiệu;</DocListItem>
                <DocListItem>URL demo;</DocListItem>
                <DocListItem>URL repository mã nguồn.</DocListItem>
              </DocList>
            </DocListItem>
            <DocListItem>
              Các trường có dấu (*) là bắt buộc. Vui lòng đọc phần mô tả/hướng dẫn dưới từng câu hỏi để trình bày đúng
              nội dung BTC yêu cầu.
            </DocListItem>
            <DocListItem>
              Hệ thống tự động lưu bản nháp trong quá trình nhập liệu. Thí sinh có thể quay lại tiếp tục hoàn thiện bài
              trước khi nộp chính thức.
            </DocListItem>
            <DocListItem>
              Trước khi nộp bài, đội cần xác nhận{" "}
              <strong className="font-semibold text-[#1c1b1b]">Cam kết bài dự thi là nguyên gốc</strong> và kiểm tra lại
              toàn bộ nội dung, đường dẫn và bản demo.
            </DocListItem>
            <DocListItem>
              <strong className="font-semibold text-[#1c1b1b]">Nhóm trưởng</strong> thực hiện thao tác{" "}
              <strong className="font-semibold text-[#1c1b1b]">Nộp bài</strong> sau khi đội đã hoàn thiện bài dự thi.
              Sau khi nộp thành công, hệ thống sẽ ghi nhận bài chính thức và trạng thái bài thi được cập nhật trên trang
              Audition.
            </DocListItem>
            <DocListItem>
              Đội thi có trách nhiệm bảo đảm các đường dẫn được cung cấp có thể truy cập được trong thời gian BTC chấm
              bài.
            </DocListItem>
          </DocList>
        </DocSection>

        <DocSection title="Tài liệu tham khảo">
          <DocList>
            <DocListItem>
              Thể lệ:{" "}
              <Link href="/the-le" className={docLinkClass}>
                /the-le
              </Link>
            </DocListItem>
            <DocListItem>
              Hướng dẫn Audition:{" "}
              <Link href="/huong-dan-audition" className={docLinkClass}>
                /huong-dan-audition
              </Link>
            </DocListItem>
            <DocListItem>
              Câu hỏi thường gặp:{" "}
              <Link href="/faq" className={docLinkClass}>
                /faq
              </Link>
            </DocListItem>
          </DocList>
        </DocSection>

        <DocSection title="Cần hỗ trợ?">
          <DocList>
            <DocListItem>
              Kiểm tra <strong className="font-semibold text-[#1c1b1b]">Thông báo</strong> trong bảng điều khiển
            </DocListItem>
            <DocListItem>
              Liên hệ Ban Tổ chức qua trang{" "}
              <Link href="/lien-he" className={docLinkClass}>
                /lien-he
              </Link>
            </DocListItem>
          </DocList>
        </DocSection>
      </div>

      <DocParagraph>
        <span className="mt-6 block pt-2">Chúc các đội hoàn thành hồ sơ và bài Audition đúng hạn.</span>
      </DocParagraph>
    </article>
  );
}
