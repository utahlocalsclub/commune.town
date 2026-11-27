// AI Loops: a chain of AIs reviews the owner's results on a schedule, learns
// from past runs + feedback, and proposes actions. Suggest-mode runs wait for
// approval; autonomous runs apply their actions straight away.

const arr = (r) => (Array.isArray(r) ? r : (r?.items || []));
const DAY = 86400000;

// Next run time in UTC for a loop's local schedule.
export function nextRunAt(loop, from = new Date()) {
  if (!loop.schedule || loop.schedule === 'manual') return null;
  const off = (loop.tz_offset_minutes || 0) * 60000;
  const local = new Date(from.getTime() - off);
  const c = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), loop.run_hour ?? 7, 0, 0));
  if (c <= local) c.setTime(c.getTime() + DAY);
  for (let i = 0; i < 8; i++) {
    const d = c.getUTCDay();
    if (loop.schedule === 'weekdays' && (d === 0 || d === 6)) { c.setTime(c.getTime() + DAY); continue; }
    if (loop.schedule === 'weekly' && d !== (loop.run_day ?? 1)) { c.setTime(c.getTime() + DAY); continue; }
    break;
  }
  return new Date(c.getTime() + off).toISOString();
}

async function safe(fn) { try { return await fn(); } catch (e) { return `unavailable (${e?.message || e})`; } }

// Owner-scoped snapshot of the numbers the loop watches.
async function gatherData(svc, ownerId, sources) {
  const since = new Date(Date.now() - 7 * DAY).toISOString();
  const out = {};
  const want = new Set(sources?.length ? sources : ['pipeline', 'calls', 'workflows', 'tasks']);
  const jobs = [];
  if (want.has('pipeline')) jobs.push(safe(async () => {
    const opps = arr(await svc.entities.Opportunity.filter({ created_by_id: ownerId }, '-updated_date', 300));
    const byStage = {};
    opps.forEach(o => { const k = o.pipeline_stage || o.status || 'unknown'; byStage[k] = (byStage[k] || 0) + 1; });
    out.pipeline = { total: opps.length, by_stage: byStage, moved_last_7d: opps.filter(o => o.updated_date >= since).length };
  }));
  if (want.has('calls')) jobs.push(safe(async () => {
    const s = arr(await svc.entities.CallSession.filter({ created_by_id: ownerId, updated_date: { $gte: since } }, '-updated_date', 50));
    let calls = 0, seconds = 0, spoke = 0, vm = 0, meetings = 0;
    s.forEach(x => {
      calls += x.contacts_called || 0; seconds += x.total_seconds || 0;
      (x.session_log || []).forEach(e => { if (e.spokenTo) spoke++; if (e.leftVM) vm++; if (e.meetingBooked) meetings++; });
    });
    out.calls_last_7d = { sessions: s.length, calls_made: calls, minutes: Math.round(seconds / 60), spoke_to: spoke, left_vm: vm, meetings_booked: meetings };
  }));
  if (want.has('workflows')) jobs.push(safe(async () => {
    const autos = arr(await svc.entities.Automation.filter({ created_by_id: ownerId }, '-updated_date', 50));
    const enr = arr(await svc.entities.WorkflowEnrollment.filter({ user_id: ownerId, updated_date: { $gte: since } }, '-updated_date', 500));
    const stats = {};
    enr.forEach(e => {
      const k = e.automation_name || e.automation_id;
      stats[k] = stats[k] || { enrolled: 0, opened: 0, replied: 0, stopped: 0 };
      stats[k].enrolled++; if (e.opens > 0) stats[k].opened++; if (e.reply_count > 0) stats[k].replied++; if (e.status === 'stopped') stats[k].stopped++;
    });
    out.workflows = { active: autos.filter(a => a.status === 'active').map(a => `${a.name} (${a.trigger})`), last_7d: stats };
  }));
  if (want.has('tasks')) jobs.push(safe(async () => {
    const t = arr(await svc.entities.TodoItem.filter({ created_by_id: ownerId, updated_date: { $gte: since } }, '-updated_date', 300));
    const now = new Date().toISOString();
    out.tasks_last_7d = {
      completed: t.filter(x => x.status === 'completed').length,
      open: t.filter(x => ['pending', 'open', 'in_progress'].includes(x.status)).length,
      overdue: t.filter(x => ['pending', 'open', 'in_progress'].includes(x.status) && x.due_date && x.due_date < now).length,
    };
  }));
  if (want.has('contacts')) jobs.push(safe(async () => {
    const c = arr(await svc.entities.Contact.filter({ created_by_id: ownerId, created_date: { $gte: since } }, '-created_date', 300));
    out.contacts_added_last_7d = c.length;
  }));
  await Promise.allSettled(jobs);
  return out;
}

const FINAL_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'Two or three sentences: what happened and what you recommend.' },
    lesson: { type: 'string', description: 'One sentence the loop should remember next time (what worked / what did not), based on comparing results to the previous run.' },
    actions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['task', 'note'] },
          title: { type: 'string' },
          details: { type: 'string' },
          priority: { type: 'string', enum: ['low', 'medium', 'high'] },
          due_in_days: { type: 'number' },
        },
      },
    },
  },
};

