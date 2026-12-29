/** Bài viết của đội AIVortex (vô địch AI Arena: Viet Nam 2026) sau chuyến đi Singapore. */
export const AIVORTEX_STORY_SLUG = "aivortex-singapore";
export const AIVORTEX_STORY_HREF = `/tin-tuc/${AIVORTEX_STORY_SLUG}`;

export const AIVORTEX_STORY = {
  title: "AIVortex ở Singapore: ba ngày học hỏi tại Google và NUS",
  publishedLabel: "21/12/2026",
  publishedIso: "2026-12-21",
  lead: "Từ ngày 16 đến 20/12/2026, đội AIVortex, nhà vô địch AI Arena: Viet Nam 2026, đã tham quan và học tập tại Văn phòng Google khu vực Châu Á – Thái Bình Dương và Đại học Quốc gia Singapore (NUS).",
  leadContinued:
    "Bài viết ghi lại những gì đội đã thấy, những bài học đội mang về và một số đề xuất để hành trình này được tiếp nối.",
  quote: "Hãy cố gắng làm thật tốt một việc.",
  quoteSource: "Lời khuyên từ các anh chị nhân viên Google",
} as const;

export const AIVORTEX_PHOTOS = {
  lobby: {
    src: "/landing/aivortex/google-lobby.webp",
    width: 1800,
    height: 1350,
    alt: "Đoàn AIVortex chụp ảnh trước logo Google được trang trí Giáng sinh tại sảnh văn phòng",
    caption: "Tại văn phòng Google khu vực Châu Á – Thái Bình Dương",
  },
  marina: {
    src: "/landing/aivortex/marina-bay.webp",
    width: 1200,
    height: 1600,
    alt: "Ba thành viên AIVortex bên bờ vịnh, phía sau là tòa nhà Marina Bay Sands",
    caption: "Bên vịnh Marina, Singapore",
  },
  entrance: {
    src: "/landing/aivortex/google-entrance.webp",
    width: 1800,
    height: 1350,
    alt: "Thành viên AIVortex bên logo Google nhiều màu ở lối vào văn phòng",
    caption: "Lối vào văn phòng Google",
  },
  pantry: {
    src: "/landing/aivortex/google-pantry.webp",
    width: 1463,
    height: 980,
    alt: "Thành viên AIVortex sau quầy có logo Google tại khu ăn uống của văn phòng",
    caption: "Khu ăn uống trong văn phòng Google",
  },
} as const;

export type AivortexPhoto = (typeof AIVORTEX_PHOTOS)[keyof typeof AIVORTEX_PHOTOS];
