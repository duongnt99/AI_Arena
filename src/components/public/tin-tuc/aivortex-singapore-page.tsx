import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { AIVORTEX_PHOTOS, AIVORTEX_STORY, type AivortexPhoto } from "@/config/aivortex-singapore";

function StorySection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="display text-balance text-xl font-extrabold leading-snug text-[#062f73] md:text-2xl">{title}</h2>
      {children}
    </section>
  );
}

function ArticlePhoto({
  photo,
  sizes,
  className = "",
  priority = false,
}: {
  photo: AivortexPhoto;
  sizes: string;
  className?: string;
  priority?: boolean;
}) {
  return (
    <figure className="m-0">
      <Image
        src={photo.src}
        alt={photo.alt}
        width={photo.width}
        height={photo.height}
        sizes={sizes}
        priority={priority}
        className={`h-auto w-full rounded-2xl ${className}`}
      />
      <figcaption className="mt-2 text-center text-[13px] leading-5 text-[#475569]">{photo.caption}</figcaption>
    </figure>
  );
}

export function AivortexSingaporePage() {
  return (
    <article className="landing-shell mx-auto max-w-[800px] px-5 py-12 md:py-16">
      <header className="text-center">
        <h1 className="display text-balance text-[clamp(1.75rem,4.5vw,2.75rem)] font-extrabold leading-[1.2] tracking-[-0.02em] text-[#062f73]">
          {AIVORTEX_STORY.title}
        </h1>
        <p className="mt-4 text-sm text-[#475569]">
          Đội AIVortex, <time dateTime={AIVORTEX_STORY.publishedIso}>{AIVORTEX_STORY.publishedLabel}</time>
        </p>
      </header>

      <div className="mt-8">
        <ArticlePhoto photo={AIVORTEX_PHOTOS.lobby} sizes="(max-width: 800px) 92vw, 760px" priority />
      </div>

      <div className="mt-8 space-y-10 text-base leading-8 text-[#424753] md:text-[17px]">
        <p className="text-lg leading-8 text-[#062f73]">
          {AIVORTEX_STORY.lead} {AIVORTEX_STORY.leadContinued}
        </p>

        <StorySection title="Tại văn phòng Google: sáng tạo bắt đầu từ con người">
          <p>Văn phòng Google khu vực Châu Á – Thái Bình Dương rộng và trải trên nhiều tầng. Đội được tham quan khu văn phòng làm việc, các không gian sáng tạo mang dấu ấn Android và YouTube, cùng khu ăn uống và giải trí. Đứng giữa nơi những sản phẩm quen thuộc ấy được tạo ra, chúng tôi thấy công nghệ gần gũi hơn hẳn, vì phía sau mỗi sản phẩm là những con người cụ thể.</p>
          <p>Khu ăn uống chú trọng đồ ăn lành mạnh, bên cạnh những không gian dành cho sở thích riêng của mỗi người. Văn hóa làm việc ở đây rất thoải mái, không gò bó. Với chúng tôi, đó là cách Google chăm sóc con người trọn vẹn, cả sức khỏe lẫn niềm vui, và tin tưởng để mỗi người tự chủ trong công việc.</p>
          <div className="grid gap-5 py-2 sm:grid-cols-2">
            <ArticlePhoto photo={AIVORTEX_PHOTOS.entrance} sizes="(max-width: 639px) 92vw, 360px" className="aspect-[3/2] object-cover object-[50%_70%]" />
            <ArticlePhoto photo={AIVORTEX_PHOTOS.pantry} sizes="(max-width: 639px) 92vw, 360px" className="aspect-[3/2] object-cover" />
          </div>
          <p>Điều đọng lại sâu nhất là buổi chia sẻ của các anh chị nhân viên Google, gói gọn trong một lời khuyên giản dị: hãy cố gắng làm thật tốt một việc. Nghe tại một nơi đi đầu về công nghệ, lời khuyên ấy nhắc chúng tôi rằng mọi sản phẩm lớn đều bắt đầu từ việc làm thật tốt một điều.</p>
        </StorySection>
        <StorySection title="Tại NUS: khi sự tập trung có hình hài">
          <p>Khuôn viên Đại học Quốc gia Singapore rộng, trang thiết bị nhiều và đầy đủ. Nhưng điều khiến chúng tôi ấn tượng nhất là con người: sinh viên NUS đến từ nhiều quốc gia, mang nhiều nền văn hóa khác nhau, và rất thân thiện, cởi mở.</p>
          <p>Tinh thần học tập và sự tập trung của sinh viên nơi đây thật sự đáng kinh ngạc. Họ học với sự chú tâm gần như tuyệt đối, lặng lẽ mà bền bỉ. Chúng tôi nhận ra cơ sở vật chất có thể xây bằng tiền, còn sự tập trung, kỷ luật và lòng ham học thì mỗi người phải tự rèn từng ngày.</p>
          <div className="mx-auto max-w-[440px] py-2">
            <ArticlePhoto photo={AIVORTEX_PHOTOS.marina} sizes="(max-width: 480px) 92vw, 440px" />
          </div>
        </StorySection>
        <StorySection title="Điều chúng tôi mang về">
          <p>Đặt hai nơi cạnh nhau, chúng tôi thấy NUS và Google gặp nhau ở cùng một điểm: sự tập trung. Một bên là học thuật nền tảng, một bên là thực tiễn đổi mới, nhưng cả hai đều cho thấy giá trị của việc dồn tâm sức vào điều mình đang làm.</p>
          <p>Bài học lớn nhất của đội là khi làm việc, hãy tập trung làm thật tốt những vấn đề mình đang có ngay bây giờ. Khi đã thật sự thành thạo một, hai việc hay một lĩnh vực, rất nhiều cánh cửa sẽ mở ra, kèm theo nhiều trải nghiệm và thử thách hơn. Chính chuyến đi này cũng là một cánh cửa như thế: nó mở ra sau khi cả đội dồn sức làm thật tốt một dự án tại AI Arena.</p>
          <p>Trở về, chúng tôi mang theo một mong muốn giản dị: học thật tốt, trở thành những người giỏi thật sự và đóng góp một phần cho đất nước.</p>
        </StorySection>
        <StorySection title="Đề xuất sau chuyến đi">
          <p>Để hành trình này được tiếp nối, đội AIVortex xin đề xuất ba hoạt động:</p>
          <ol className="m-0 list-decimal space-y-4 pl-6 marker:font-bold marker:text-[#1a73e8]">
            <li className="pl-1">
              <strong className="font-bold text-[#1c1b1b]">Lan tỏa trải nghiệm tới sinh viên.</strong> Tổ chức các buổi chia sẻ tại trường của các thành viên về hành trình AI Arena và chuyến đi Singapore, kèm phần thực hành ứng dụng AI. Một thành viên của đội đang là trainer của chương trình Gemini Academy for Students, nên các buổi chia sẻ có thể kết hợp với workshop của chương trình. Hành trình cũng có thể được kể lại qua podcast Đồng Trang Lứa do thành viên này thực hiện.
            </li>
            <li className="pl-1">
              <strong className="font-bold text-[#1c1b1b]">Đồng hành cùng các đội thi mùa sau.</strong> Chia sẻ kinh nghiệm, góp ý ý tưởng và sản phẩm cho các đội tham gia AI Arena mùa tiếp theo, theo kế hoạch của Ban Tổ chức.
            </li>
            <li className="pl-1">
              <strong className="font-bold text-[#1c1b1b]">Một dự án cộng đồng về người trẻ và công nghệ.</strong> Đội mong muốn xây dựng một dự án cộng đồng thực sự hữu ích, kết nối Google với người trẻ Việt Nam, và rất mong nhận được sự đồng hành của Ban Tổ chức, Đại học Quốc gia Hà Nội và Google.
            </li>
          </ol>
        </StorySection>
        <StorySection title="Lời cảm ơn">
          <p>Đội AIVortex xin chân thành cảm ơn Ban Tổ chức cuộc thi AI Arena: Viet Nam 2026, Đại học Quốc gia Hà Nội và Google đã mang đến cho đội chuyến đi đầy ý nghĩa này. Cảm ơn các anh chị nhân viên Google đã dành thời gian chia sẻ, các trường đại học đối tác tại Singapore đã tạo điều kiện cho đoàn tham quan, học hỏi, và nhà trường của các thành viên đã hỗ trợ để chúng tôi có thể tham gia.</p>
        </StorySection>

        <p className="display font-bold text-[#062f73]">Đội AIVortex – Vô địch AI Arena: Viet Nam 2026</p>
      </div>

      <div className="mt-12 flex justify-center">
        <Link
          href="/#aivortex-singapore"
          className="inline-flex items-center gap-2 rounded-full border border-[#1a73e8]/30 bg-white px-6 py-3 text-base font-extrabold text-[#1a73e8] no-underline transition hover:border-[#1a73e8] hover:bg-[#e8f0fe]"
        >
          <ArrowLeft className="h-5 w-5 shrink-0" aria-hidden />
          Về trang chủ
        </Link>
      </div>
    </article>
  );
}
