// supabase/functions/certification-expiry-check/index.ts
//
// Deno Edge Function — run daily (see README.md for the pg_cron schedule).
// Scans `certifications` for instance rows (employee_id is not null) expiring
// within 90/60/30/7 days, writes an in-app `notifications` row for the
// employee (and their supervisor + risk_manager/admin once inside 30 days),
// dedupes against `certification_notification_log` so the same threshold
// never fires twice for the same cert, and sends an email via Resend.
//
// Deploy:  supabase functions deploy certification-expiry-check --no-verify-jwt
// Secrets: supabase secrets set RESEND_API_KEY=... NOTIFY_FROM_EMAIL=alerts@yourdomain.com
// (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected automatically.)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const THRESHOLDS = [90, 60, 30, 7] as const;

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const resendApiKey = Deno.env.get('RESEND_API_KEY'); // optional — email is best-effort
const fromEmail = Deno.env.get('NOTIFY_FROM_EMAIL') ?? 'alerts@scopgard.app';

const supabase = createClient(supabaseUrl, serviceRoleKey);

function severityFor(daysLeft: number): 'info' | 'warning' | 'critical' {
  if (daysLeft <= 7) return 'critical';
  if (daysLeft <= 30) return 'warning';
  return 'info';
}

async function sendEmail(to: string, subject: string, body: string) {
  if (!resendApiKey) {
    console.log(`[email skipped - no RESEND_API_KEY] to=${to} subject=${subject}`);
    return;
  }
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to,
        subject,
        html: `<p>${body}</p><p style="color:#888;font-size:12px">Sent automatically by Scopgard Compliance Alerts.</p>`,
      }),
    });
  } catch (err) {
    console.error('Resend email failed', err);
  }
}

Deno.serve(async () => {
  const today = new Date();
  const results: Record<string, unknown>[] = [];

  for (const threshold of THRESHOLDS) {
    const cutoff = new Date(today.getTime() + threshold * 86400000).toISOString().slice(0, 10);
    const nextCutoff = new Date(today.getTime() + (threshold + 1) * 86400000).toISOString().slice(0, 10);

    // Certifications whose expiry falls exactly on this threshold's day
    // (checking the whole window keeps this idempotent even if a run is missed;
    // the dedupe log below still prevents double-sends).
    const { data: certs, error } = await supabase
      .from('certifications')
      .select('id, name, expiry_date, employee_id, employees:employee_id(id, name, email, user_id, supervisor_id, role_id)')
      .not('employee_id', 'is', null)
      .lte('expiry_date', nextCutoff)
      .gte('expiry_date', today.toISOString().slice(0, 10));

    if (error) { console.error(error); continue; }

    for (const cert of certs ?? []) {
      if (!cert.expiry_date) continue;
      const daysLeft = Math.round((new Date(cert.expiry_date).getTime() - today.getTime()) / 86400000);
      if (daysLeft > threshold) continue; // belongs to a smaller threshold bucket

      // Dedupe: has this cert/threshold combo already been sent?
      const { data: existing } = await supabase
        .from('certification_notification_log')
        .select('certification_id')
        .eq('certification_id', cert.id)
        .eq('threshold_days', threshold)
        .maybeSingle();
      if (existing) continue;

      const employee = Array.isArray(cert.employees) ? cert.employees[0] : cert.employees;
      if (!employee) continue;

      const severity = severityFor(daysLeft);
      const title = `Certification expiring: ${cert.name}`;
      const body = `${employee.name}'s "${cert.name}" certification expires in ${daysLeft} day(s) (${cert.expiry_date}).`;

      // Notify the employee (if they have app access) ...
      const recipients: string[] = [];
      if (employee.user_id) recipients.push(employee.user_id);

      // ... and, once inside 30 days, escalate to their supervisor + org
      // compliance roles (risk_manager, admin) so it doesn't get missed.
      if (threshold <= 30) {
        const { data: escalation } = await supabase
          .from('profiles')
          .select('id')
          .in('role', ['risk_manager', 'admin']);
        for (const row of escalation ?? []) recipients.push(row.id);

        if (employee.supervisor_id) {
          const { data: sup } = await supabase
            .from('employees')
            .select('user_id')
            .eq('id', employee.supervisor_id)
            .maybeSingle();
          if (sup?.user_id) recipients.push(sup.user_id);
        }
      }

      const uniqueRecipients = [...new Set(recipients)];
      for (const userId of uniqueRecipients) {
        await supabase.from('notifications').insert({
          user_id: userId, title, body, severity,
        });
      }

      if (employee.email) {
        await sendEmail(employee.email, title, body);
      }

      await supabase.from('certification_notification_log').insert({
        certification_id: cert.id,
        threshold_days: threshold,
      });

      results.push({ certificationId: cert.id, employee: employee.name, daysLeft, threshold, notified: uniqueRecipients.length });
    }
  }

  return new Response(JSON.stringify({ ok: true, processed: results.length, results }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
