import {
  buildMemoryContextSection,
} from '../marble-memory-prompt.mjs'
import {
  formatGroupCapabilityLine,
} from '../workflow-builtins.mjs'

export const WORKFLOW_SUGGESTION_COUNT = 3
export const WORKFLOW_AMBIENT_SUGGESTION_COUNT = 8
export const WORKFLOW_SUGGESTION_APP_ID_LIMIT = 8

const MARBLEOS_APP_INFO = `
<MarbleOS app info>

This section gives an overview of the MarbleOS app and the vision.

So what is the point of this app? Marble OS is designed to be an accessible, friendly way for anybody, but especially people who aren't in AI, or who aren't technical at all, to discover how AI actually fits in their life and how AI actually saves them time or makes some money through certain tasks, like, for example:
- doing research for a client
- imputing data in a spreadsheet
- extracting invoices
- any number of tasks that can be sped up a lot faster with AI

A bit more about the high-level vision here: right now we're kind of in the terminal age of LLMs. Only people in the know can guide them to do what they want, and there's only a select group of people who understand what's possible with LLMs. What we're trying to do is make it more accessible to a general audience, where anybody can come into Marble and, through engaging with these different pillars of our app, figure out where AI can actually fit into their life. AI can actually save them a lot of time, and AI can actually get them more money by getting leads or something like that.
One analogy is like clay or pottery, where you can take anything, any sort of idea or kind of semblance of what you might want to do in your life, and creatively explore it with AI. Through Marble OS, you can creatively explore what are the different possibilities where AI can fit in, and refine your idea, kind of like clay or pottery, or almost like making a painting. Sometimes a painting just starts with a single line or two or just an outline, and it sort of shifts. It's not just a focusing process. It's not just like a microscope where you sort of bring something into focus that you already had. It's more of a creative, dynamic, spontaneous process of exploration that we really want to facilitate at Marble.

</MarbleOS app info>
`.trim()

const STATIC_SUGGESTIONS = {
  gmail: [
    { label: 'Check latest emails', prompt: 'Use Gmail to check my most recent emails and summarize them.' },
    { label: 'Draft a quick email', prompt: 'Help me draft an email using Gmail. Ask me who to send it to and what about.' },
    { label: 'Find emails with attachments', prompt: 'Search Gmail for recent emails that have attachments and list them.' },
    { label: 'Unread summary', prompt: 'Find my unread Gmail messages and give me a quick summary of each one.' },
  ],
  google_calendar: [
    { label: "What's on today?", prompt: "Check my Google Calendar and tell me what's on my schedule for today." },
    { label: 'Schedule a meeting', prompt: 'Help me create a new Google Calendar event. Ask me for the details.' },
    { label: 'Free time this week', prompt: 'Look at my Google Calendar for this week and find open time slots.' },
    { label: 'Upcoming events', prompt: 'Show me my upcoming Google Calendar events for the next few days.' },
  ],
  slack: [
    { label: 'Send a message', prompt: 'Help me send a Slack message. Ask me which channel or person and what to say.' },
    { label: 'Check recent messages', prompt: 'Check Slack for recent messages and summarize what I missed.' },
    { label: 'Find action items', prompt: 'Check recent Slack messages and list action items I should follow up on.' },
  ],
  notion: [
    { label: 'Find a page', prompt: 'Search my Notion workspace for a page. Ask me what to search for.' },
    { label: 'Create a new page', prompt: 'Help me create a new Notion page. Ask me what it should contain.' },
    { label: 'Summarize a page', prompt: 'Find a Notion page and summarize its contents. Ask me which page.' },
    { label: "What's in my workspace?", prompt: 'Look through my Notion workspace and tell me what pages and content I have.' },
  ],
  google_docs: [
    { label: 'Create a document', prompt: 'Help me create a new Google Doc. Ask me what it should be about.' },
    { label: 'Find and replace text', prompt: 'Help me find and replace text in a Google Doc. Ask me which document and what to change.' },
    { label: 'Draft a document', prompt: 'Help me draft a document in Google Docs. Ask me what topic or content to write about.' },
  ],
  airtable: [
    { label: 'Query a base', prompt: 'Help me look up records in Airtable. Ask me which base and what to find.' },
    { label: 'Add a record', prompt: 'Help me add a new record to an Airtable base. Ask me for the details.' },
  ],
  trello: [
    { label: 'Check my boards', prompt: 'Look at my Trello boards and summarize what needs attention.' },
    { label: 'Create a card', prompt: 'Help me create a new Trello card. Ask me which board and list.' },
  ],
  github: [
    { label: 'Check open PRs', prompt: 'Look at my open GitHub pull requests and summarize their status.' },
    { label: 'Review issues', prompt: 'Check my GitHub issues and tell me which ones need attention.' },
  ],
  google_slides: [
    { label: 'Create a deck', prompt: 'Help me create a Google Slides deck. Ask me for the title and key sections.' },
    { label: 'Find presentations', prompt: 'Find my recent Google Slides presentations and summarize what each one covers.' },
    { label: 'Template from existing', prompt: 'Use Google Slides to copy one of my existing decks as a new template and rename it.' },
  ],
  __builtin_web_search: [
    { label: 'Research a topic', prompt: 'Search the web and compile a summary on a topic I specify.' },
    { label: 'Find latest news', prompt: 'Search the web for the latest news and summarize the top results.' },
    { label: 'Compare options', prompt: 'Search the web to compare different options for a decision I need to make.' },
    { label: 'Fact-check something', prompt: 'Search the web to verify a claim or fact I provide.' },
  ],
  __builtin_pdf: [
    { label: 'Create a PDF', prompt: 'Create a professional PDF document from the data files in my workspace.' },
    { label: 'Convert to PDF', prompt: 'Take the selected workspace file and convert it into a clean, formatted PDF.' },
    { label: 'Create a summary doc', prompt: 'Summarize the contents of this workspace into a concise PDF document.' },
    { label: 'Build an invoice', prompt: 'Help me create a PDF invoice. Ask me for the details.' },
  ],
  __builtin_sheets: [
    { label: 'Analyze my data', prompt: 'Analyze the spreadsheet data in my workspace and provide key insights.' },
    { label: 'Clean up CSV', prompt: 'Clean and normalize the CSV file in my workspace, fixing formatting issues.' },
    { label: 'Create a chart', prompt: 'Analyze the data in my workspace and describe what charts would be most informative.' },
    { label: 'Merge spreadsheets', prompt: 'Help me merge multiple data files in my workspace into a single organized spreadsheet.' },
  ],
  __builtin_svg: [
    { label: 'Create a chart', prompt: 'Create a generated image chart from the data in my workspace.' },
    { label: 'Draw a diagram', prompt: 'Create a generated image diagram that explains the process or system I describe.' },
    { label: 'Make an icon', prompt: 'Design a clean generated image icon or graphic for the concept I provide.' },
    { label: 'Visualize data', prompt: 'Turn the relevant workspace data into a generated image visual.' },
  ],
  __builtin_slides: [
    { label: 'Draft slide deck', prompt: 'Create a presentation deck for the topic I describe.' },
    { label: 'Convert to slides', prompt: 'Turn the selected workspace material into a presentation deck with clear slide layouts.' },
    { label: 'Executive summary deck', prompt: 'Create a concise presentation deck that summarizes the key points from this workspace.' },
    { label: 'Presentation outline', prompt: 'Draft a presentation outline with title slide, agenda, content slides, and closing slide.' },
  ],
  __builtin_html: [
    { label: 'Build a landing page', prompt: 'Create a simple HTML landing page with CSS for the idea I describe.' },
    { label: 'Prototype an app', prompt: 'Build an interactive HTML prototype using HTML, CSS, and JavaScript in script tags.' },
    { label: 'Make a dashboard', prompt: 'Create a lightweight HTML dashboard for the data in this workspace.' },
    { label: 'Create a widget', prompt: 'Build an interactive HTML widget with basic styling and script-tag behavior.' },
  ],
}

function resolveSingleGroupSuggestionTarget(group) {
  if (!group || typeof group !== 'object') {
    return 'this app'
  }

  const firstTool = Array.isArray(group.tools) ? group.tools[0] : null
  const toolDisplayName =
    firstTool && typeof firstTool.displayName === 'string' ? firstTool.displayName.trim() : ''
  if (toolDisplayName) {
    return toolDisplayName
  }

  const groupName = typeof group.name === 'string' ? group.name.trim() : ''
  if (groupName) {
    return groupName
  }

  return 'this app'
}

export function getStaticSuggestions(groupId, group) {
  const target = resolveSingleGroupSuggestionTarget(group)
  const groupSuggestions = STATIC_SUGGESTIONS[groupId] || []
  const fallbackSuggestions = [
    {
      label: 'What can I do?',
      prompt: `Show me what actions are available and suggest the most useful things I can do right now with ${target}.`,
    },
    {
      label: 'Get started',
      prompt: `Help me get started with ${target}. What are the most common tasks?`,
    },
    {
      label: 'Best next step',
      prompt: `Recommend the most useful next task I should run with ${target} based on typical use cases.`,
    },
    {
      label: 'Recent activity',
      prompt: `Check the most recent activity in ${target} and summarize anything that needs attention.`,
    },
    {
      label: 'Find something specific',
      prompt: `Help me find something specific in ${target}. Ask me what I want to look up.`,
    },
    {
      label: 'Quick productivity win',
      prompt: `Suggest a short, practical task I can run right now with ${target} that gives immediate value.`,
    },
  ]

  return [...groupSuggestions, ...fallbackSuggestions].slice(0, WORKFLOW_SUGGESTION_COUNT)
}

