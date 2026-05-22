import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import { requireAuth } from '@/lib/middleware/auth';
import { loadTelemedicineBookingForStaff } from '@/lib/telemedicine/staffBookingAccess';

function fallbackPolish(raw: string): string {
  const lines = raw
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return raw.trim();
  return lines.map((l) => (l.startsWith('-') || l.startsWith('•') ? l : `- ${l}`)).join('\n');
}

export async function POST(req: NextRequest) {
  return requireAuth(req, async (_request: NextRequest, session: { user?: { id?: string } }) => {
    try {
      await dbConnect();
      const body = await req.json();
      const bookingId = String(body.bookingId || '').trim();
      const text = typeof body.text === 'string' ? body.text.slice(0, 14000) : '';
      const mode = String(body.mode || 'polish') as 'polish' | 'soap';

      if (!bookingId || !text.trim()) {
        return NextResponse.json({ error: 'bookingId and text are required' }, { status: 400 });
      }

      const allowed = await loadTelemedicineBookingForStaff(bookingId, session.user, 'assignedDoctorId status');
      if (!allowed) {
        return NextResponse.json({ error: 'Not found or you cannot access this visit' }, { status: 403 });
      }

      const key = process.env.OPENAI_API_KEY?.trim();
      if (!key) {
        return NextResponse.json({
          ok: true,
          usedAi: false,
          message: 'Add OPENAI_API_KEY to your server env for full AI polish. Applied basic bullet formatting.',
          text: fallbackPolish(text),
        });
      }

      const system =
        mode === 'soap'
          ? 'You are a clinical documentation assistant. Rewrite the clinician rough notes into a concise SOAP note (Subjective, Objective, Assessment, Plan). Use professional medical phrasing. Do not invent facts not implied by the input. If information is missing, write "Not documented" for that subsection.'
          : 'You are a clinical documentation assistant. Clean up and organize the clinician notes: fix grammar, use concise professional wording, preserve all clinical facts, and use short bullet lists where helpful. Do not invent diagnoses or findings not stated.';

      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: process.env.OPENAI_TELEMED_MODEL?.trim() || 'gpt-4o-mini',
          messages: [
            { role: 'system', content: system },
            {
              role: 'user',
              content: `Visit notes draft:\n\n${text}`,
            },
          ],
          max_tokens: 2000,
          temperature: 0.3,
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        console.error('[staff-notes-ai] OpenAI error', res.status, errText);
        return NextResponse.json(
          {
            ok: true,
            usedAi: false,
            message: 'AI service unavailable; applied basic formatting.',
            text: fallbackPolish(text),
          },
          { status: 200 }
        );
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const out = data.choices?.[0]?.message?.content?.trim();
      if (!out) {
        return NextResponse.json({ ok: true, usedAi: false, text: fallbackPolish(text) });
      }

      return NextResponse.json({ ok: true, usedAi: true, text: out });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'AI request failed';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}
