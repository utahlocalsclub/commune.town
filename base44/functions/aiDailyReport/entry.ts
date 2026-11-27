import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { actingAccountId } from '../../shared/accountScope.ts';

// Daily AI report — the AIs learn from how the whole site is used. Every day
// this pulls the last 24h of AI interactions, voice commands, user training
// notes, and team activity; asks the LLM to summarize what's popular, what's
// broken, and what users are struggling with; emails that report to every
// admin; and saves the key insights as training memory for the Tutorial Guide
// & Training Manager AIs so their tips keep improving as the site changes.
// (Runs from the "AI Daily Report" scheduled workflow — no user auth.)

export default async function aiDailyReport(req) {
  try {
    const base44 = createClientFromRequest(req);
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const ownerId = await actingAccountId(base44);
    const [interactions, voiceLogs, trainings, feed] = await Promise.all([
      base44.asServiceRole.entities.AIInteraction.filter({ created_by_id: ownerId }, "-created_date", 500).catch(() => []),
      base44.asServiceRole.entities.VoiceCommandLog.filter({ created_by_id: ownerId }, "-created_date", 500).catch(() => []),
      base44.asServiceRole.entities.AgentTraining.filter({ created_by_id: ownerId }, "-created_date", 300).catch(() => []),
      base44.asServiceRole.entities.TeamActivityEvent.filter({ user_id: ownerId }, "-created_date", 500).catch(() => []),
    ]);

    const recent = (arr) => (arr || []).filter(r => r.created_date && r.created_date >= since);

    const aiEvents = recent(interactions);
    const voiceEvents = recent(voiceLogs);
    const trainingEvents = recent(trainings);
    const feedEvents = recent(feed);

    // What's popular — which pages/features the AIs were used on most.
    const scopeCount = {};
    aiEvents.forEach(e => { const k = e.scope || "unknown"; scopeCount[k] = (scopeCount[k] || 0) + 1; });

    const failedVoice = voiceEvents.filter(v => v.status === "failed" || /error/i.test(v.response_summary || ""));
    const complaintRe = /broken|doesn'?t work|does not work|issue|problem|confus|complain|can'?t|cannot|error|stuck|fail|crash|wrong/i;
    const complaints = trainingEvents.filter(t => complaintRe.test(t.content || ""));

    const summaryInput = {
      ai_interactions_last_24h: aiEvents.length,
      most_used_areas: Object.entries(scopeCount).sort((a, b) => b[1] - a[1]).slice(0, 10),
      voice_commands: voiceEvents.length,
      failed_voice_commands: failedVoice.map(f => ({ command: (f.command || "").slice(0, 120), error: (f.response_summary || "").slice(0, 200), agent: f.agent_name })).slice(0, 20),
      new_user_training_notes: trainingEvents.map(t => ({ agent: t.agent_id, text: (t.content || "").slice(0, 200) })).slice(0, 40),
      flagged_complaints: complaints.map(c => (c.content || "").slice(0, 200)).slice(0, 20),
      team_activity_events: feedEvents.length,
      recent_team_activity: feedEvents.map(f => `${f.action} ${f.entity_type} ${f.entity_name || ""}`.trim()).slice(0, 30),
    };

    // Structured sections from the LLM, rendered as a real HTML email — plain
    // text bodies collapse into one unreadable run-on line in Gmail.
    let sections = [];
    try {
      const res = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt: `You are the head of AI operations for Commune.town, a sales-enablement platform. Below is the last 24 hours of platform activity data. Write a DAILY ADMIN REPORT with these sections, in order: 1) "What's popular" (which pages/features/AIs users used most), 2) "Issues & complaints" (failed voice commands, user-reported problems — quote specifics), 3) "What the AIs learned", 4) "Suggested fixes or improvements" ranked by impact (bullets, each starting with a short (High/Medium/Low) priority tag). Be concise — 2-4 short paragraphs or bullets per section.\n\nDATA:\n${JSON.stringify(summaryInput, null, 2)}`,
        response_json_schema: {
          type: "object",
          properties: {
            sections: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  heading: { type: "string" },
                  paragraphs: { type: "array", items: { type: "string" } },
                  bullets: { type: "array", items: { type: "string" } },
                },
                required: ["heading"],
              },
            },
          },
          required: ["sections"],
        },
      });
      sections = res?.sections || [];
    } catch (e) { console.error("Report LLM failed:", e); }

    if (!sections.length) {
      sections = [{
        heading: "Summary",
        paragraphs: [`AI interactions: ${aiEvents.length}, voice commands: ${voiceEvents.length} (${failedVoice.length} failed), new training notes: ${trainingEvents.length}, team events: ${feedEvents.length}.`],
      }];
    }

    const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const today = new Date().toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
    const reportHtml = `<div style="font-family: Arial, Helvetica, sans-serif; max-width: 620px; margin: 0 auto; color: #1f2937; font-size: 14px; line-height: 1.6;">
  <div style="background: #0f172a; border-radius: 10px; padding: 18px 22px; margin-bottom: 18px;">
    <p style="margin: 0; font-size: 18px; font-weight: bold; color: #ffffff;">Commune.town — Daily Admin Report</p>
    <p style="margin: 4px 0 0; font-size: 12px; color: #94a3b8;">${today}</p>
  </div>
${sections.map(sec => `  <div style="margin-bottom: 20px;">
    <h2 style="margin: 0 0 8px; font-size: 15px; color: #0f172a; border-bottom: 2px solid #e2e8f0; padding-bottom: 4px;">${esc(sec.heading)}</h2>