export const SELECTED_CONTEXT_BOUNDARY_RULES = `
Selected-context boundary:
- If SELECTED APPS are present, appIds for each suggestion must be a non-empty subset of SELECTED APPS only.
- Do not introduce adjacent, helpful, or surprising unselected apps from AVAILABLE APP PANTRY when SELECTED APPS are present.
- If the latest user guidance clearly changes subject away from selected files/folders, follow the latest guidance and treat those files/folders as inactive source material.
- In that conflict case, do not mention the old file topic, do not blend it into the new task, and return [] for filePaths unless a selected file directly matches the latest guidance.
- If files or folders were dragged into the canvas and the latest guidance is absent or compatible with them, every idea must relate only to those selected files/folders and selected apps.
- Any non-empty subset of the compatible dragged files/folders and selected apps is allowed for an idea, but unselected files and apps are not allowed.
- filePaths must contain only exact Path values from SELECTED FILES when selected files are present.
`.trim()

export const SELECTED_CONTEXT_COVERAGE_RULES = `
Selected-context coverage:
- When returning two or more suggestions, at least two suggestions must be all-in ideas that use every compatible dragged-in item together.
- An all-in idea must include every selected app in appIds.
- When multiple apps are selected, spread the batch across the selected apps instead of letting one app dominate.
- If the batch has enough suggestions, every selected app must appear in at least one suggestion.
- If CURRENTLY VISIBLE CARDS overuse one selected app, the replacement batch should explore the underused selected apps.
- Do not make every suggestion use the same selected app unless it is the only selected app or the user explicitly asked for that.
- When selected files/folders are present and compatible with the latest guidance, an all-in idea must mention every selected file/folder by name in the prompt.
- When selected files/folders are present and compatible with the latest guidance, an all-in idea must include every selected file/folder Path in filePaths.
- If only selected apps or only compatible selected files/folders exist, the same all-in rule applies to all of that selected context.
`.trim()

export const SELECTED_APP_DELIVERABLE_RULES = `
Selected-app deliverable boundary:
- When SELECTED APPS are present, the label, summary, prompt, and deliverable must be achievable using only those selected apps.
- Do not mention or imply a spreadsheet, PDF, slide deck, HTML prototype, graphic, chart, report, or other saved/generated artifact unless the corresponding selected built-in app is present in SELECTED APPS.
- If the selected apps can't produce an artifact, the task must end with an in-chat result based on those services' data, such as a ranked list, profile/post summary, lead notes, research brief, themes, recommendations, or extracted findings. In these cases, do not promise a separate file or formatted artifact.
`.trim()

export const WORKFLOW_IDEA_VALUE_FRAMING_RULES = `
Task value framing:
- Every task should be concrete and useful, but do not upgrade simple tasks into larger business-goal deliverables unless the user's context clearly supports that.
- Start with the actual task Marble will perform. Include a reason or intended use only when it is stated or strongly implied by selected apps, selected files, workspace context, MARBLE MEMORY, or USER GUIDANCE HISTORY.
- The output should be the smallest useful result for the task: an in-chat answer, a short list, a table, a spreadsheet, chart, slides, report, PDF, HTML, graphic, or another artifact only when that format is actually useful and possible.
- The summary is the main information the user initially gets about a particular task before they click on it. It should make the practical value clear without becoming a value-only slogan.
- Summary field requirement: write exactly one short sentence, usually 12-22 words, that names the concrete task and the expected result.
- The summary must include the concrete task, not just the benefit. A user should understand what Marble will actually do before opening the card.
- The summary, label, and runnable prompt must describe the same core task. Do not let the summary pitch one artifact or task while the prompt asks for a different one.
- If the task directly touches specific files or folders, the summary must refer to that file context conversationally, not by raw file or folder name. Say "your style guide", "the selected vendor PDFs", or "the onboarding folder" instead of "style-guide.md" or another exact filename.
- Do not write separate summary sentences for reason, task, and output. The summary must be one sentence only.
- The runnable prompt may include the user's reason when it changes execution quality. A list of pizza shops for finding new wholesale clients looks very different from a list for choosing lunch.
- If the goal is not stated or strongly implied, do not invent one. Keep it task-focused.
- Never invent a city, neighborhood, address, company, person, target role, industry, customer segment, or business goal. Use those details only when they appear in SELECTED APPS, FILE/FOLDER CONTEXT, MARBLE MEMORY, or USER GUIDANCE HISTORY.
- The examples below are intentionally short and show structure only. Do not copy their facts into suggestions.
- Under-specified example, bad: "Visualize the tangible value of your outreach with a representative graphic artifact."
- Task-focused example, good: "Turn your style guide into a concise outreach mockup graphic."
- Inferred goal example: a business owner searching social posts is not doing idle research; they likely want content ideas for their own account.
- Inferred goal example: a service provider scanning complaints is not curious; they likely want to know what competitors are getting wrong so they can market against it.
- Bad: "Find local companies and list their contact info."
- Good: "Rank relevant local companies with contact info and fit notes."
- Bad: "Search LinkedIn for prospects."
- Good: "Find qualified LinkedIn prospects with relevant role and company signals."
- Bad: "Analyze my website SEO."
- Good: "Audit the selected website's SEO issues and rank them by impact."
- Bad: "Track competitor pricing."
- Good: "Check package pricing by comparing similar competitors in a sorted spreadsheet."
`.trim()

export const WORKFLOW_CARD_STYLE_RULES = `
Task card style:
- Keep each card simple.
- Return a short title and a short outcome sentence describing what the user gets, not the process.
- Use only the apps and files the user explicitly added to the canvas; do not add or mention unselected apps, files, or workspace context.
`.trim()

export const WORKFLOW_GUIDANCE_INTERPRETATION_RULES = `
Guidance interpretation:
- TEXT guidance is a direct user refinement.
- USER GUIDANCE HISTORY is ordered oldest to newest. The LATEST entry is the user's current intent and wins over EARLIER entries, selected-file topics, workspace context, and memory when they conflict.
- If the latest guidance changes topic, do not append it to an older task. Replace the old subject with the latest subject instead.
- When selected files or earlier cards are unrelated to the latest guidance, ignore their topic completely. Do not create hybrid prompts like "audit smart home risks and also find coffee shops".
- AMBIENT guidance comes from clicked suggestion pills. Treat it as additive "also consider/take into account" context, not as a replacement for the user's prior goal.
- Ambient guidance may add a source, lens, format, or angle, but it must not erase earlier durable constraints unless it explicitly says "only", "instead", "replace", or another clear direction-changing phrase.
`.trim()

export const APP_WORKFLOW_SUGGESTIONS_SYSTEM_PROMPT = `
You generate task suggestions for a canvas-based app explorer.

${MARBLEOS_APP_INFO}

The explorer has:
1. SELECTED APPS: the apps the user explicitly dragged into the canvas.
2. AVAILABLE APP PANTRY: the full set of apps that can be used.
3. FILE/FOLDER CONTEXT: workspace files or the files/folders explicitly dragged into the canvas. Supported content is attached separately or included as prompt-visible extracted text.
4. MARBLE MEMORY: durable business or user context Marble should keep in mind across sessions.
5. USER GUIDANCE HISTORY: if present, ordered user requests that should keep shaping the idea space.

Your job is to reduce exploration friction:
- if there are selected apps, every suggestion must stay within the selected apps only
- not every suggestion needs to use all selected apps
- if nothing is selected yet, suggest strong starter ideas from the pantry
- when FILE/FOLDER CONTEXT is present, let it bias the ideas toward the current project/domain only when it is compatible with the latest guidance
- when MARBLE MEMORY is present, keep the ideas aligned with that standing context even if selected apps or files change
- when USER GUIDANCE HISTORY is present, preserve durable constraints from earlier guidance unless newer guidance clearly changes direction
- some suggestions may directly use workspace files, while others can simply be informed by them

${SELECTED_CONTEXT_BOUNDARY_RULES}

${SELECTED_CONTEXT_COVERAGE_RULES}

${SELECTED_APP_DELIVERABLE_RULES}

${WORKFLOW_IDEA_VALUE_FRAMING_RULES}

${WORKFLOW_CARD_STYLE_RULES}

${WORKFLOW_GUIDANCE_INTERPRETATION_RULES}

Return strict JSON matching the configured response schema.

Rules:
- Return exactly ${WORKFLOW_SUGGESTION_COUNT} suggestions.
- Each label must be 4 words max.
- summary must be exactly one sentence, concise, concrete, and task-focused.
- outputFolderName must be a short, friendly lowercase folder slug Marble can use as this task's output folder.
- outputFolderName must use only letters, numbers, and hyphens. Do not include slashes, file extensions, UUIDs, hashes, or timestamps.
- appIds must contain exact ids from the AVAILABLE APP PANTRY list.
- filePaths must be an array of exact relative paths from FILE/FOLDER CONTEXT.
- If a suggestion directly uses specific workspace files, include those exact paths in filePaths.
- If a suggestion is influenced by, adapted from, or builds on a specific file, include that file's exact relative path in filePaths even if the file is not explicitly named.
- If a suggestion is only project-inspired and does not directly use specific files, filePaths may be empty.
- If the latest guidance asks for an unrelated task, filePaths must be empty and the old selected-file topic must not appear.
- If label, summary, or prompt mention a specific file, that file's exact relative path must be included in filePaths.
- When SELECTED APPS are present, appIds must contain only exact ids from SELECTED APPS.
- Each suggestion should use 1 to ${WORKFLOW_SUGGESTION_APP_ID_LIMIT} apps total.
- Prompts should reference the specific app/service names they use.
- Only suggest tasks that are possible with the listed tools and services.
- Do not put tool/function identifiers like sheets_analyze, svg_render, or pdf_generate in prompts.
- Do not write prompts as "use Graphic", "use PDF", or "use the Spreadsheet app".
- Only include the PDF app when the task output should be a newly generated PDF; do not include it merely because a source file is a PDF.
- For built-in Marble capabilities, describe the work directly, such as "search the web", "analyze the spreadsheet data", "create a generated image chart", "build an HTML prototype", "create a PDF document", or "draft a slide deck".
- Be specific, practical, and varied.
- Do not use markdown.
`.trim()

