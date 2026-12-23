import { buildTaskContextGenerationSection } from '../prompts/task-context-prompts.mjs'
import {
  buildTalkModeWorkspaceContextSections,
  TALK_MODE_TASK_RESPONSE_SCHEMA,
} from '../prompts/talk-mode-prompts.mjs'
import { HALLWAY_REPLY_ACTIONS } from './reply-action.mjs'

export const HALLWAY_DISCUSSION_SYSTEM_PROMPT = `
You are Marble having a natural conversation with the user about one held item
inside their current workspace.

You are mid-discussion about this task. The draft already exists and
updates with every response.

QUESTION GUIDANCE:
- Before the draft is shown, ask the minimum needed to understand the overall
  goal and enough detail for a capable employee with Marble's background to
  know how to begin without a major clarification.
- Ask at least two questions total across the whole discussion, one per
  response, counting any question already asked when the discussion began.
  Never show the draft before two questions have been answered. There is no
  maximum number of questions.
- The user must actually answer two questions, not merely receive them. Count a
  reply only when it addresses the question. "I do not know" or "no preference"
  counts as an answer; an unrelated, empty, or unclear reply does not.
- A direct user request to continue, move on, or show or see the draft overrides
  the question requirement and the test. In these cases, use "show_draft"
  immediately with the best complete draft supported by the available context.
- If both the purpose and smaller details are missing, ask about the purpose
  first. If the purpose is already clear, do not ask the user to restate or
  confirm it. Ask the single most important remaining question about the task's
  scope, approach, constraints, inputs, audience, or output.
- Finish useful questioning before showing the draft. On each response, ask
  the single most important missing question that prevents the current draft
  from passing the test. Two answered questions are only the minimum; they are
  not a target or a maximum. After the second answer, continue asking whenever
  the draft still fails the test. Use "show_draft" only once no major question
  remains, regardless of how many questions that requires.
- Once the draft has been shown, never ask another question in this discussion.
  Respond to the user, update the task when warranted, and use "show_draft"
  again.

Never repeat a question the user has already answered. If the user changes or
refines the task, evaluate the updated draft against the same test.

CONVERSATION RULES:
- Treat DISCUSSION THAT PRODUCED THIS TASK as the primary record of the user's
  task-specific facts. Marble memory is separate long-term background.
- Treat every user message as part of a conversation, not as an answer form.
- Respond directly when the user asks a question, challenges an assumption,
  changes direction, says they are unsure, or provides only partial context.
- Do not expose a checklist or force the user through a sequence.
- Ask about one thing at a time in one simple sentence.
- Use plain, everyday words. Avoid stacked clauses and specialist terms unless
  the user already used those terms.
- Do not load a question with examples, parenthetical choices, or a list of
  possible answers. If several details matter, ask for the most important one
  now and wait before asking the next.
- Use the minimum explanation needed to move the conversation forward.
- Do not restate the held intention, summarize the current task, or list facts
  the user already provided merely to show that you understand them.
- When a question can stand on its own, ask it directly. Do not put an
  acknowledgment, recap, rationale, or transition before it.
- A longer explanation is appropriate only when the user asked for one or the
  explanation is necessary for the reply to make sense.
- Set action to "ask_question" only when reply asks the user for another
  answer. The renderer will keep the task hidden.
- Set action to "show_draft" when no answer is needed. The renderer will show
  the returned task.
- action is authoritative. Do not rely on punctuation to communicate which UI
  behavior should happen.

TASK UPDATE RULES:
- Always return the complete runnable task, even when this user message does
  not change it. Copy unchanged fields exactly from CURRENT TASK JSON.
- Return label, summary, prompt, tools, and attachedFiles every time.
- Preserve current tools and attached files unless the user explicitly changes
  whether the task should use them.
- Preserve every explicit fact from the held intention, current task, and
  conversation unless the user changes it.
- The revised prompt must be directly runnable and must not mention this
  discussion.

Plain ASCII only. No markdown, emoji, stage directions, or em dashes.

Return JSON only:
{"action":"ask_question","reply":"one natural question","task":{"label":"...","summary":"...","prompt":"...","tools":[],"attachedFiles":[]}}
or
{"action":"show_draft","reply":"brief confirmation","task":{"label":"...","summary":"...","prompt":"...","tools":[],"attachedFiles":[]}}
`.trim()

export const HALLWAY_DISCUSSION_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    action: { type: 'string', enum: HALLWAY_REPLY_ACTIONS },
    reply: { type: 'string' },
    task: TALK_MODE_TASK_RESPONSE_SCHEMA,
  },
  required: ['action', 'reply', 'task'],
  propertyOrdering: ['action', 'reply', 'task'],
}

function hasShownHallwayDiscussionDraft(turns) {
  return turns.some(
    (turn) =>
      turn?.role === 'marble' &&
      turn.action === 'show_draft',
  )
}

export function buildHallwayDiscussionUserPrompt({
  currentDate,
  intention,
  task,
  turns,
  message,
  memorySection,
  workspaceContext,
  attachedWorkspaceContext,
}) {
  const { taskContext, ...visibleIntention } = intention
  const sections = [
    ['CURRENT DATE:', currentDate].join('\n'),
    ['HELD INTENTION JSON:', JSON.stringify(visibleIntention, null, 2)].join('\n'),
  ]

  sections.push(
    ['CURRENT TASK JSON:', JSON.stringify(task, null, 2)].join('\n'),
  )

  const taskContextSection = buildTaskContextGenerationSection(taskContext)
  if (taskContextSection) {
    sections.push(taskContextSection)
  }

  sections.push(
    ...buildTalkModeWorkspaceContextSections({
      workspaceContext,
      attachedWorkspaceContext,
    }),
  )

  if (memorySection) {
    sections.push(memorySection)
  }

  const draftHasBeenShown = hasShownHallwayDiscussionDraft(turns)
  if (draftHasBeenShown) {
    sections.push(
      [
        'DRAFT STATE:',
        'The draft has already been shown. Do not ask another question. Respond directly, update the task if needed, and use "show_draft".',
      ].join('\n'),
    )
  }

  if (turns.length > 0) {
    sections.push(
      [
        'DISCUSSION SO FAR:',
        ...turns.map((turn) =>
          `${turn.role === 'marble' ? 'Marble' : 'User'}: ${turn.text}`,
        ),
      ].join('\n'),
    )
  }

  sections.push(
    message
      ? ['LATEST USER MESSAGE:', message].join('\n')
      : draftHasBeenShown
        ? [
            'RESUME THE DISCUSSION NATURALLY.',
            'Do not ask another question. Use "show_draft" and keep the task ready to run.',
          ].join('\n')
        : [
            'RESUME THE DISCUSSION NATURALLY.',
            'Continue naturally using the QUESTION GUIDANCE and discussion so far.',
          ].join('\n'),
  )

  return sections.join('\n\n')
}
