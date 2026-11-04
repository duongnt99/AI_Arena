import { isSelectableInstitution, VNU_MEMBER_SCHOOL_CODES } from "@/server/domain/institution-normalization";
import type { ProfileInstitutionLike } from "@/server/domain/institution-display";
import { foldVietnamPlaceText } from "@/server/domain/vietnam-region";

export const INSTITUTION_LOCALITY_UNKNOWN = "Chưa xác định";

/** Longest phrase first — matched against folded official institution name. */
const INSTITUTION_NAME_LOCALITY_RULES: Array<{ phrase: string; label: string }> = [
  { phrase: "dai hoc quoc gia tp ho chi minh", label: "TP. Hồ Chí Minh" },
  { phrase: "quoc gia tp ho chi minh", label: "TP. Hồ Chí Minh" },
  { phrase: "dai hoc quoc gia ha noi", label: "Hà Nội" },
  { phrase: "quoc gia ha noi", label: "Hà Nội" },
  { phrase: "dhqg ha noi", label: "Hà Nội" },
  { phrase: "dhqg tphcm", label: "TP. Hồ Chí Minh" },
  { phrase: "thanh pho ho chi minh", label: "TP. Hồ Chí Minh" },
  { phrase: "thanh pho ha noi", label: "Hà Nội" },
  { phrase: "tp ho chi minh", label: "TP. Hồ Chí Minh" },
  { phrase: "thua thien hue", label: "Thừa Thiên Huế" },
  { phrase: "thanh pho vinh", label: "Vinh" },
  { phrase: "dai hoc vinh", label: "Vinh" },
  { phrase: "buon ma thuot", label: "Buôn Ma Thuột" },
  { phrase: "ho chi minh", label: "TP. Hồ Chí Minh" },
  { phrase: "sai gon", label: "TP. Hồ Chí Minh" },
  { phrase: "tp hcm", label: "TP. Hồ Chí Minh" },
  { phrase: "tphcm", label: "TP. Hồ Chí Minh" },
  { phrase: "tp hcm", label: "TP. Hồ Chí Minh" },
  { phrase: "ha noi", label: "Hà Nội" },
  { phrase: "ha giang", label: "Hà Giang" },
  { phrase: "cao bang", label: "Cao Bằng" },
  { phrase: "bac kan", label: "Bắc Kạn" },
  { phrase: "bac can", label: "Bắc Kạn" },
  { phrase: "tuyen quang", label: "Tuyên Quang" },
  { phrase: "lao cai", label: "Lào Cai" },
  { phrase: "dien bien", label: "Điện Biên" },
  { phrase: "lai chau", label: "Lai Châu" },
  { phrase: "son la", label: "Sơn La" },
  { phrase: "yen bai", label: "Yên Bái" },
  { phrase: "hoa binh", label: "Hòa Bình" },
  { phrase: "thai nguyen", label: "Thái Nguyên" },
  { phrase: "lang son", label: "Lạng Sơn" },
  { phrase: "quang ninh", label: "Quảng Ninh" },
  { phrase: "ha long", label: "Hạ Long" },
  { phrase: "bac giang", label: "Bắc Giang" },
  { phrase: "phu tho", label: "Phú Thọ" },
  { phrase: "viet tri", label: "Việt Trì" },
  { phrase: "vinh phuc", label: "Vĩnh Phúc" },
  { phrase: "bac ninh", label: "Bắc Ninh" },
  { phrase: "hai duong", label: "Hải Dương" },
  { phrase: "hai phong", label: "Hải Phòng" },
  { phrase: "hung yen", label: "Hưng Yên" },
  { phrase: "thai binh", label: "Thái Bình" },
  { phrase: "ha nam", label: "Hà Nam" },
  { phrase: "nam dinh", label: "Nam Định" },
  { phrase: "ninh binh", label: "Ninh Bình" },
  { phrase: "thanh hoa", label: "Thanh Hóa" },
  { phrase: "nghe an", label: "Nghệ An" },
  { phrase: "ha tinh", label: "Hà Tĩnh" },
  { phrase: "quang binh", label: "Quảng Bình" },
  { phrase: "quang tri", label: "Quảng Trị" },
  { phrase: "da nang", label: "Đà Nẵng" },
  { phrase: "quang nam", label: "Quảng Nam" },
  { phrase: "hoi an", label: "Hội An" },
  { phrase: "quang ngai", label: "Quảng Ngãi" },
  { phrase: "binh dinh", label: "Bình Định" },
  { phrase: "quy nhon", label: "Quy Nhơn" },
  { phrase: "phu yen", label: "Phú Yên" },
  { phrase: "khanh hoa", label: "Khánh Hòa" },
  { phrase: "nha trang", label: "Nha Trang" },
  { phrase: "ninh thuan", label: "Ninh Thuận" },
  { phrase: "phan rang", label: "Phan Rang" },
  { phrase: "binh thuan", label: "Bình Thuận" },
  { phrase: "phan thiet", label: "Phan Thiết" },
  { phrase: "kon tum", label: "Kon Tum" },
  { phrase: "gia lai", label: "Gia Lai" },
  { phrase: "pleiku", label: "Pleiku" },
  { phrase: "dak lak", label: "Đắk Lắk" },
  { phrase: "dac lac", label: "Đắk Lắk" },
  { phrase: "dak nong", label: "Đắk Nông" },
  { phrase: "dac nong", label: "Đắk Nông" },
  { phrase: "lam dong", label: "Lâm Đồng" },
  { phrase: "da lat", label: "Đà Lạt" },
  { phrase: "hue", label: "Huế" },
  { phrase: "binh phuoc", label: "Bình Phước" },
  { phrase: "tay ninh", label: "Tây Ninh" },
  { phrase: "dong nai", label: "Đồng Nai" },
  { phrase: "bien hoa", label: "Biên Hòa" },
  { phrase: "ba ria", label: "Bà Rịa" },
  { phrase: "vung tau", label: "Vũng Tàu" },
  { phrase: "long an", label: "Long An" },
  { phrase: "tien giang", label: "Tiền Giang" },
  { phrase: "my tho", label: "Mỹ Tho" },
  { phrase: "ben tre", label: "Bến Tre" },
  { phrase: "tra vinh", label: "Trà Vinh" },
  { phrase: "vinh long", label: "Vĩnh Long" },
  { phrase: "dong thap", label: "Đồng Tháp" },
  { phrase: "an giang", label: "An Giang" },
  { phrase: "kien giang", label: "Kiên Giang" },
  { phrase: "can tho", label: "Cần Thơ" },
  { phrase: "hau giang", label: "Hậu Giang" },
  { phrase: "soc trang", label: "Sóc Trăng" },
  { phrase: "bac lieu", label: "Bạc Liêu" },
  { phrase: "ca mau", label: "Cà Mau" },
  { phrase: "binh duong", label: "Bình Dương" },
  { phrase: "thu dau mot", label: "Thủ Dầu Một" },
];