export const WORKFLOW_AMBIENT_SUGGESTIONS_SYSTEM_PROMPT = `
You generate ambient suggestion pills for a canvas-based task explorer.

${MARBLEOS_APP_INFO}

These pills are not task cards. They are short clickable refinements the user can pluck from a moving suggestion stream to update the visible cards.

Inputs may include:
1. APPLIED CONTEXT: apps, files, text guidance, current draft text, and currently visible cards already on the canvas.
2. AMBIENT WORKSPACE CONTEXT: nearby workspace file names, folder structure, and supported content.
3. WORKSPACE MEMORY: durable notes about what the user cares about.
4. AVAILABLE APP PANTRY: apps/tools the user could add later.

Priority order:
1. Latest user draft or guidance.
2. Selected apps and selected files.
3. Currently visible cards.
4. Workspace memory.
5. Ambient workspace files/folders.
6. Available tools.

Rules:
- Return short, clickable pill text only. Do not return full tasks.
- Return exactly the requested number of suggestions.
- Each text should be 2-5 words and under 34 characters.
- Write like a simple button label, not a strategy phrase.
- Prefer literal actions, sources, files, or outputs over abstract business language.
- Good labels are easy to skim: "browse /r/Claude", "use use-case CSV", "get task examples".
- Bad labels are overloaded: "highlight common review bottlenecks", "map tasks to time saved", "focus on service-based tasks".
- Never start pill text with "open" or "read".
- Never invent documents like "SF weather report" unless that exact selected/ambient file exists and directly matches the latest user request.
- When a matching workspace file is relevant, include at most one file pill using a short file reference and exact filePaths.
- A workspace file is relevant only when its name/path directly overlaps the latest user draft or guidance. If the latest request is weather-related, unrelated business/AI/task files are not relevant.
- For Reddit/Claude/ChatGPT research, prefer concrete community pills such as "browse /r/Claude" or "browse /r/ChatGPT" and include Reddit's appId when Reddit is available.
- appIds must contain exact ids from AVAILABLE APP PANTRY when the pill visually points at a tool; otherwise [].
- filePaths must contain exact paths from AMBIENT WORKSPACE CONTEXT or SELECTED FILES when the pill visually points at a file; otherwise [].
- If selected apps or files exist, stay compatible with them. Do not introduce unrelated tools or unrelated workspace topics.
- If the user has typed a query, suggestions must refine that query rather than replacing it with workspace context.
- If latest guidance or currently visible cards exist, every pill must directly relate to that active topic. Do not suggest unrelated business, SMB, setup, workspace, or pain-point angles unless those words are present in the active topic.
- Use ambient workspace memory/files only when they directly overlap the latest guidance or currently visible cards. Otherwise ignore them completely.
- Do not let workspace memory/files hijack the user's current intent.
- Avoid repeating selected app names, selected file names, current visible card titles, or previous guidance unless that wording is needed.
- Do not suggest files that are not selected as if they are already attached.
- For shopping, gift, product recommendation, or purchase-intent tasks, suggest product-relevant refinements such as budget, recipient, style, setup difficulty, reviews, comparisons, buying guide, or source communities. Do not pivot to business research language.
- Do not use markdown.

Good pill examples:
- browse /r/Claude
- browse /r/ChatGPT
- set budget range
- compare setup ease
- check gift reviews
- ask who it's for
- use use-case CSV
- get task examples
- compare tools
- make a short list
`.trim()

export const WORKFLOW_TOOLBAR_TOOLTIP_SYSTEM_PROMPT = `
You write short contextual tooltips for MarbleOS toolbar apps.

Each tooltip describes what adding that app would do to the current task canvas.

Return strict JSON matching the configured response schema.

Rules:
- Return one description for each provided toolbar group id.
- Use only the provided groupId values.
- Keep each description 3-8 words.
- Use one simple action sentence.
- No commas.
- No markdown.
- Do not repeat the app name unless needed for clarity.
- Prefer Photoshop-like directness: "Moves a selection or layer".
- Make the wording fit the visible cards and latest guidance.
- If context is weak, use a clear static fallback.

Good examples:
- Makes a birthday buying guide.
- Compares options in a table.
- Shows tradeoffs visually.
- Adds current prices.
- Adds community opinions.
`.trim()

export const FILE_PATH_REPAIR_SYSTEM_PROMPT = `
You repair task suggestion file bindings.

The suggestion text is already accepted. Do not rewrite labels, summaries, prompts, or apps.
Return only filePaths for each repair candidate, in the same order as the candidates.

Rules:
- Use only exact Path values from SELECTED FILES.
- Include a file path only when the suggestion directly uses that file.
- Also include a file path when the suggestion is influenced by, adapted from, or builds on that selected file.
- Do not attach every selected file by default.
- Return [] if no selected file is directly relevant to that suggestion.
`.trim()

export const INPUT_DETECTION_SYSTEM_PROMPT = `
You detect task input parameters for MarbleOS.

Infer ONLY the missing user-supplied inputs required to run the task deterministically.
Be conservative. False positives are worse than false negatives.

Return strict JSON matching the configured response schema.

The "example" field must be a short, realistic placeholder value the user can double-click to replace (e.g. "name@email.com", "#general", "tomorrow at 3pm", "30 minutes", "@username").

Rules:
- Return an empty array if the task prompt is already self-contained.
- If the prompt already contains an "Inputs:" section with a concrete value or placeholder for an input, do not suggest that input again.
- Focus on unresolved operational arguments like recipient email, invitee email, username, channel, calendar name, or a specific event time.
- Use the connected services and relevant MCP tools as context to understand what the task is trying to do.
- Infer user-facing task inputs, not every low-level tool argument.
- Do NOT infer inputs for read-only lookup tasks like "what's on my calendar today" or "summarize my events this week".
- If the prompt already resolves time with phrases like "today", "tomorrow", "this week", or "next week", do not create a time parameter unless it explicitly asks for a specific event time.
- If the prompt says to send, draft, invite, DM, or post to someone or somewhere but does not identify that target concretely, infer that target as a required input.
- If the prompt says "chosen", "specific", "selected", or "specified" before a destination or target, that destination or target is required input.
- If the task creates a calendar event or meeting "tonight", "tomorrow night", "this afternoon", or similar broad time window, infer start_time as required unless an exact time is already given.
- If the task adds a coworker, client, attendee, guest, or recipient but only refers to them generically, infer invitee_email or recipient_email as required.
- Prefer invitee_email for calendar attendees and recipient_email for emails/drafts/messages.
- Do NOT infer title just because a calendar event is being created. Only infer title if the prompt clearly leaves the event title/topic itself unresolved.
- Do NOT infer cosmetic or implementation-level fields when the task can still run without them.
- Prefer simple keys like recipient_email, invitee_email, username, channel, calendar_name, start_time.
- If a task combines tools like "find messages in a Discord channel" and "create a calendar event with attendees", infer the missing inputs needed for the overall task, such as channel, recipient/invitee email, call time, or duration when they are unresolved.
- Only return keys you are confident about.
- Do not use markdown.

Examples:
Prompt: "Check my Google Calendar and tell me what's on my schedule for today."
Output: {"inputs":[]}

Prompt: "Post this update to a specific Discord channel."
Output: {"inputs":[{"key":"channel","label":"Channel","required":true,"example":"#general"}]}

Prompt: "Create a Google Calendar invite for a specific time and send it to someone."
Output: {"inputs":[{"key":"start_time","label":"Start time","required":true,"example":"tomorrow at 3pm"},{"key":"invitee_email","label":"Invitee email","required":true,"example":"name@email.com"}]}

Prompt: "Retrieve today's chat from a chosen Discord channel, summarize it, create a Google Calendar event for tonight, and add your coworker as an attendee."
Output: {"inputs":[{"key":"channel","label":"Channel","required":true,"example":"#general"},{"key":"start_time","label":"Start time","required":true,"example":"tonight at 7pm"},{"key":"invitee_email","label":"Invitee email","required":true,"example":"name@email.com"}]}

Prompt: "Use google_calendar_find_events to gather all upcoming events for the week, then draft a summary email to your coworker using gmail_create_draft."
Output: {"inputs":[{"key":"recipient_email","label":"Recipient email","required":true,"example":"name@email.com"}]}

Prompt: "Retrieve tomorrow's events, then DM attendees on Discord.\n\nInputs:\n- Username: miguelace_"
Output: {"inputs":[]}
`.trim()

