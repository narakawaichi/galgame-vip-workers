import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ok, err, errorResponse } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { mailLayout, sendMail } from '@/lib/mail';

const schema = z.object({ to: z.string().trim().email() });

export async function POST(req: NextRequest) {
  try {
    const r = await requireAdmin();
    if ('response' in r) return r.response;
    const body = (await req.json().catch(() => null)) as unknown;
    const { to } = schema.parse(body);
    const html = mailLayout({
      title: '测试邮件',
      intro: '如果你看到这封邮件，说明 SMTP 配置已正常工作。',
      body: '<p style="color:#555;">这是一封来自 Galgame VIP 后台的测试邮件，仅用于验证外部 SMTP 发件配置。</p>',
    });
    const messageId = await sendMail({ to, subject: '【Galgame VIP】测试邮件', html });
    return ok({ messageId });
  } catch (e) {
    if (e instanceof Error) return err('MAIL_ERROR', e.message, 500);
    return errorResponse(e);
  }
}
