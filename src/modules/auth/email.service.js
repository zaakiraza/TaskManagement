import nodemailer from 'nodemailer';

let transporter;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER ? {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD,
      } : undefined,
    });
  }
  return transporter;
}

export async function sendVerificationEmail({ email, name, url }) {
  if (!process.env.SMTP_HOST) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Configure SMTP_HOST before sending verification emails in production.');
    }
    console.info(`\n[Taskboard development email]\nTo: ${email}\nHi ${name}, verify your account:\n${url}\n`);
    return;
  }

  await getTransporter().sendMail({
    from: process.env.MAIL_FROM || 'Taskboard <no-reply@localhost>',
    to: email,
    subject: 'Verify your Taskboard account',
    text: `Hi ${name}, verify your email and set your password using this link: ${url}`,
    html: `<p>Hi ${escapeHtml(name)},</p><p><a href="${url}">Verify your email and set your password</a></p><p>This link expires in 24 hours.</p>`,
  });
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}