export async function runLoop(svc, loop, trigger) {
  const ownerId = loop.created_by_id;
  const ids = (loop.agent_chain || []).map(a => a.agent_id).filter(Boolean);
  const agents = ids.length ? arr(await svc.entities.CustomAgent.filter({ id: { $in: ids } }, '-updated_date', 20)) : [];
  const byId = new Map(agents.map(a => [a.id, a]));
  const chain = (loop.agent_chain || []).slice(0, 4).map(c => ({ ...c, agent: byId.get(c.agent_id) }));
  if (!chain.length) chain.push({ agent_name: 'Naomi', role: 'Review the results and propose next steps.' });

  const [data, pastRuns] = await Promise.all([
    gatherData(svc, ownerId, loop.data_sources),
    svc.entities.AILoopRun.filter({ loop_id: loop.id }, '-created_date', 5).then(arr).catch(() => []),
  ]);
  const prev = pastRuns.find(r => r.data_snapshot);
  const learnings = (loop.learnings || []).slice(-15).map(l => `- (${l.source}) ${l.text}`).join('\n') || 'None yet.';
  const history = pastRuns.map(r => `- ${String(r.created_date).slice(0, 10)} ${r.status}: ${r.summary || ''}${r.feedback ? ` | user feedback: ${r.feedback}` : ''}`).join('\n') || 'No previous runs.';

  const base = `LOOP GOAL: ${loop.goal}\n\nCURRENT RESULTS (last 7 days):\n${JSON.stringify(data, null, 1)}\n\nPREVIOUS RUN'S RESULTS:\n${prev ? JSON.stringify(prev.data_snapshot, null, 1) : 'none'}\n\nWHAT THIS LOOP HAS LEARNED:\n${learnings}\n\nPAST RUNS AND THE USER'S DECISIONS:\n${history}`;

  const outputs = [];
  let final = null;
  for (let i = 0; i < chain.length; i++) {
    const step = chain[i];
    const a = step.agent;
    const who = `You are ${a?.name || step.agent_name || 'an AI'}${a?.job_title ? `, ${a.job_title}` : ''} on the Commune.town AI team.${a?.instructions ? `\nYour standing instructions: ${String(a.instructions).slice(0, 1200)}` : ''}`;
    const prior = outputs.map(o => `${o.agent_name} (${o.role}):\n${o.output}`).join('\n\n');
    const isLast = i === chain.length - 1;
    const prompt = `${who}\n\nYOUR ROLE IN THIS LOOP: ${step.role || 'Analyze and advise.'}\n\n${base}${prior ? `\n\nTEAMMATES' FINDINGS SO FAR:\n${prior}` : ''}\n\n` + (isLast
      ? `You are the LAST AI in the chain. Write the proposal for the user: a short summary, one lesson to remember, and at most 5 concrete actions. 'task' = a to-do the user will get; 'note' = an insight with no to-do. Respect what the user rejected before. Be specific and grounded in the numbers.`
      : `Give your findings in under 150 words for the next AI in the chain. Focus on what changed versus last run and why.`);
    if (isLast) {
      final = await svc.integrations.Core.InvokeLLM({ prompt, response_json_schema: FINAL_SCHEMA });
      outputs.push({ agent_name: a?.name || step.agent_name, role: step.role || '', output: final?.summary || '' });
    } else {
      const text = await svc.integrations.Core.InvokeLLM({ prompt });
      outputs.push({ agent_name: a?.name || step.agent_name, role: step.role || '', output: String(text || '').slice(0, 2000) });
    }
  }

  const actions = (final?.actions || []).slice(0, 5).map(x => ({
    type: x.type === 'note' ? 'note' : 'task', title: String(x.title || '').slice(0, 150), details: String(x.details || '').slice(0, 1500),
    priority: ['low', 'medium', 'high'].includes(x.priority) ? x.priority : 'medium', due_in_days: Math.max(0, Math.min(30, Number(x.due_in_days) || 1)),
  })).filter(x => x.title);

  const now = new Date().toISOString();
  let run = await svc.entities.AILoopRun.create({
    loop_id: loop.id, loop_name: loop.name, user_id: ownerId, trigger,
    status: loop.mode === 'autonomous' ? 'auto_applied' : 'pending_approval',
    chain_outputs: outputs, summary: final?.summary || '', lesson: final?.lesson || '',
    proposed_actions: actions, data_snapshot: data,
  });
  if (loop.mode === 'autonomous') {
    const taskIds = await applyActions(svc, run, ownerId);
    run = await svc.entities.AILoopRun.update(run.id, { applied_task_ids: taskIds, decided_at: now });
  }
  const learn = final?.lesson ? [...(loop.learnings || []), { text: final.lesson, source: 'result', ts: now }].slice(-40) : loop.learnings;
  await svc.entities.AILoop.update(loop.id, { last_run_at: now, runs_count: (loop.runs_count || 0) + 1, learnings: learn });
  return run;
}

export async function applyActions(svc, run, ownerId) {
  const ids = [];
  for (const a of (run.proposed_actions || []).filter(x => x.type === 'task')) {
    const t = await svc.entities.TodoItem.create({
      title: a.title, description: `${a.details || ''}\n\nFrom AI Loop: ${run.loop_name}`.trim(),
      status: 'pending', priority: a.priority || 'medium', owner_id: ownerId, tags: ['AI Loop'],
      due_date: new Date(Date.now() + (a.due_in_days || 1) * DAY).toISOString(),
    });
    ids.push(t.id);
  }
  return ids;
}