const SORTED_NAME_RULES = [...INSTITUTION_NAME_LOCALITY_RULES].sort((a, b) => b.phrase.length - a.phrase.length);

const INSTITUTION_CODE_LOCALITY: Record<string, string> = {
  "VNU-HCM": "TP. Hồ Chí Minh",
  VNU: "Hà Nội",
};
for (const code of VNU_MEMBER_SCHOOL_CODES) {
  INSTITUTION_CODE_LOCALITY[code] = "Hà Nội";
}

export function inferInstitutionProvinceLabel(input: {
  code?: string | null;
  name?: string | null;
}): string | null {
  const code = (input.code ?? "").trim().toUpperCase();
  if (code && INSTITUTION_CODE_LOCALITY[code]) {
    return INSTITUTION_CODE_LOCALITY[code];
  }

  const folded = foldVietnamPlaceText(input.name ?? "");
  if (!folded) return null;
  const padded = ` ${folded} `;
  for (const rule of SORTED_NAME_RULES) {
    if (padded.includes(` ${rule.phrase} `)) return rule.label;
  }
  return null;
}

export function resolveInstitutionLocalityForRanking(
  profile: ProfileInstitutionLike | null | undefined,
): {
  institutionProvinceOrCity: string;
  participantProvinceOrCity: string | null;
} {
  const participantProvince = profile?.provinceOrCity?.trim() || null;
  const ref = profile?.institutionRef;
  const isCanonical =
    Boolean(ref?.code && ref.name && isSelectableInstitution(ref.code, ref.name));

  if (isCanonical && ref) {
    const fromInstitution = inferInstitutionProvinceLabel({ code: ref.code, name: ref.name });
    return {
      institutionProvinceOrCity: fromInstitution ?? INSTITUTION_LOCALITY_UNKNOWN,
      participantProvinceOrCity: participantProvince,
    };
  }

  return {
    institutionProvinceOrCity: participantProvince ?? INSTITUTION_LOCALITY_UNKNOWN,
    participantProvinceOrCity: participantProvince,
  };
}