${(sec.paragraphs || []).map(p => `    <p style="margin: 0 0 8px;">${esc(p)}</p>`).join("\n")}
${(sec.bullets || []).length ? `    <ul style="margin: 0 0 8px; padding-left: 20px;">\n${(sec.bullets || []).map(b => `      <li style="margin-bottom: 4px;">${esc(b)}</li>`).join("\n")}\n    </ul>` : ""}
  </div>`).join("\n")}
  <p style="margin: 24px 0 0; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 10px;">Auto-generated by your Commune.town AI team — daily digest.</p>
</div>`;
    const reportText = sections.map(sec => `${sec.heading}\n${(sec.paragraphs || []).join("\n\n")}${(sec.bullets || []).length ? "\n" + (sec.bullets || []).map(b => " - " + b).join("\n") : ""}`).join("\n\n");

    // Save the day's insight as training memory for the Tutorial Guide and the
    // Training Manager so their tips follow how the site is actually used.
    const insight = `Daily site insight (${new Date().toLocaleDateString()}): most used: ${Object.keys(scopeCount).slice(0, 5).join(", ") || "no activity"}; ${failedVoice.length} failed voice commands${complaints.length ? `, ${complaints.length} user complaints` : ""}. Use this to give better, current tips.`;
    for (const agentId of ["clippy", "tutorial"]) {
      try {
        await base44.asServiceRole.entities.AgentTraining.create({
          content: insight,
          category: "company",
          memory_level: "company",
          agent_id: agentId,
          source_type: "learned",
          title: `Daily site insight ${new Date().toISOString().slice(0, 10)}`,
          learned_from_feedback: true,
          is_active: true,
        });
      } catch (e) { console.error(`AgentTraining save failed for ${agentId}:`, e); }
    }

    // Email the report to every admin.
    let emailed = 0;
    try {
      const users = await base44.asServiceRole.entities.User.list("-created_date", 200);
      const admins = (users || []).filter(u => u.role === "admin" || u.role === "super_admin");
      for (const a of admins) {
        try {
          await base44.asServiceRole.integrations.Core.SendEmail({
            to: a.email,
            subject: `Commune.town — Daily AI Report (${new Date().toLocaleDateString()})`,
            html: reportHtml,
            text: reportText,
          });
          emailed++;
        } catch (e) { console.error(`Email to ${a.email} failed:`, e); }
      }
    } catch (e) { console.error("Admin list failed:", e); }

    return Response.json({
      success: true,
      emailed,
      ai_interactions: aiEvents.length,
      voice_commands: voiceEvents.length,
      failed_voice: failedVoice.length,
      training_notes: trainingEvents.length,
      report: reportText,
    });
  } catch (error) {
    console.error("aiDailyReport error:", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}