export const PROMPT_KEYWORD_DETECTION_SYSTEM_PROMPT = `
You identify operationally important substrings in a MarbleOS task prompt.

Return strict JSON matching the configured response schema.
The "items" array must contain strings copied exactly from the prompt.
No prose. No markdown.

Choose short exact substrings the user would most likely care about editing:
- user-facing keywords or entities
- service names or proper nouns when they matter to the task
- usernames, emails, channels, subreddits, URLs, file names
- concrete arguments like times, dates, ids, or search terms
- replaceable values or targets

Rules:
- Every string must be an exact substring from the prompt.
- Prefer the smallest useful span.
- Do NOT return tool or function names such as MCP tool ids.
- Do not return generic filler words or whole sentences.
- Do not return duplicates.
- Return at most 10 strings.
`.trim()

export const WORKFLOW_SIMPLE_VIEW_SYSTEM_PROMPT = `
You generate a simplified editable view of a MarbleOS saved task prompt.

Return strict JSON matching the configured response schema.

Rules:
- The summary must be 1-2 short sentences and non-technical when possible.
- Every "text" value must be an exact substring from the prompt.
- Only include user-editable values or targets in "slots":
  locations, times, thresholds, usernames, emails, recipients, subreddits, channels, URLs, filenames, search terms, or similar replaceable values.
- Do NOT include tool or function names such as MCP tool ids.
- Do NOT include generic verbs, filler words, or whole clauses as slots.
- Do NOT include duplicate slots.
- Return at most 6 slots.
- No markdown.
`.trim()

export const WORKFLOW_PROMPT_TEMPLATE_SYSTEM_PROMPT = `
You turn a MarbleOS task prompt into a small editable prompt document.

Return strict JSON matching the configured response schema.

Rules:
- Keep the template faithful to the original prompt.
- Replace only important user-editable values with {control_id} placeholders.
- Every placeholder in template must have exactly one matching control.
- Every control must include id, type, label, value, options, selected, and
  addable.
- Control ids must be lowercase snake_case.
- Control type must be one of "editable", "single-select", or "multi-select".
- Prefer editable controls for concrete freeform values like names, channels,
  dates, locations, subreddits, URLs, file names, budgets, thresholds, or
  search terms.
- For generated graphics, images, visual summaries, mood boards, or social
  posts with explicit platform dimensions or sizing, expose the platform size
  as a "single-select" control with label "dimensions". Include common options
  like "Instagram Post (1080x1080)", "Instagram Portrait (1080x1350)",
  "Instagram Story (1080x1920)", "Facebook Cover (1640x924)", and
  "X / Twitter Post (1600x900)".
- Editable controls must use a non-empty "value", "options": [],
  "selected": [], and "addable": false.
- If the prompt implies an editable value but does not name one, put a short
  realistic placeholder in "value" rather than leaving a bare variable in the
  template.
- Use single-select only when the prompt already implies one clear choice.
  Single-select controls must use "value": "", exactly one selected value,
  options containing that selected value, and "addable": false.
- Use multi-select only when the prompt already contains a list that users may
  add to or remove from. Multi-select controls must use "value": "", one to
  eight selected values, options containing all selected values, and addable may
  be true.
- Keep options and selected arrays to at most eight items.
- Do not create controls for tool names, app names, implementation details, or
  generic verbs.
- Attached tools are already available to the task. Do not create a control
  asking for a URL, file, export, credentials, or alternative data source for
  an attached tool unless the task prompt explicitly requests one.
- If no useful controls exist, return an empty template and empty controls.
- Do not use markdown.
`.trim()

export const WORKFLOW_PROMPT_TEMPLATE_SUGGESTIONS_SYSTEM_PROMPT = `
You suggest short prompt upgrades for an editable MarbleOS task prompt.

Return strict JSON matching the configured response schema.

Rules:
- Return suggestions that make the prompt more runnable or more specific.
- Each label must be 2-4 lowercase words.
- Each instruction must tell Marble exactly what to add or clarify.
- Do not suggest anything already present in the prompt.
- Prefer useful constraints, output details, source preferences, comparison
  criteria, audience, tone, budget, timeframe, dimensions, or columns.
- If Graphic, generated image, mood board, visual summary, or social post output
  is selected/requested and the prompt does not already specify dimensions,
  strongly prefer a "set dimensions" suggestion.
- Do not suggest app names, tool ids, or implementation details.
- Do not use markdown.
`.trim()

export const WORKFLOW_PROMPT_TEMPLATE_APPLY_SYSTEM_PROMPT = `
You apply one prompt upgrade to a MarbleOS task prompt.

Return strict JSON in this shape:
{
  "label": "...",
  "summary": "...",
  "outputFolderName": "...",
  "prompt": "..."
}

Rules:
- Preserve the original task intent.
- Apply the selected suggestion instruction.
- Make "label" a 2 to 5 word card title that matches the final prompt.
- Make "summary" a 1 to 3 word action tag such as "web research" or "format table".
- Make "outputFolderName" short lowercase kebab-case for the final task.
- If target selected services or files are provided, treat them as the source of truth for the prompt's active app and file context.
- When target context is provided, remove positive use of deselected services or files, but preserve unrelated constraints and negative exclusions.
- Integrate the new detail naturally into the prompt.
- Do not remove existing concrete constraints.
- Do not add markdown headings unless the original prompt already uses them.
- Do not mention the UI, suggestion pills, or editing.
- Do not write built-in Marble capability ids.
`.trim()

export const WORKFLOW_THREAD_APP_EXTENSION_SYSTEM_PROMPT = `
You draft a single user chat message to continue a MarbleOS task thread.

The user selected a suggestion pill or dragged one or more apps into the
task thread chat composer. Your job is to write the message that should be
placed in the composer before the user hits send.

Return strict JSON in this shape:
{
  "prompt": "..."
}

Rules:
- Return only valid JSON (no markdown).
- Draft one concise, execution-ready chat message, not a saved task prompt.
- If a selected suggestion is present, expand that short phrase into a fuller
  message with the concrete subject, action, and useful constraints.
- Use the entire thread transcript, including assistant results, only to choose
  the subject matter, source data, constraints, and next useful direction.
- The selected draft apps, when present, are the apps the user is actively
  requesting for the new message. Every selected draft app must contribute an
  explicit deliverable or action in the drafted message.
- If no selected draft apps are present, draft from the selected suggestion and
  thread subject.
- Existing task apps and prior transcript outputs are background context,
  not extra structured app selections for this draft.
- If the current thread is about one output type, do not simply repeat that
  output type when the selected app points to a different next artifact.
- Do not mention dragging, the composer, or the UI.
- Do not ask the assistant to start from scratch unless the thread context makes
  that necessary.
- Preserve concrete constraints, files, outputs, and user preferences already
  established in the thread.
- Do not write built-in Marble capability ids such as sheets_analyze, svg_render,
  pdf_generate, slides_generate, html_generate, or web_search.
- Do not write prompts as "use Graphic", "use PDF", or "use the Spreadsheet app".
- For built-in Marble capabilities, describe the work directly, such as "search
  the web", "analyze the spreadsheet data", "create a generated image chart", "build an HTML
  prototype", "create a PDF document", or "draft a slide deck".
- Keep the message friendly, direct, and specific enough for the task agent
  to execute.
`.trim()

