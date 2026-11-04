export type ParticipantProfileFieldKey =
  | "fullName"
  | "phoneNumber"
  | "facultyOrDepartment"
  | "major"
  | "studentId"
  | "academicYear"
  | "provinceOrCity"
  | "shortBio";

export type ParticipantProfileFieldDefinition = {
  key: ParticipantProfileFieldKey;
  label: string;
  maxLength: number;
  required: true;
};

const PROFILE_FIELD_LIMITS = {
  fullName: 120,
  phoneNumber: 20,
  facultyOrDepartment: 200,
  major: 120,
  studentId: 32,
  academicYear: 20,
  provinceOrCity: 100,
  shortBio: 500,
} as const;

/** Canonical personal-profile text fields (institution handled separately). */
export const PARTICIPANT_PROFILE_TEXT_FIELDS: ParticipantProfileFieldDefinition[] = [
  { key: "fullName", label: "Họ và tên", maxLength: PROFILE_FIELD_LIMITS.fullName, required: true },
  { key: "phoneNumber", label: "Số điện thoại", maxLength: PROFILE_FIELD_LIMITS.phoneNumber, required: true },
  { key: "facultyOrDepartment", label: "Khoa/đơn vị", maxLength: PROFILE_FIELD_LIMITS.facultyOrDepartment, required: true },
  { key: "major", label: "Ngành", maxLength: PROFILE_FIELD_LIMITS.major, required: true },
  { key: "studentId", label: "Mã sinh viên", maxLength: PROFILE_FIELD_LIMITS.studentId, required: true },
  { key: "academicYear", label: "Khóa", maxLength: PROFILE_FIELD_LIMITS.academicYear, required: true },
  { key: "provinceOrCity", label: "Tỉnh/thành", maxLength: PROFILE_FIELD_LIMITS.provinceOrCity, required: true },
  { key: "shortBio", label: "Giới thiệu ngắn", maxLength: PROFILE_FIELD_LIMITS.shortBio, required: true },
];

export const INSTITUTION_FIELD_LABEL = "Trường";
export const CUSTOM_INSTITUTION_FIELD_LABEL = "Tên trường/đơn vị";
