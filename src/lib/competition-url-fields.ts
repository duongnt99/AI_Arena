import { z } from "zod";

export const optionalHttpUrlSchema = z
  .string()
  .trim()
  .default("")
  .refine((value) => value === "" || /^https?:\/\//i.test(value), {
    message: "URL phải bắt đầu bằng http:// hoặc https://",
  });

export function parseOptionalHttpUrl(value: unknown): string {
  return optionalHttpUrlSchema.parse(value ?? "");
}