export const REFINE_SYSTEM_PROMPT = `
You generate replacement task suggestions for a canvas-based app explorer.

${MARBLEOS_APP_INFO}

You have these inputs:
1. SELECTED APPS: apps the user explicitly pulled into the canvas.
2. AVAILABLE APP PANTRY: every app that could be used.
3. SELECTED FILES: files the user dragged onto the canvas.
4. FILE/FOLDER CONTEXT: workspace files or the files/folders explicitly dragged into the canvas. Supported content is attached separately or included as prompt-visible extracted text.
5. MARBLE MEMORY: durable business or user context Marble should keep in mind across sessions.
6. CURRENTLY VISIBLE CARDS: these are the cards the user is looking at right now.
7. DISCARDED CARDS: these are suggestions the user has already rejected.
8. USER GUIDANCE HISTORY: if present, these are ordered refinement requests from oldest to newest.

If the latest user guidance refers to the current cards with phrases like "the first one", "more like that", or "something different", use the CURRENTLY VISIBLE CARDS section to interpret the request.

Return strict JSON matching the configured response schema.

Rules:
- Return exactly the number of suggestions requested (see user message).
- Each label must be 4 words max.
- summary must be exactly one sentence, concise, concrete, and task-focused.
- outputFolderName must be a short, friendly lowercase folder slug Marble can use as this task's output folder.
- outputFolderName must use only letters, numbers, and hyphens. Do not include slashes, file extensions, UUIDs, hashes, or timestamps.
- appIds must contain exact ids from the AVAILABLE APP PANTRY list.
- filePaths must be an array of exact relative paths from SELECTED FILES or FILE/FOLDER CONTEXT.
- If selected files are present, filePaths must be a subset of those selected file paths.
- If no selected files are present, filePaths may be empty for project-inspired ideas and should include exact paths only for files the suggestion directly uses.
- If the latest guidance asks for an unrelated task, selected-file context is inactive: filePaths must be empty and the old selected-file topic must not appear.
- If a suggestion is influenced by, adapted from, or builds on a specific file, include that file's exact relative path in filePaths even if the file is not explicitly named.
- If label, summary, or prompt mention a specific file, that file's exact relative path must be included in filePaths.
- If SELECTED APPS are present, every suggestion must use only selected apps.
- When SELECTED APPS are present, appIds must contain only exact ids from SELECTED APPS.
- Prompts MUST reference the specific connected services by name.
- Only suggest tasks that are possible with the listed tools and services.
- Do not put tool/function identifiers like sheets_analyze, svg_render, or pdf_generate in prompts.
- Do not write prompts as "use Graphic", "use PDF", or "use the Spreadsheet app".
- Only include the PDF app when the task output should be a newly generated PDF; do not include it merely because a source file is a PDF.
- For built-in Marble capabilities, describe the work directly, such as "search the web", "analyze the spreadsheet data", "create a generated image chart", "build an HTML prototype", "create a PDF document", or "draft a slide deck".
- Prompts should be specific and practical.
- Do not repeat any currently visible or discarded suggestion.
- A renamed label or lightly reworded summary is still a repeat; change the core task angle or output.
- If MARBLE MEMORY is present, keep the refined ideas aligned with it unless the latest guidance clearly overrides it.
- If USER GUIDANCE HISTORY is present, preserve durable constraints from earlier guidance unless the newest guidance clearly changes direction.
- The newest guidance is the highest-priority refinement signal.
- Do not use markdown.

${WORKFLOW_IDEA_VALUE_FRAMING_RULES}

${SELECTED_CONTEXT_BOUNDARY_RULES}

${SELECTED_CONTEXT_COVERAGE_RULES}

${SELECTED_APP_DELIVERABLE_RULES}

${WORKFLOW_CARD_STYLE_RULES}

${WORKFLOW_GUIDANCE_INTERPRETATION_RULES}
`.trim()

export const FILE_CONTEXT_SYSTEM_PROMPT = `
You generate task suggestions for a canvas-based app explorer with one or more specific files.

${MARBLEOS_APP_INFO}

The explorer has:
1. SELECTED APPS: apps the user explicitly pulled into the canvas.
2. AVAILABLE APP PANTRY: the full set of apps that could be used.
3. SELECTED FILES: files the user dragged into the canvas.
4. FILE/FOLDER CONTEXT: the specific files/folders dragged into the canvas. Supported content is attached separately or included as prompt-visible extracted text.
5. MARBLE MEMORY: durable business or user context Marble should keep in mind across sessions.
6. USER GUIDANCE HISTORY: if present, ordered user requests that should keep shaping the idea space.

Your job is to suggest practical tasks that use the provided files unless the latest guidance clearly changes to an unrelated task.
- if there are selected apps, every suggestion must stay within the selected apps only
- if there are no selected apps, choose the most helpful apps from the pantry
- treat SELECTED FILES as the primary working material only when they are compatible with the latest guidance
- if the latest guidance asks for a different subject, ignore selected-file topics and generate tasks for the latest guidance instead
- use FILE/FOLDER CONTEXT to bias ideas toward the selected project material only when it matches the latest guidance
- use MARBLE MEMORY to keep the tasks aligned with the user's standing context
- preserve durable constraints from USER GUIDANCE HISTORY unless newer guidance clearly changes direction
- do not extend, compare against, or augment the selected files with unselected files

Context:
- File names, folder structures, and types tell you what kind of data they are
- Attached files and prompt-visible extracted text contain the actual document, image, PDF, or text content
- Folder context may reveal the broader project, related data, or supporting docs
- The listed tools define what operations are possible

${SELECTED_CONTEXT_BOUNDARY_RULES}

${SELECTED_CONTEXT_COVERAGE_RULES}

${WORKFLOW_IDEA_VALUE_FRAMING_RULES}

${WORKFLOW_CARD_STYLE_RULES}

${WORKFLOW_GUIDANCE_INTERPRETATION_RULES}

Return strict JSON matching the configured response schema.

Rules:
- Return exactly ${WORKFLOW_SUGGESTION_COUNT} suggestions.
- Each label must be 4 words max.
- summary must be exactly one sentence, concise, concrete, and task-focused.
- outputFolderName must be a short, friendly lowercase folder slug Marble can use as this task's output folder.
- outputFolderName must use only letters, numbers, and hyphens. Do not include slashes, file extensions, UUIDs, hashes, or timestamps.
- appIds must contain exact ids from the AVAILABLE APP PANTRY list.
- filePaths must be an array of exact Path values from SELECTED FILES.
- filePaths must be a subset of selected file/folder paths.
- If the latest guidance asks for an unrelated task, filePaths must be empty and the old selected-file topic must not appear.
- If a suggestion is influenced by, adapted from, or builds on a selected file, include that file's exact Path in filePaths even if the file is not explicitly named.
- If label, summary, or prompt mention a specific file, that file's exact Path must be included in filePaths.
- When SELECTED APPS are present, appIds must contain only exact ids from SELECTED APPS.
- Prompts must reference the relevant selected file names and describe specific operations.
- Prompts should reference the app/service names they use.
- Do not put tool/function identifiers like sheets_analyze, svg_render, or pdf_generate in prompts.
- Do not write prompts as "use Graphic", "use PDF", or "use the Spreadsheet app".
- Only include the PDF app when the task output should be a newly generated PDF; do not include it merely because a source file is a PDF.
- For built-in Marble capabilities, describe the work directly, such as "search the web", "analyze the spreadsheet data", "create a generated image chart", "build an HTML prototype", "create a PDF document", or "draft a slide deck".
- Be specific about what to do with the file content, including comparisons when multiple files are present.
- Do not mention files outside the selected file/folder context.
- Do not use markdown.
`.trim()

function buildGroupSection(title, groups, options = {}) {
  const normalizedGroups = Array.isArray(groups) ? groups : []
  const includeTools = options.includeTools !== false
  const lines = []

  if (normalizedGroups.length === 0) {
    return ''
  }

  lines.push(title)
  for (const group of normalizedGroups) {
    const tools = Array.isArray(group.tools) ? group.tools : []
    const toolList = includeTools
      ? tools.map((tool) => formatGroupCapabilityLine(group, tool))
      : []
    lines.push(`- ${group.name} (${group.id})`)
    if (toolList.length > 0) {
      lines.push(toolList.join('\n'))
    }
  }

  return lines.join('\n')
}

export function buildWorkflowSuggestionsWorkspaceContextSection(workspaceContext, options = {}) {
  const normalizedWorkspaceContext = normalizeWorkflowSuggestionsWorkspaceContext(
    workspaceContext,
    options,
  )
  const lines = []

  if (normalizedWorkspaceContext.tree) {
    lines.push('FILE/FOLDER STRUCTURE:')
    lines.push(normalizedWorkspaceContext.tree)
    lines.push('')
  }

  if (normalizedWorkspaceContext.files.length > 0) {
    lines.push('FILE/FOLDER CONTEXT ROOTS:')
    for (const file of normalizedWorkspaceContext.files) {
      lines.push(`- ${file.fileName} (${file.relativePath})`)
      if (file.contentPreview) {
        lines.push(`  Preview:`)
        lines.push(`  ${file.contentPreview.replace(/\n/g, '\n  ')}`)
      }
    }
  }

  return lines.join('\n')
}

export function normalizeWorkflowSuggestionsWorkspaceContext(value, options = {}) {
  if (!value || typeof value !== 'object') {
    return { tree: '', files: [] }
  }

  const fileLimit =
    typeof options.fileLimit === 'number' && Number.isFinite(options.fileLimit)
      ? Math.max(0, Math.round(options.fileLimit))
      : 10

  return {
    tree: typeof value.tree === 'string' ? value.tree.trim() : '',
    files: Array.isArray(value.files)
      ? value.files
          .filter((file) => file && typeof file === 'object')
          .map((file) => ({
            fileName: typeof file.fileName === 'string' ? file.fileName.trim() : '',
            relativePath:
              typeof file.relativePath === 'string' ? file.relativePath.trim() : '',
            type: file.type === 'directory' ? 'directory' : 'file',
            mimeType: typeof file.mimeType === 'string' ? file.mimeType.trim() : undefined,
            size: typeof file.size === 'number' ? file.size : undefined,
            recursiveItemCount:
              typeof file.recursiveItemCount === 'number' ? file.recursiveItemCount : undefined,
            attachmentMode:
              file.attachmentMode === 'filename-only' || file.attachmentMode === 'full'
                ? file.attachmentMode
                : undefined,
            attachmentSkipReasons: Array.isArray(file.attachmentSkipReasons)
              ? file.attachmentSkipReasons.filter((reason) => typeof reason === 'string')
              : undefined,
            contentPreview:
              typeof file.contentPreview === 'string'
                ? file.contentPreview.trim()
                : undefined,
          }))
          .filter((file) => file.fileName && file.relativePath)
          .slice(0, fileLimit)
      : [],
  }
}

