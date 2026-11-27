import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { taskId } = body;
    if (!taskId) return Response.json({ error: 'taskId is required' }, { status: 400 });

    // 1. Load the task
    const task = await base44.entities.AITask.get(taskId);
    if (!task) return Response.json({ error: 'Task not found' }, { status: 404 });
    if (task.status === 'completed' || task.status === 'approved') {
      return Response.json({ error: 'Task already completed', task }, { status: 400 });
    }

    // 2. Mark as in_progress
    const now = new Date().toISOString();
    await base44.entities.AITask.update(taskId, {
      status: 'in_progress',
      log: [...(task.log || []), {
        timestamp: now,
        agent_id: task.assigned_agent_id,
        agent_name: task.assigned_agent_name || 'AI',
        action: 'execution_started',
        message: `${task.assigned_agent_name || 'AI'} started working on this task`,
        status: 'in_progress',
      }],
    });

    // 3. Load the assigned agent
    let agent = null;
    if (task.assigned_agent_id) {
      const agents = await base44.asServiceRole.entities.CustomAgent.filter({ builtin_id: task.assigned_agent_id });
      agent = agents?.[0] || null;
    }
    if (!agent) {
      return Response.json({ error: 'Assigned AI not found' }, { status: 404 });
    }

    // 4. Load training data for this agent (ai-specific, global, and user-level)
    const allTraining = await base44.asServiceRole.entities.AgentTraining.filter({ created_by_id: user.id }, '-updated_date', 200).catch(() => []);
    const training = (allTraining || []).filter(t =>
      t.is_active !== false && (t.created_by_id === user.id || t.user_id === user.id) && (
        t.agent_id === task.assigned_agent_id ||
        t.agent_id === 'all'
      )
    );

    // 5. Build the prompt
    const trainingContext = training.length > 0
      ? training.map(t => `- ${t.title || 'Knowledge'}: ${t.content}`).join('\n')
      : 'No specific training data provided.';

    const systemPrompt = `You are ${agent.name}, a ${agent.job_title || 'AI Employee'} in the Commune.town platform.

YOUR MISSION:
${agent.mission || agent.description || 'Execute assigned tasks effectively.'}

YOUR INSTRUCTIONS:
${agent.instructions || 'Complete the task to the best of your ability.'}

KNOWLEDGE & TRAINING:
${trainingContext}

${agent.responsibilities ? `YOUR RESPONSIBILITIES:\n${agent.responsibilities}\n` : ''}
${(agent.knowledge_areas || []).length > 0 ? `KNOWLEDGE AREAS:\n${agent.knowledge_areas.join(', ')}\n` : ''}

You are working on a delegated task. Produce a thorough, actionable result. If the task requires a specific format (email, report, summary, etc.), follow it precisely. Be professional and complete.`;

    const taskPrompt = `TASK: ${task.title}

OBJECTIVE: ${task.objective || task.title}

${task.context ? `CONTEXT:\n${task.context}\n` : ''}
${task.required_output ? `REQUIRED OUTPUT: ${task.required_output}\n` : ''}
${task.deadline ? `DEADLINE: ${new Date(task.deadline).toLocaleString()}\n` : ''}

${task.requesting_agent_name ? `DELEGATED BY: ${task.requesting_agent_name}\n` : ''}

Please complete this task now. Provide your full result.`;

    // 6. Call InvokeLLM
    const llmResponse = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: taskPrompt,
      model: 'automatic',
    });

    const result = typeof llmResponse === 'string' ? llmResponse : (llmResponse?.response || llmResponse?.result || JSON.stringify(llmResponse));

    // 7. Save result and update status
    const completedAt = new Date().toISOString();
    const updated = await base44.entities.AITask.update(taskId, {
      status: 'awaiting_approval',
      result,
      result_type: 'text',
      approval_status: 'draft',
      log: [...(task.log || []), {
        timestamp: now,
        agent_id: task.assigned_agent_id,
        agent_name: agent.name,
        action: 'execution_started',
        message: `${agent.name} started working on this task`,
        status: 'in_progress',
      }, {
        timestamp: completedAt,
        agent_id: task.assigned_agent_id,
        agent_name: agent.name,
        action: 'result_submitted',
        message: `${agent.name} completed the task and submitted result for review`,
        status: 'awaiting_approval',
      }],
    });

    // 8. Update agent's last_activity
    await base44.asServiceRole.entities.CustomAgent.update(agent.id, {
      last_activity: completedAt,
    });

    // 9. Audit trail — every AI action is recorded so anything an AI did can
    // be traced back later.
    try {
      await base44.asServiceRole.entities.AuditLog.create({
        user_id: user.id,
        user_email: user.email,
        user_name: user.full_name,
        action: 'ai_task_completed',
        entity_type: 'AITask',
        entity_id: taskId,
        entity_name: task.title,
        details: `AI "${agent.name}" completed task "${task.title}" — result awaiting review`,
      });
    } catch (e) { console.error('Audit log failed:', e); }

    return Response.json({
      success: true,
      taskId,
      status: 'awaiting_approval',
      result,
      agentName: agent.name,
    });
  } catch (error) {
    console.error('executeAITask error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}