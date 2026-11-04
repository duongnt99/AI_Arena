import { nanoid } from "nanoid";
import { getEnv } from "@/config/env";
import { logger } from "@/lib/logging";
import { escapeEmailHtml } from "@/server/domain/email";
import { sendEmail } from "@/server/email/email-service";

function buildAppUrl(path: string) {
  const base = getEnv().APP_URL.replace(/\/$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

function transactionalEmailLayout(title: string, bodyHtml: string) {
  return `<!DOCTYPE html>
<html lang="vi">
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:Arial,sans-serif;color:#0f172a;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;">
      <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;">${escapeEmailHtml(title)}</h1>
      ${bodyHtml}
      <p style="margin:24px 0 0;font-size:12px;color:#64748b;">Ban Tổ chức AI Arena Viet Nam 2026</p>
    </div>
  </body>
</html>`;
}

export async function sendRegistrationUpdateRequestEmail(params: {
  to: string;
  adminMessage: string;
}) {
  const subject = "[AI Arena Viet Nam 2026] Yêu cầu cập nhật hồ sơ đăng ký";
  const loginUrl = buildAppUrl("/dashboard/dang-ky");
  const text = [
    "Ban Tổ chức AI Arena Viet Nam 2026 đề nghị đội của bạn kiểm tra và cập nhật hồ sơ đăng ký.",
    "",
    "Nội dung từ Ban Tổ chức:",
    "",
    params.adminMessage,
    "",
    "Vui lòng đăng nhập hệ thống để kiểm tra và hoàn thiện hồ sơ:",
    loginUrl,
    "",
    "Trân trọng,",
    "Ban Tổ chức AI Arena Viet Nam 2026",
  ].join("\n");

  const html = transactionalEmailLayout(
    "Yêu cầu cập nhật hồ sơ đăng ký",
    `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;">Ban Tổ chức AI Arena Viet Nam 2026 đề nghị đội của bạn kiểm tra và cập nhật hồ sơ đăng ký.</p>
     <p style="margin:0 0 8px;font-size:14px;font-weight:600;">Nội dung từ Ban Tổ chức:</p>
     <p style="margin:0 0 20px;font-size:15px;line-height:1.6;white-space:pre-wrap;">${escapeEmailHtml(params.adminMessage)}</p>
     <p style="margin:0 0 20px;"><a href="${loginUrl}" style="display:inline-block;background:#4285F4;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:600;">Xem hồ sơ</a></p>
     <p style="margin:0;font-size:13px;line-height:1.6;color:#475569;">Hoặc mở liên kết: <a href="${loginUrl}">${escapeEmailHtml(loginUrl)}</a></p>`,
  );

  try {
    await sendEmail({
      to: params.to,
      subject,
      text,
      html,
      deliveryId: `registration-update:${nanoid()}`,
    });
    return { ok: true as const };
  } catch (error) {
    logger.error("Failed to send registration update email", { to: params.to, error: String(error) });
    return { ok: false as const, error: String(error) };
  }
}

export async function sendTeamMemberSupplementRequestEmail(params: {
  to: string;
  adminMessage: string;
}) {
  const subject = "[AI Arena Viet Nam 2026] Yêu cầu bổ sung thành viên đội thi";
  const loginUrl = buildAppUrl("/dashboard/dang-ky");
  const text = [
    "Ban Tổ chức AI Arena Viet Nam 2026 yêu cầu đội của bạn bổ sung thành viên để đáp ứng thể thức thi đội.",
    "",
    "Nội dung từ Ban Tổ chức:",
    "",
    params.adminMessage,
    "",
    "Vui lòng đăng nhập hệ thống để cập nhật hồ sơ đội:",
    loginUrl,
    "",
    "Trân trọng,",
    "Ban Tổ chức AI Arena Viet Nam 2026",
  ].join("\n");

  const html = transactionalEmailLayout(
    "Yêu cầu bổ sung thành viên đội thi",
    `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;">Ban Tổ chức AI Arena Viet Nam 2026 yêu cầu đội của bạn bổ sung thành viên để đáp ứng thể thức thi đội.</p>
     <p style="margin:0 0 8px;font-size:14px;font-weight:600;">Nội dung từ Ban Tổ chức:</p>
     <p style="margin:0 0 20px;font-size:15px;line-height:1.6;white-space:pre-wrap;">${escapeEmailHtml(params.adminMessage)}</p>
     <p style="margin:0 0 20px;"><a href="${loginUrl}" style="display:inline-block;background:#4285F4;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:600;">Cập nhật hồ sơ đội</a></p>`,
  );

  try {
    await sendEmail({
      to: params.to,
      subject,
      text,
      html,
      deliveryId: `team-member-supplement:${nanoid()}`,
    });
    return { ok: true as const };
  } catch (error) {
    logger.error("Failed to send team member supplement email", { to: params.to, error: String(error) });
    return { ok: false as const, error: String(error) };
  }
}

export async function sendParticipantBroadcastEmail(params: {
  to: string;
  subject: string;
  adminMessage: string;
}) {
  const loginUrl = buildAppUrl("/dashboard/dang-ky");
  const text = [params.adminMessage, "", "Xem thông tin đăng ký:", loginUrl].join("\n");
  const html = transactionalEmailLayout(
    params.subject.replace(/^\[AI Arena Viet Nam 2026\]\s*/i, ""),
    `<p style="margin:0 0 20px;font-size:15px;line-height:1.6;white-space:pre-wrap;">${escapeEmailHtml(params.adminMessage)}</p>
     <p style="margin:0;"><a href="${loginUrl}" style="display:inline-block;background:#4285F4;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:600;">Đăng ký dự thi</a></p>`,
  );

  try {
    await sendEmail({
      to: params.to,
      subject: params.subject,
      text,
      html,
      deliveryId: `participant-broadcast:${nanoid()}`,
    });
    return { ok: true as const };
  } catch (error) {
    logger.error("Failed to send participant broadcast email", { to: params.to, error: String(error) });
    return { ok: false as const, error: String(error) };
  }
}

export async function sendLegacyIndividualConversionEmail(params: {
  to: string;
  adminMessage: string;
}) {
  const subject = "[AI Arena Viet Nam 2026] Yêu cầu chuyển sang đăng ký đội";
  const loginUrl = buildAppUrl("/dashboard/dang-ky");
  const text = [
    "Ban Tổ chức AI Arena Viet Nam 2026 yêu cầu bạn hoàn thiện hồ sơ theo hình thức thi đội.",
    "",
    "Nội dung từ Ban Tổ chức:",
    "",
    params.adminMessage,
    "",
    "Vui lòng đăng nhập hệ thống để bổ sung thành viên và cập nhật hồ sơ đội:",
    loginUrl,
  ].join("\n");

  const html = transactionalEmailLayout(
    "Yêu cầu chuyển sang đăng ký đội",
    `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;">Ban Tổ chức AI Arena Viet Nam 2026 yêu cầu bạn hoàn thiện hồ sơ theo hình thức thi đội.</p>
     <p style="margin:0 0 8px;font-size:14px;font-weight:600;">Nội dung từ Ban Tổ chức:</p>
     <p style="margin:0 0 20px;font-size:15px;line-height:1.6;white-space:pre-wrap;">${escapeEmailHtml(params.adminMessage)}</p>
     <p style="margin:0 0 20px;"><a href="${loginUrl}" style="display:inline-block;background:#4285F4;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:600;">Cập nhật hồ sơ đội</a></p>`,
  );

  try {
    await sendEmail({
      to: params.to,
      subject,
      text,
      html,
      deliveryId: `legacy-individual-conversion:${nanoid()}`,
    });
    return { ok: true as const };
  } catch (error) {
    logger.error("Failed to send legacy individual conversion email", { to: params.to, error: String(error) });
    return { ok: false as const, error: String(error) };
  }
}

export async function sendPersonalProfileUpdateRequestEmail(params: {
  to: string;
  adminMessage: string;
}) {
  const subject = "[AI Arena Viet Nam 2026] Yêu cầu cập nhật hồ sơ cá nhân";
  const loginUrl = buildAppUrl("/dashboard/ho-so");
  const text = [
    "Ban Tổ chức AI Arena Viet Nam 2026 đề nghị bạn cập nhật hồ sơ cá nhân.",
    "",
    "Nội dung từ Ban Tổ chức:",
    "",
    params.adminMessage,
    "",
    "Vui lòng đăng nhập hệ thống để hoàn thiện hồ sơ:",
    loginUrl,
    "",
    "Trân trọng,",
    "Ban Tổ chức AI Arena Viet Nam 2026",
  ].join("\n");

  const html = transactionalEmailLayout(
    "Yêu cầu cập nhật hồ sơ cá nhân",
    `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;">Ban Tổ chức AI Arena Viet Nam 2026 đề nghị bạn cập nhật hồ sơ cá nhân.</p>
     <p style="margin:0 0 8px;font-size:14px;font-weight:600;">Nội dung từ Ban Tổ chức:</p>
     <p style="margin:0 0 20px;font-size:15px;line-height:1.6;white-space:pre-wrap;">${escapeEmailHtml(params.adminMessage)}</p>
     <p style="margin:0 0 20px;"><a href="${loginUrl}" style="display:inline-block;background:#4285F4;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:600;">Cập nhật hồ sơ</a></p>`,
  );

  try {
    await sendEmail({
      to: params.to,
      subject,
      text,
      html,
      deliveryId: `profile-update:${nanoid()}`,
    });
    return { ok: true as const };
  } catch (error) {
    logger.error("Failed to send personal profile update email", { to: params.to, error: String(error) });
    return { ok: false as const, error: String(error) };
  }
}