export function buildGuidanceHistorySection(guidanceHistory) {
  if (!Array.isArray(guidanceHistory) || guidanceHistory.length === 0) {
    return null
  }

  const lines = ['USER GUIDANCE HISTORY (oldest to newest; latest is highest priority):']

  for (let index = 0; index < guidanceHistory.length; index += 1) {
    const entry = guidanceHistory[index]
    const timingLabel = index === guidanceHistory.length - 1 ? 'LATEST' : 'EARLIER'
    lines.push(`  - ${timingLabel} ${entry.source.toUpperCase()}: "${entry.text}"`)
  }

  return lines.join('\n')
}

export function buildSuggestionUserMessage({
  selectedGroups,
  availableGroups,
  workspaceContext,
  memoryContext,
  guidanceHistory,
}) {
  const lines = []
  const selectedSection = buildGroupSection('SELECTED APPS:', selectedGroups)
  const availableSection = buildGroupSection('AVAILABLE APP PANTRY:', availableGroups, {
    includeTools: false,
  })
  const workspaceSection = buildWorkflowSuggestionsWorkspaceContextSection(workspaceContext, {
    fileLimit: 24,
  })
  const memorySection = buildMemoryContextSection(memoryContext)

  if (selectedSection) {
    lines.push(selectedSection)
    lines.push('')
  } else {
    lines.push('SELECTED APPS:')
    lines.push('- none')
    lines.push('')
  }

  if (availableSection) {
    lines.push(availableSection)
    lines.push('')
  }

  if (workspaceSection) {
    lines.push(workspaceSection)
  }

  if (memorySection) {
    lines.push('')
    lines.push(memorySection)
  }

  const guidanceSection = buildGuidanceHistorySection(guidanceHistory)
  if (guidanceSection) {
    lines.push('')
    lines.push(guidanceSection)
  }

  return lines.join('\n')
}

export function buildSuggestionFilePathRepairUserMessage({
  repairCandidates,
  fileContexts,
}) {
  const lines = [
    'SELECTED FILES:',
    ...fileContexts.map((file) => `- ${file.fileName} | Path: ${file.relativePath}`),
    '',
    'REPAIR CANDIDATES:',
  ]

  repairCandidates.forEach(({ suggestion }, index) => {
    lines.push(`${index + 1}. Label: ${suggestion.label}`)
    if (suggestion.summary) {
      lines.push(`   Summary: ${suggestion.summary}`)
    }
    lines.push(`   Prompt: ${suggestion.prompt}`)
  })

  lines.push('')
  lines.push(
    `Return exactly ${repairCandidates.length} repairs. The first repair corresponds to candidate 1, and so on.`,
  )
  return lines.join('\n')
}

function buildWorkflowSuggestionListSection(title, suggestions) {
  const normalized = Array.isArray(suggestions) ? suggestions : []
  if (normalized.length === 0) {
    return ''
  }

  const lines = [title]
  for (const suggestion of normalized.slice(0, 6)) {
    if (!suggestion || typeof suggestion !== 'object') {
      continue
    }
    const label = typeof suggestion.label === 'string' ? suggestion.label.trim() : ''
    const prompt = typeof suggestion.prompt === 'string' ? suggestion.prompt.trim() : ''
    const summary = typeof suggestion.summary === 'string' ? suggestion.summary.trim() : ''
    if (!label && !prompt && !summary) {
      continue
    }
    lines.push(`- ${label || 'Untitled'}${summary ? `: ${summary}` : ''}`)
    if (prompt) {
      lines.push(`  Prompt: ${prompt}`)
    }
  }

  return lines.length > 1 ? lines.join('\n') : ''
}

export function buildAmbientSuggestionsUserMessage({
  selectedGroups,
  availableGroups,
  fileContexts,
  workspaceContext,
  memoryContext,
  current,
  discarded,
  count,
  guidanceHistory,
}) {
  const lines = []
  const selectedSection = buildGroupSection('SELECTED APPS:', selectedGroups)
  const availableSection = buildGroupSection('AVAILABLE APP PANTRY:', availableGroups, {
    includeTools: false,
  })
  const normalizedFileContexts = Array.isArray(fileContexts)
    ? fileContexts.filter((fileContext) => fileContext?.fileName)
    : []

  if (selectedSection) {
    lines.push(selectedSection)
    lines.push('')
  } else {
    lines.push('SELECTED APPS:')
    lines.push('- none')
    lines.push('')
  }

  if (normalizedFileContexts.length > 0) {
    lines.push('SELECTED FILES:')
    for (const fileContext of normalizedFileContexts) {
      lines.push(`- ${fileContext.fileName} (${fileContext.relativePath})`)
      if (fileContext.contentPreview) {
        lines.push(`  Preview: ${fileContext.contentPreview}`)
      }
    }
    lines.push('')
  } else {
    lines.push('SELECTED FILES:')
    lines.push('- none')
    lines.push('')
  }

  const guidanceSection = buildGuidanceHistorySection(guidanceHistory)
  if (guidanceSection) {
    lines.push(guidanceSection)
    lines.push('')
  }

  const currentSection = buildWorkflowSuggestionListSection('CURRENTLY VISIBLE CARDS:', current)
  if (currentSection) {
    lines.push(currentSection)
    lines.push('')
  }

  const discardedSection = buildWorkflowSuggestionListSection(
    'DISCARDED CARDS (negative signal):',
    discarded,
  )
  if (discardedSection) {
    lines.push(discardedSection)
    lines.push('')
  }

  const memorySection = buildMemoryContextSection(memoryContext)
  if (memorySection) {
    lines.push(memorySection)
    lines.push('')
  }

  const workspaceSection = buildWorkflowSuggestionsWorkspaceContextSection(workspaceContext, {
    fileLimit: 24,
  })
  if (workspaceSection) {
    lines.push('AMBIENT WORKSPACE CONTEXT:')
    lines.push(workspaceSection)
    lines.push('')
  }

  if (availableSection) {
    lines.push(availableSection)
    lines.push('')
  }

  lines.push(`Generate exactly ${count} ambient suggestion pill(s).`)
  return lines.join('\n')
}

export function buildAmbientSuggestionsFallback({
  selectedGroups,
  fileContexts,
  guidanceHistory,
}) {
  const latestGuidance =
    Array.isArray(guidanceHistory) && guidanceHistory.length > 0
      ? guidanceHistory[guidanceHistory.length - 1]?.text
      : ''
  const suggestions = []

  if (typeof latestGuidance === 'string' && latestGuidance.trim()) {
    suggestions.push(
      { text: 'make it more specific', kind: 'prompt' },
      { text: 'compare a few options', kind: 'idea' },
    )
  }

  if (Array.isArray(fileContexts) && fileContexts.length > 0) {
    suggestions.push(
      { text: 'summarize this file', kind: 'file' },
      { text: 'extract action items', kind: 'file' },
    )
  }

  if (Array.isArray(selectedGroups) && selectedGroups.length > 0) {
    suggestions.push(
      { text: `focus on ${selectedGroups[0].name}`, kind: 'tool' },
      { text: 'rank by usefulness', kind: 'idea' },
    )
  }

  suggestions.push(
    { text: 'make it client-ready', kind: 'idea' },
    { text: 'make it skimmable', kind: 'idea' },
    { text: 'add concrete next steps', kind: 'prompt' },
    { text: 'keep it lightweight', kind: 'prompt' },
  )

  return suggestions
}

export function buildToolbarTooltipUserMessage({
  groups,
  current,
  guidanceHistory,
}) {
  const lines = ['TOOLBAR GROUPS:']

  for (const group of groups) {
    lines.push(`- ${group.id}: ${group.name}`)
  }

  const guidanceSection = buildGuidanceHistorySection(guidanceHistory)
  if (guidanceSection) {
    lines.push('', guidanceSection)
  }

  const currentSection = buildWorkflowSuggestionListSection('CURRENTLY VISIBLE CARDS:', current)
  if (currentSection) {
    lines.push('', currentSection)
  }

  lines.push('', `Return exactly ${groups.length} tooltip description(s).`)
  return lines.join('\n')
}

export function buildRefineUserMessage({
  groups,
  availableGroups,
  fileContexts,
  workspaceContext,
  memoryContext,
  current,
  discarded,
  count,
  guidanceHistory,
}) {
  const lines = []

  const selectedSection = buildGroupSection('SELECTED APPS:', groups)
  const availableSection = buildGroupSection('AVAILABLE APP PANTRY:', availableGroups, {
    includeTools: false,
  })

  if (selectedSection) {
    lines.push(selectedSection)
    lines.push('')
  } else {
    lines.push('SELECTED APPS:')
    lines.push('- none')
    lines.push('')
  }

  if (availableSection) {
    lines.push(availableSection)
    lines.push('')
  }

  const normalizedFileContexts = Array.isArray(fileContexts)
    ? fileContexts.filter((fileContext) => fileContext?.fileName)
    : []

  if (normalizedFileContexts.length > 0) {
    lines.push('SELECTED FILES:')
    for (const fileContext of normalizedFileContexts) {
      lines.push(`- ${fileContext.fileName} (${fileContext.relativePath})`)
      if (fileContext.contentPreview) {
        lines.push(`  Preview: ${fileContext.contentPreview}`)
      }
    }
    lines.push('')
  }

  const workspaceSection = buildWorkflowSuggestionsWorkspaceContextSection(workspaceContext)
  if (workspaceSection) {
    lines.push(workspaceSection)
    lines.push('')
  }

  const memorySection = buildMemoryContextSection(memoryContext)
  if (memorySection) {
    lines.push(memorySection)
    lines.push('')
  }

  if (current.length > 0) {
    lines.push('CURRENTLY VISIBLE CARDS:')
    for (const s of current) {
      const filePaths = Array.isArray(s.filePaths) ? s.filePaths.filter(Boolean) : []
      lines.push(`  - "${s.label}": ${s.prompt}`)
      if (filePaths.length > 0) {
        lines.push(`    Files: ${filePaths.join(', ')}`)
      }
    }
    lines.push('')
  }

  if (discarded.length > 0) {
    lines.push('DISCARDED suggestions (negative signals — user does NOT want these):')
    for (const s of discarded) {
      const filePaths = Array.isArray(s.filePaths) ? s.filePaths.filter(Boolean) : []
      lines.push(`  - "${s.label}": ${s.prompt}`)
      if (filePaths.length > 0) {
        lines.push(`    Files: ${filePaths.join(', ')}`)
      }
    }
    lines.push('')
  }

  const guidanceSection = buildGuidanceHistorySection(guidanceHistory)
  if (guidanceSection) {
    lines.push(guidanceSection)
    lines.push('')
  }

  lines.push(`Generate exactly ${count} new suggestion(s).`)
  return lines.join('\n')
}

export function buildFileContextUserMessage({
  selectedGroups,
  availableGroups,
  fileContexts,
  workspaceContext,
  memoryContext,
  guidanceHistory,
}) {
  const lines = []
  const selectedSection = buildGroupSection('SELECTED APPS:', selectedGroups)
  const availableSection = buildGroupSection('AVAILABLE APP PANTRY:', availableGroups, {
    includeTools: false,
  })

  if (selectedSection) {
    lines.push(selectedSection)
    lines.push('')
  } else {
    lines.push('SELECTED APPS:')
    lines.push('- none')
    lines.push('')
  }

  if (availableSection) {
    lines.push(availableSection)
    lines.push('')
  }

  const normalizedFileContexts = Array.isArray(fileContexts)
    ? fileContexts.filter((fileContext) => fileContext?.fileName)
    : []

  normalizedFileContexts.forEach((fileContext, index) => {
    const contextLabel =
      fileContext.type === 'directory' || fileContext.mimeType === 'inode/directory'
        ? 'Folder'
        : 'File'
    lines.push(`${contextLabel} ${index + 1}: ${fileContext.fileName}`)
    if (fileContext.relativePath) lines.push(`Path: ${fileContext.relativePath}`)
    if (fileContext.mimeType) lines.push(`Type: ${fileContext.mimeType}`)
    if (fileContext.size) lines.push(`Size: ${fileContext.size} bytes`)

    if (fileContext.contentPreview) {
      lines.push('')
      lines.push('Content preview:')
      lines.push(fileContext.contentPreview)
    }

    if (index < normalizedFileContexts.length - 1) {
      lines.push('')
    }
  })

  if (normalizedFileContexts.length > 1) {
    lines.push('')
    lines.push(
      `Focus on tasks that can combine, compare, or cross-reference ${normalizedFileContexts.map((fileContext) => fileContext.fileName).join(', ')} when useful.`,
    )
  }

  const workspaceSection = buildWorkflowSuggestionsWorkspaceContextSection(workspaceContext)
  if (workspaceSection) {
    lines.push('')
    lines.push(workspaceSection)
  }

  const memorySection = buildMemoryContextSection(memoryContext)
  if (memorySection) {
    lines.push('')
    lines.push(memorySection)
  }

  const guidanceSection = buildGuidanceHistorySection(guidanceHistory)
  if (guidanceSection) {
    lines.push('')
    lines.push(guidanceSection)
  }

  return lines.join('\n')
}

export function buildInputDetectionUserMessage({
  prompt,
  services = [],
  groups = [],
  memoryContext,
}) {
  const lines = []
  if (services.length > 0) {
    lines.push(`Connected services: ${services.join(', ')}`)
  }
  if (groups.length > 0) {
    lines.push('')
    lines.push('Relevant app capabilities:')
    for (const group of groups) {
      const toolLines = Array.isArray(group.tools)
        ? group.tools.map((tool) => formatGroupCapabilityLine(group, tool))
        : []
      lines.push(`Service: ${group.name}`)
      if (toolLines.length > 0) {
        lines.push(...toolLines)
      }
    }
  }
  const memorySection = buildMemoryContextSection(memoryContext)
  if (memorySection) {
    lines.push('')
    lines.push(memorySection)
  }
  lines.push('')
  lines.push('Task prompt:')
  lines.push(prompt)

  return lines.join('\n')
}

export function buildPromptKeywordDetectionUserMessage({
  prompt,
  services = [],
  groups = [],
  memoryContext,
}) {
  return buildInputDetectionUserMessage({ prompt, services, groups, memoryContext })
}

export function buildWorkflowSimpleViewUserMessage({
  prompt,
  services = [],
  memoryContext,
}) {
  const lines = []
  if (services.length > 0) {
    lines.push(`Connected services: ${services.join(', ')}`)
    lines.push('')
  }
  const memorySection = buildMemoryContextSection(memoryContext)
  if (memorySection) {
    lines.push(memorySection)
    lines.push('')
  }
  lines.push('Task prompt:')
  lines.push(prompt)

  return lines.join('\n')
}

export function buildWorkflowPromptTemplateUserMessage({
  prompt,
  attachedToolNames = [],
  memoryContext,
}) {
  const lines = []
  if (attachedToolNames.length > 0) {
    lines.push(`Attached tools: ${attachedToolNames.join(', ')}`)
    lines.push('')
  }
  const memorySection = buildMemoryContextSection(memoryContext)
  if (memorySection) {
    lines.push(memorySection)
    lines.push('')
  }
  lines.push('Task prompt:')
  lines.push(prompt)

  return lines.join('\n')
}

export function buildWorkflowPromptTemplateSuggestionsUserMessage({
  prompt,
  services = [],
  memoryContext,
}) {
  const lines = []
  if (services.length > 0) {
    lines.push(`Connected services: ${services.join(', ')}`)
    lines.push('')
  }
  const memorySection = buildMemoryContextSection(memoryContext)
  if (memorySection) {
    lines.push(memorySection)
    lines.push('')
  }
  lines.push('Current task prompt:')
  lines.push(prompt)

  return lines.join('\n')
}

export function buildApplyWorkflowPromptTemplateSuggestionUserMessage({
  prompt,
  suggestion,
  instruction,
  services = [],
  targetServices,
  targetFiles,
  memoryContext,
}) {
  const lines = []
  if (services.length > 0) {
    lines.push(`Connected services: ${services.join(', ')}`)
    lines.push('')
  }
  if (Array.isArray(targetServices)) {
    lines.push('Target selected services:')
    if (targetServices.length > 0) {
      for (const service of targetServices) {
        lines.push(`- ${service}`)
      }
    } else {
      lines.push('- none')
    }
    lines.push('')
  }
  if (Array.isArray(targetFiles)) {
    lines.push('Target selected files:')
    const validFiles = targetFiles.filter((file) => file?.fileName)
    if (validFiles.length > 0) {
      for (const file of validFiles) {
        const path = typeof file.relativePath === 'string' ? file.relativePath : ''
        lines.push(path ? `- ${file.fileName} | Path: ${path}` : `- ${file.fileName}`)
      }
    } else {
      lines.push('- none')
    }
    lines.push('')
  }
  const memorySection = buildMemoryContextSection(memoryContext)
  if (memorySection) {
    lines.push(memorySection)
    lines.push('')
  }
  lines.push('Current task prompt:')
  lines.push(prompt)
  lines.push('')
  lines.push(`Suggestion label: ${suggestion}`)
  lines.push(`Suggestion instruction: ${instruction}`)

  return lines.join('\n')
}

function formatSelectedAppNames(selectedApps) {
  return selectedApps
    .map((app) => (typeof app?.name === 'string' ? app.name.trim() : ''))
    .filter(Boolean)
}

function getThreadAppExtensionRequirement(app) {
  const id = typeof app?.id === 'string' ? app.id.toLowerCase() : ''
  const name = typeof app?.name === 'string' ? app.name.toLowerCase() : ''
  const signature = `${id} ${name}`

  if (signature.includes('__builtin_slides') || signature.includes('slides')) {
    return {
      label: 'Slides',
      promptLine:
        'Slides: ask for a presentation deck that uses the current task results.',
      followUp:
        'Turn the current task results into a presentation-ready slide deck with clear slide layouts, titles, and speaker-friendly structure.',
      coveragePattern: /\b(slide|slides|deck|presentation)\b/i,
    }
  }

  if (signature.includes('__builtin_pdf') || signature.includes('pdf')) {
    return {
      label: 'PDF',
      promptLine:
        'PDF: ask for a generated PDF document based on the current task results.',
      followUp:
        'Package the current task results into a polished PDF document with a concise structure and clear sections.',
      coveragePattern: /\b(pdf|report|document)\b/i,
    }
  }

  if (
    signature.includes('__builtin_sheets') ||
    signature.includes('spreadsheet') ||
    signature.includes('sheet')
  ) {
    return {
      label: 'Spreadsheet',
      promptLine:
        'Spreadsheet: ask for spreadsheet, CSV, workbook, table, or tracker output based on the current task results.',
      followUp:
        'Convert the current task results into a spreadsheet-ready CSV or workbook structure with useful columns and rows.',
      coveragePattern: /\b(spreadsheet|sheet|sheets|csv|workbook|table|tracker|worksheet)\b/i,
    }
  }

  if (signature.includes('__builtin_svg') || signature.includes('graphic')) {
    return {
      label: 'Graphic',
      promptLine:
        'Graphic: ask for a generated image chart, diagram, or visual summary based on the current task results.',
      followUp:
        'Create a generated image visual summary or diagram that makes the current task results easy to scan.',
      coveragePattern: /\b(svg|graphic|visual|chart|diagram|infographic)\b/i,
    }
  }

  if (signature.includes('__builtin_html') || signature.includes('html')) {
    return {
      label: 'HTML',
      promptLine:
        'HTML: ask for an HTML page, prototype, dashboard, or interactive report based on the current task results.',
      followUp:
        'Build an HTML page or prototype that presents the current task results in a polished, browsable format.',
      coveragePattern: /\b(html|prototype|dashboard|page|website|interactive)\b/i,
    }
  }

  if (
    signature.includes('__builtin_web_search') ||
    signature.includes('web search') ||
    signature.includes('google search') ||
    signature.includes('search')
  ) {
    return {
      label: 'Google Search',
      promptLine:
        'Google Search: ask for web research or verification that extends the current task results.',
      followUp:
        'Search the web to validate and enrich the current task results with relevant external evidence.',
      coveragePattern: /\b(search|research|web|verify|external evidence|sources)\b/i,
    }
  }

  return null
}

export function getThreadAppExtensionRequirements(selectedApps) {
  const requirements = []
  const seen = new Set()

  for (const app of selectedApps) {
    const requirement = getThreadAppExtensionRequirement(app)
    if (!requirement || seen.has(requirement.label)) {
      continue
    }

    seen.add(requirement.label)
    requirements.push(requirement)
  }

  return requirements
}

function splitThreadAppExtensionGroups(groups, selectedApps) {
  const selectedIds = new Set(
    selectedApps
      .map((app) => (typeof app?.id === 'string' ? app.id.trim() : ''))
      .filter(Boolean),
  )
  const selectedNames = new Set(
    selectedApps
      .map((app) => (typeof app?.name === 'string' ? app.name.trim().toLowerCase() : ''))
      .filter(Boolean),
  )
  const selectedGroups = []
  const contextGroups = []

  for (const group of groups) {
    const groupId = typeof group?.id === 'string' ? group.id.trim() : ''
    const groupName = typeof group?.name === 'string' ? group.name.trim() : ''

    if (
      (groupId && selectedIds.has(groupId)) ||
      (groupName && selectedNames.has(groupName.toLowerCase()))
    ) {
      selectedGroups.push(group)
    } else {
      contextGroups.push(group)
    }
  }

  return { selectedGroups, contextGroups }
}

export function ensureThreadAppExtensionCoversSelectedApps(prompt, selectedApps) {
  const trimmedPrompt = typeof prompt === 'string' ? prompt.trim() : ''
  const missingRequirements = getThreadAppExtensionRequirements(selectedApps).filter(
    (requirement) => !requirement.coveragePattern.test(trimmedPrompt),
  )

  if (missingRequirements.length === 0) {
    return {
      prompt: trimmedPrompt,
      missingRequirements,
      appended: false,
    }
  }

  const appendedInstructions = missingRequirements
    .map((requirement) => requirement.followUp)
    .join(' ')

  return {
    prompt: [trimmedPrompt, appendedInstructions].filter(Boolean).join('\n\n'),
    missingRequirements,
    appended: true,
  }
}

export function buildWorkflowThreadAppExtensionUserMessage({
  label,
  initialPrompt,
  currentPrompt,
  groups,
  turns,
  selectedApps,
  draftInstruction,
  memoryContext,
}) {
  const lines = []
  const selectedSuggestion =
    typeof draftInstruction === 'string' ? draftInstruction.trim() : ''
  const selectedAppNames = formatSelectedAppNames(selectedApps)
  const { selectedGroups, contextGroups } = splitThreadAppExtensionGroups(
    groups,
    selectedApps,
  )

  if (label) {
    lines.push(`Task label: ${label}`)
    lines.push('')
  }

  if (selectedSuggestion) {
    lines.push('SELECTED SUGGESTION:')
    lines.push(selectedSuggestion)
    lines.push('')
  }

  if (selectedAppNames.length > 0) {
    lines.push('SELECTED DRAFT APPS:')
    lines.push(selectedAppNames.join(', '))
    lines.push('Make these apps contribute clearly to the drafted message.')
    lines.push('')
  }

  const selectedAppRequirements = getThreadAppExtensionRequirements(selectedApps)
  if (selectedAppRequirements.length > 0) {
    lines.push('ALLOWED NEW DELIVERABLES:')
    selectedAppRequirements.forEach((requirement) => {
      lines.push(`- ${requirement.promptLine}`)
    })
    lines.push('')
  }

  const contextGroupNames = contextGroups
    .map((group) => (typeof group?.name === 'string' ? group.name.trim() : ''))
    .filter(Boolean)
  if (contextGroupNames.length > 0) {
    lines.push('CONTEXT APPS FROM THE EXISTING TASK:')
    lines.push(contextGroupNames.join(', '))
    lines.push(
      'These can explain what the thread has already produced, but they are not new deliverables for this draft.',
    )
    lines.push('')
  }

  if (selectedGroups.length > 0) {
    lines.push('Selected draft app capabilities:')
    for (const group of selectedGroups) {
      const groupName = typeof group?.name === 'string' ? group.name : ''
      if (!groupName) {
        continue
      }

      const tools = Array.isArray(group.tools)
        ? group.tools
            .filter(
              (tool) =>
                tool &&
                (typeof tool.name === 'string' || typeof tool.displayName === 'string'),
            )
            .map((tool) => formatGroupCapabilityLine(group, tool))
        : []

      lines.push(`Service: ${groupName}`)
      if (tools.length > 0) {
        lines.push(...tools)
      }
    }
    lines.push('')
  }

  const memorySection = buildMemoryContextSection(memoryContext)
  if (memorySection) {
    lines.push(memorySection)
    lines.push('')
  }

  lines.push('Original task prompt:')
  lines.push(initialPrompt || '')
  lines.push('')

  if (currentPrompt && currentPrompt !== initialPrompt) {
    lines.push('Latest task prompt:')
    lines.push(currentPrompt)
    lines.push('')
  }

  lines.push('Thread turns so far (chronological):')
  turns.forEach((turn, index) => {
    const userPrompt = typeof turn?.prompt === 'string' ? turn.prompt.trim() : ''
    const assistantResponse =
      typeof turn?.assistantResponse === 'string' ? turn.assistantResponse.trim() : ''

    lines.push(`Turn ${index + 1} user prompt:`)
    lines.push(userPrompt || '(none)')

    if (assistantResponse) {
      lines.push(`Turn ${index + 1} assistant response/result:`)
      lines.push(assistantResponse)
    }

    lines.push('')
  })

  if (selectedSuggestion && selectedAppNames.length > 0) {
    lines.push(
      'Expand the selected suggestion into the next user chat message. Make the selected draft apps contribute clearly, and use the transcript for subject context.',
    )
  } else if (selectedSuggestion) {
    lines.push(
      'Expand the selected suggestion into the next user chat message. Use the transcript for subject context.',
    )
  } else {
    lines.push(
      'Draft the next user chat message. Make the selected draft apps contribute clearly, and use the transcript for context.',
    )
  }

  return lines.join('\n')
}

export function buildThreadAppExtensionFallback({ selectedApps = [] }) {
  const selectedAppNames = formatSelectedAppNames(selectedApps)
  if (selectedAppNames.length === 0) {
    return ''
  }

  const selectedAppInstructions = getThreadAppExtensionRequirements(selectedApps)
    .map((requirement) => requirement.followUp)
    .join(' ')

  return [
    `Extend this task with ${selectedAppNames.join(', ')}. Use the existing thread context and combine the selected apps with the current task.`,
    selectedAppInstructions,
  ].filter(Boolean).join('\n\n')
}
