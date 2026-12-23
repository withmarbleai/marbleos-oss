import assert from 'node:assert/strict'
import fsp from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

import { waitForElectronProcessMetadata } from '../../scripts/electron-process-metadata.mjs'

import {
  APP_ROOT,
  closeIsolatedElectronApp,
  configureFakeCodex,
  launchIsolatedElectronApp,
  sleep,
  waitForLogEntry,
  waitForMarbleApi,
} from './e2e-app-harness.mjs'

const PERFORMANCE_TIMEOUT_MS = 150_000
const CONTROL_ACTION_DELAY_MS = 1_000
const CONTROL_CYCLE_COUNT = 5
const COMPLETION_START_DELAY_MS = 7_000
const COMPLETION_CHUNK_INTERVAL_MS = 60
const COMPLETION_CHUNK_SIZE = 28
const TASK_PROMPT =
  'can you write 20 paragraphs about the history of china? make them long as well. just write the paragraphs in this response, dont ask further questions'
const MAX_FIXTURE_CARD_COUNT = 5
const PRIMARY_FIXTURE_HISTORY_RUN_COUNT = 16
const COMPOSER_INPUT_WARMUP_TEXT = 'warmup'
const COMPOSER_INPUT_SAMPLE_TEXT =
  'abcdefghijklmnopqrstuvwxyz0123456789abcd'
const COMPOSER_INPUT_KEY_DELAY_MS = 20
const COMPOSER_INPUT_MAXIMUM_P95_MS = 8
const TOOL_ATTACHMENT_MAXIMUM_EVENT_PROCESSING_MS = 50
const TOOL_ATTACHMENT_MAXIMUM_DOM_COMMIT_MS = 50
const TOOL_ATTACHMENT_MAXIMUM_VISIBLE_MS = 400
const TOOL_ATTACHMENT_MAXIMUM_FRAME_INTERVAL_MS = 50
const COMPOSIO_PERPLEXITY_TOOL_ID = 'composio_toolkit_perplexityai'
const APIFY_WEBSITE_READER_TOOL_ID =
  'curated_app_website_content_crawler'

class ComposerInputRegressionComplete extends Error {}

function readOption(name) {
  const index = process.argv.indexOf(name)
  if (index < 0) {
    return null
  }

  const value = process.argv[index + 1]
  if (!value || value.startsWith('--')) {
    throw new Error(`${name} requires a value.`)
  }
  return value
}

function readPositiveIntegerOption(name, defaultValue) {
  const rawValue = readOption(name)
  if (rawValue === null) {
    return defaultValue
  }

  if (!/^\d+$/.test(rawValue)) {
    throw new Error(`${name} must be a positive integer.`)
  }
  const value = Number.parseInt(rawValue, 10)
  if (value < 1) {
    throw new Error(`${name} must be a positive integer.`)
  }
  return value
}

function summarizeDurations(values) {
  assert.ok(values.length > 0, 'Performance test did not record durations.')
  const sorted = [...values].sort((left, right) => left - right)
  const percentile = (value) =>
    sorted[Math.max(0, Math.ceil(sorted.length * value) - 1)]
  const round = (value) => Math.round(value * 100) / 100

  return {
    count: sorted.length,
    medianMs: round(percentile(0.5)),
    p95Ms: round(percentile(0.95)),
    maxMs: round(sorted[sorted.length - 1]),
  }
}

async function resetComposerInputMeasurement(page) {
  await page.evaluate(() => {
    let state = window.__marbleTalkComposerInputMeasurement
    if (!state) {
      state = { samples: [], starts: new WeakMap() }
      window.__marbleTalkComposerInputMeasurement = state

      document.addEventListener(
        'input',
        (event) => {
          if (
            event.target instanceof HTMLTextAreaElement &&
            event.target.id === 'talk-input'
          ) {
            state.starts.set(event, performance.now())
          }
        },
        true,
      )
      document.addEventListener('input', (event) => {
        const startedAt = state.starts.get(event)
        if (startedAt !== undefined) {
          state.samples.push(performance.now() - startedAt)
        }
      })
    }

    state.samples = []
  })
}

async function measureComposerInput({ page, composer, label }) {
  await composer.fill('')
  await composer.focus()
  await page.waitForTimeout(100)
  await resetComposerInputMeasurement(page)
  await composer.pressSequentially(COMPOSER_INPUT_WARMUP_TEXT, {
    delay: COMPOSER_INPUT_KEY_DELAY_MS,
  })

  await composer.fill('')
  await page.waitForTimeout(100)
  await resetComposerInputMeasurement(page)
  await composer.pressSequentially(COMPOSER_INPUT_SAMPLE_TEXT, {
    delay: COMPOSER_INPUT_KEY_DELAY_MS,
  })
  assert.equal(await composer.inputValue(), COMPOSER_INPUT_SAMPLE_TEXT)

  const samples = await page.evaluate(
    () => window.__marbleTalkComposerInputMeasurement.samples,
  )
  assert.equal(samples.length, COMPOSER_INPUT_SAMPLE_TEXT.length)
  return {
    label,
    keyCount: COMPOSER_INPUT_SAMPLE_TEXT.length,
    inputEventProcessing: summarizeDurations(samples),
  }
}

async function measureToolAttachment({
  page,
  toolButton,
  toolId,
  expectedTagCount,
}) {
  const measurementKey = '__marbleTalkToolAttachmentMeasurement'
  await page.evaluate(
    ({ key, measuredToolId, tagCount }) => {
      const state = {
        completed: false,
        toolId: measuredToolId,
        expectedTagCount: tagCount,
        eventProcessingMs: null,
        chipDomCommitMs: null,
        chipFullyVisibleMs: null,
        frameIntervalsMs: [],
      }
      window[key] = state
      let startedAt = null
      let observer = null
      let previousFrameAt = null

      const recordFrameInterval = () => {
        if (startedAt === null || state.completed) {
          return
        }

        const frameAt = performance.now()
        if (previousFrameAt !== null) {
          state.frameIntervalsMs.push(frameAt - previousFrameAt)
        }
        previousFrameAt = frameAt
        window.requestAnimationFrame(recordFrameInterval)
      }

      const finishIfReady = () => {
        if (startedAt === null || state.chipDomCommitMs === null) {
          return
        }

        const tagRow = document.querySelector(
          '[data-testid="talk-composer-tag-row"]',
        )
        const tags = document.querySelectorAll(
          '[data-testid="talk-selected-tool-tag"]',
        )
        const opacity =
          tagRow instanceof HTMLElement
            ? Number.parseFloat(window.getComputedStyle(tagRow).opacity)
            : 0
        const tagsHaveLayout = [...tags].every((tag) => {
          const bounds = tag.getBoundingClientRect()
          return bounds.width > 0 && bounds.height > 0
        })

        if (tags.length === tagCount && tagsHaveLayout && opacity >= 0.99) {
          state.chipFullyVisibleMs = performance.now() - startedAt
          state.completed = state.eventProcessingMs !== null
          return
        }

        window.requestAnimationFrame(finishIfReady)
      }

      const recordDomCommit = () => {
        if (startedAt === null) {
          return
        }
        const tags = document.querySelectorAll(
          '[data-testid="talk-selected-tool-tag"]',
        )
        if (tags.length !== tagCount) {
          return
        }

        state.chipDomCommitMs = performance.now() - startedAt
        observer?.disconnect()
        window.requestAnimationFrame(finishIfReady)
      }

      const handleCapture = (event) => {
        const button =
          event.target instanceof Element
            ? event.target.closest('[data-testid="talk-tool-widget-tool"]')
            : null
        if (!(button instanceof HTMLElement)) {
          return
        }
        if (button.dataset.toolId !== measuredToolId) {
          return
        }

        document.removeEventListener('click', handleCapture, true)
        startedAt = performance.now()
        previousFrameAt = startedAt
        window.requestAnimationFrame(recordFrameInterval)
        observer = new MutationObserver(recordDomCommit)
        observer.observe(document.documentElement, {
          attributes: true,
          childList: true,
          subtree: true,
          attributeFilter: ['class'],
        })
        queueMicrotask(recordDomCommit)
      }

      const handleBubble = (event) => {
        const button =
          event.target instanceof Element
            ? event.target.closest('[data-testid="talk-tool-widget-tool"]')
            : null
        if (
          startedAt === null ||
          !(button instanceof HTMLElement) ||
          button.dataset.toolId !== measuredToolId
        ) {
          return
        }

        document.removeEventListener('click', handleBubble)
        state.eventProcessingMs = performance.now() - startedAt
        state.completed = state.chipFullyVisibleMs !== null
      }

      document.addEventListener('click', handleCapture, true)
      document.addEventListener('click', handleBubble)
    },
    {
      key: measurementKey,
      measuredToolId: toolId,
      tagCount: expectedTagCount,
    },
  )

  await toolButton.click()
  await page.waitForFunction(
    (key) => window[key]?.completed === true,
    measurementKey,
    { timeout: 5_000 },
  )
  const measurement = await page.evaluate((key) => {
    const value = window[key]
    delete window[key]
    return value
  }, measurementKey)
  const round = (value) => Math.round(value * 100) / 100
  const animationFrameIntervals = summarizeDurations(
    measurement.frameIntervalsMs,
  )

  return {
    toolId,
    expectedTagCount,
    eventProcessingMs: round(measurement.eventProcessingMs),
    chipDomCommitMs: round(measurement.chipDomCommitMs),
    chipFullyVisibleMs: round(measurement.chipFullyVisibleMs),
    animationFrameIntervals,
  }
}

function buildOutputText() {
  const periods = [
    'early farming communities along the Yellow and Yangtze rivers',
    'the Shang dynasty and its bronze-working centers',
    'the Zhou dynasty and the idea of the Mandate of Heaven',
    'the political competition of the Spring and Autumn era',
    'the Warring States period and the growth of large bureaucratic states',
    'the Qin unification and the creation of an imperial government',
    'the Han dynasty and the consolidation of long-lived institutions',
    'the centuries of division after the Han dynasty',
    'the Sui reunification and the construction of the Grand Canal',
    'the Tang dynasty and its cosmopolitan capital at Chang an',
    'the Song dynasty and its commercial and technological growth',
    'the Yuan dynasty and China within the Mongol world empire',
    'the Ming dynasty and the restoration of rule by a Chinese house',
    'the Qing dynasty and the expansion of a multiethnic empire',
    'the nineteenth-century crises and encounters with industrial powers',
    'the fall of the Qing and the difficult early Republic',
    'the war against Japan and the renewed Chinese civil war',
    'the founding of the People s Republic in 1949',
    'the reform era that began in the late 1970s',
    'China s place in the twenty-first-century world',
  ]

  return periods
    .map(
      (period) =>
        `The history of China can be followed through ${period}, a setting in which political power, local communities, and material life changed together over a long span of time. Rulers tried to collect revenue, organize labor, defend territory, and justify authority, while families and regional communities adapted those policies to local conditions. Trade routes, farming systems, technologies, and population movements connected distant regions without making every place identical. Written traditions preserved official arguments and elite viewpoints, while archaeology and local records reveal a broader range of ordinary experience. Looking closely at this period therefore shows both continuity and change: institutions inherited from earlier centuries were repeatedly revised as new military, economic, environmental, and cultural pressures appeared. It also helps explain why later generations remembered the period selectively, drawing lessons from it to debate what a unified state should do and how a diverse society should be governed.`,
    )
    .join('\n\n')
}


function buildCompletedTaskState(now, cardCount) {
  const outputText = buildOutputText()
  const stateUpdatedAt = new Date(now - 60_000).toISOString()
  const fixtures = [
    {
      id: 'history',
      label: 'History research task',
      summary: 'A saved task used to reproduce closed-card output streaming.',
      output:
        'This completed task already has output, so the performance run starts from a realistic saved card.',
      x: 180,
      y: 310,
    },
    {
      id: 'search',
      label: 'Search product options',
      summary: 'Compare several products and explain the strongest choice.',
      output:
        'The comparison is complete, including the main tradeoffs and a recommended option.',
      x: 420,
      y: 170,
    },
    {
      id: 'draft',
      label: 'Draft client update',
      summary: 'Prepare a concise client update from the completed research.',
      output:
        'The client update is drafted with the result, supporting details, and next step.',
      x: 390,
      y: 390,
    },
    {
      id: 'research',
      label: 'Research market activity',
      summary: 'Summarize recent market activity and the most useful pattern.',
      output:
        'The research summary covers the recent activity and the pattern most relevant to the client.',
      x: 660,
      y: 300,
    },
    {
      id: 'shopping',
      label: 'Find a practical purchase',
      summary: 'Find a practical option that meets the requested constraints.',
      output:
        'The shortlist is ready with a practical first choice and two alternatives.',
      x: 580,
      y: 520,
    },
  ]
  assert.ok(
    cardCount <= fixtures.length,
    `--card-count cannot exceed ${fixtures.length}.`,
  )
  const selectedFixtures = fixtures.slice(0, cardCount)
  const buildRun = (fixture, runIndex = 0) => {
    const threadRootId = `talk-performance-${fixture.id}-thread`
    const runSuffix = runIndex === 0 ? '' : `-${runIndex + 1}`
    const runOutput = fixture.id === 'history'
      ? `Previous response ${runIndex + 1}.\n\n${outputText}`
      : fixture.output
    const createdAt = new Date(
      now - (PRIMARY_FIXTURE_HISTORY_RUN_COUNT - runIndex) * 60_000,
    ).toISOString()
    const completedNotification = {
      method: 'item/completed',
      params: {
        threadId: `talk-performance-${fixture.id}-codex-thread`,
        item: {
          id: `talk-performance-${fixture.id}-message${runSuffix}`,
          type: 'agentMessage',
          text: runOutput,
          phase: 'answer',
        },
      },
    }

    return {
      id: `talk-performance-${fixture.id}-run${runSuffix}`,
      threadRootId,
      workflowLabel: fixture.label,
      appId: null,
      filePath: null,
      secondaryFilePath: null,
      fileContextKey: null,
      outputDirectoryRelativePath: null,
      prompt: `Complete saved task ${fixture.label}, turn ${runIndex + 1}.`,
      createdAt,
      status: 'completed',
      exitCode: 0,
      events: [
        {
          type: 'agent.output',
          stream: 'stdout',
          raw: JSON.stringify(completedNotification),
          parsed: completedNotification,
          timestamp: createdAt,
        },
        {
          type: 'session.complete',
          success: true,
          exitCode: 0,
          timestamp: createdAt,
        },
      ],
    }
  }

  return {
    threadRootId: 'talk-performance-history-thread',
    label: fixtures[0].label,
    outputMarker: `Previous response ${PRIMARY_FIXTURE_HISTORY_RUN_COUNT}.`,
    cardCount: selectedFixtures.length,
    historyRunCount: PRIMARY_FIXTURE_HISTORY_RUN_COUNT,
    state: {
      version: 1,
      runs: selectedFixtures.flatMap((fixture) =>
        fixture.id === 'history'
          ? Array.from(
              { length: PRIMARY_FIXTURE_HISTORY_RUN_COUNT },
              (_, runIndex) => buildRun(fixture, runIndex),
            )
          : [buildRun(fixture)],
      ),
      taskCards: selectedFixtures.map((fixture) => ({
        cardId: `talk-performance-${fixture.id}-card`,
        threadRootId: `talk-performance-${fixture.id}-thread`,
        label: fixture.label,
        summary: fixture.summary,
        prompt: `Complete the saved task named ${fixture.label}.`,
        toolIds: [],
        x: fixture.x,
        y: fixture.y,
        createdAtMs: now - 60_000,
        updatedAtMs: now - 60_000,
        minimized: false,
      })),
      updatedAt: stateUpdatedAt,
    },
  }
}

async function waitForStartGate(gatePath) {
  if (!gatePath) {
    return
  }

  while (true) {
    try {
      await fsp.access(gatePath)
      return
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        throw error
      }
    }
    await sleep(100)
  }
}

async function focusElectronWindow(session) {
  await session.page.bringToFront()
  const mainProcessState = await session.electronApp.evaluate(
    ({ app, BrowserWindow }) => {
      const [window] = BrowserWindow.getAllWindows()
      assertWindow(window)
      window.show()
      window.focus()
      app.focus({ steal: true })
      return {
        visible: window.isVisible(),
        focused: window.isFocused(),
        minimized: window.isMinimized(),
      }

      function assertWindow(candidate) {
        if (!candidate) {
          throw new Error('Electron did not have a BrowserWindow to focus.')
        }
      }
    },
  )
  const rendererState = await session.page.evaluate(() => ({
    visibilityState: document.visibilityState,
    hasFocus: document.hasFocus(),
  }))
  assert.equal(mainProcessState.visible, true)
  assert.equal(mainProcessState.minimized, false)
  assert.equal(rendererState.visibilityState, 'visible')
  return { mainProcessState, rendererState }
}

async function readBootstrapDiagnostic(page) {
  return page.evaluate(async () => {
    const bootstrap = await window.marble.getBootstrap()
    return {
      experienceMode: bootstrap.experienceMode,
      releaseChannel: bootstrap.releaseChannel,
      workspaceRoot: bootstrap.workspaceRoot,
    }
  })
}

async function readVisibleUiDiagnostic(page) {
  return page.evaluate(() => {
    const bodyText = document.body.innerText
    return {
      href: window.location.href,
      visibilityState: document.visibilityState,
      hasFocus: document.hasFocus(),
      taskCardCount: document.querySelectorAll('[data-talk-task-card="true"]').length,
      showsBooting: bodyText.includes('Booting MarbleOS'),
      showsHistoryFixture: bodyText.includes('History research task'),
      showsTalkComposer: document.querySelector('#talk-input') !== null,
    }
  })
}

const timestampLabel = new Date().toISOString().replace(/[:.]/g, '-')
const outputDirectory = path.resolve(
  readOption('--output') ??
    path.join(APP_ROOT, '.tmp', 'talk-running-card-performance', timestampLabel),
)
const markersPath = path.join(outputDirectory, 'markers.jsonl')
const processMetadataPath = path.join(outputDirectory, 'processes.json')
const startGatePath = readOption('--start-gate')
  ? path.resolve(readOption('--start-gate'))
  : null
const packagedAppPath = readOption('--app-path')
  ? path.resolve(readOption('--app-path'))
  : null
const composerInputRegression = process.argv.includes(
  '--composer-input-regression',
)
const fixtureCardCount = readPositiveIntegerOption(
  '--card-count',
  composerInputRegression ? MAX_FIXTURE_CARD_COUNT : 1,
)
assert.ok(
  fixtureCardCount <= MAX_FIXTURE_CARD_COUNT,
  `--card-count cannot exceed ${MAX_FIXTURE_CARD_COUNT}.`,
)
const harnessStartedAtMs = Date.now()
let markerSequence = 0
let session = null
let workspaceRoot = null

async function recordMarker(event, details = {}, timestamp = new Date().toISOString()) {
  markerSequence += 1
  const timestampMs = Date.parse(timestamp)
  const entry = {
    sequence: markerSequence,
    event,
    timestamp,
    elapsedMs: Number.isFinite(timestampMs)
      ? timestampMs - harnessStartedAtMs
      : Date.now() - harnessStartedAtMs,
    ...details,
  }
  await fsp.appendFile(markersPath, `${JSON.stringify(entry)}\n`)
  return entry
}

try {
  await fsp.mkdir(outputDirectory, { recursive: true })
  if (startGatePath) {
    await fsp.rm(startGatePath, { force: true })
  }
  const outputText = buildOutputText()
  assert.equal(outputText.split('\n\n').length, 20)

  session = await launchIsolatedElectronApp({
    tempPrefix: 'marble-talk-running-card-performance-',
    timeoutMs: PERFORMANCE_TIMEOUT_MS,
    useBuiltRenderer: !composerInputRegression,
    packagedAppPath,
    fakeCodexOptions: {
      completeTurn: true,
      completionText: outputText,
      completionStartDelayMs: COMPLETION_START_DELAY_MS,
      completionChunkIntervalMs: COMPLETION_CHUNK_INTERVAL_MS,
      completionChunkSize: COMPLETION_CHUNK_SIZE,
    },
  })
  await recordMarker('app.launched', {
    tempRoot: session.tempRoot,
    outputDirectory,
    packagedAppSourcePath: packagedAppPath,
    packagedAppCopyPath: session.packagedAppPath,
    packagedAppSigningIdentity: session.packagedAppSigningIdentity,
    runtimeMetadata: session.runtimeMetadata,
  })
  assert.equal(session.runtimeMetadata.isPackaged, packagedAppPath !== null)
  assert.equal(session.runtimeMetadata.safeStorageAvailable, true)
  await waitForMarbleApi(session.page)
  await configureFakeCodex(session)
  const initialBootstrapDiagnostic = await readBootstrapDiagnostic(session.page)
  await recordMarker('app.bootstrap_ready', initialBootstrapDiagnostic)

  const fixture = buildCompletedTaskState(Date.now(), fixtureCardCount)
  const workspace = await session.page.evaluate(
    async ({ state, workspaceName }) => {
      await window.marble.setExperienceMode('talk-beta')
      const createdWorkspace = await window.marble.createFreshWorkspace(workspaceName)
      await window.marble.saveTalkModeState({
        workspaceRoot: createdWorkspace.root,
        state,
      })
      return createdWorkspace
    },
    {
      state: fixture.state,
      workspaceName: `Talk Performance ${Date.now()}`,
    },
  )
  workspaceRoot = workspace.root
  await session.page.reload({ waitUntil: 'domcontentloaded' })
  await waitForMarbleApi(session.page)
  const restoredBootstrapDiagnostic = await readBootstrapDiagnostic(session.page)
  await recordMarker('fixture.bootstrap_restored', restoredBootstrapDiagnostic)

  const allCards = session.page.locator('[data-talk-task-card="true"]')
  const card = allCards.filter({ hasText: fixture.label })
  const closeTaskOutput = session.page.getByRole('button', {
    name: 'Close task output',
  })
  try {
    await card.waitFor({ state: 'visible', timeout: 10_000 })
  } catch (error) {
    await recordMarker(
      'fixture.card_not_visible',
      await readVisibleUiDiagnostic(session.page),
    )
    throw error
  }
  assert.equal(
    await card.evaluate(
      (element, outputMarker) => element.textContent?.includes(outputMarker) ?? false,
      fixture.outputMarker,
    ),
    true,
  )
  assert.equal(await allCards.count(), fixture.cardCount)
  assert.equal(await card.count(), 1)
  assert.equal(await closeTaskOutput.count(), 0)

  if (composerInputRegression) {
    const composer = session.page.locator('#talk-input')
    const closed = await measureComposerInput({
      page: session.page,
      composer,
      label: 'task-closed',
    })

    await composer.fill('')
    await card.click()
    await closeTaskOutput.waitFor({ state: 'visible' })
    await session.page
      .locator('[data-talk-task-output-scroll-area="true"]')
      .waitFor({ state: 'visible' })
    await session.page.waitForTimeout(250)
    const visibleSideCardCount = await allCards.count()
    assert.equal(visibleSideCardCount, fixture.cardCount - 1)
    assert.ok(
      visibleSideCardCount >= 4,
      'Composer input regression requires at least four visible side cards.',
    )
    const open = await measureComposerInput({
      page: session.page,
      composer,
      label: 'task-open',
    })
    assert.ok(
      open.inputEventProcessing.p95Ms <= COMPOSER_INPUT_MAXIMUM_P95_MS,
      `Typing with an open task used ${open.inputEventProcessing.p95Ms} ms of React input-event work at p95; the closed-task control was ${closed.inputEventProcessing.p95Ms} ms and the limit was ${COMPOSER_INPUT_MAXIMUM_P95_MS} ms.`,
    )

    await session.page.getByRole('button', { name: 'Show all tools' }).click()
    const toolButton = (toolId) =>
      session.page.locator(
        `[data-testid="talk-tool-widget-tool"][data-tool-id="${toolId}"]`,
      )
    const composioToolButton = toolButton(COMPOSIO_PERPLEXITY_TOOL_ID)
    const apifyToolButton = toolButton(APIFY_WEBSITE_READER_TOOL_ID)
    await composioToolButton.waitFor({ state: 'visible' })
    await apifyToolButton.waitFor({ state: 'visible' })

    const attachedTools = {
      composio: {
        id: COMPOSIO_PERPLEXITY_TOOL_ID,
        name: await composioToolButton.getAttribute('aria-label'),
      },
      apify: {
        id: APIFY_WEBSITE_READER_TOOL_ID,
        name: await apifyToolButton.getAttribute('aria-label'),
      },
    }
    assert.ok(
      attachedTools.composio.name,
      'The connected Composio tool is missing its name.',
    )
    assert.ok(
      attachedTools.apify.name,
      'The Apify-backed curated tool is missing its name.',
    )

    const selectedToolTags = session.page.getByTestId(
      'talk-selected-tool-tag',
    )
    assert.equal(await selectedToolTags.count(), 0)
    const composioAttachment = await measureToolAttachment({
      page: session.page,
      toolButton: composioToolButton,
      toolId: attachedTools.composio.id,
      expectedTagCount: 1,
    })
    assert.equal(await selectedToolTags.count(), 1)
    assert.equal(
      await selectedToolTags.first().getAttribute('title'),
      attachedTools.composio.name,
    )

    await composioToolButton.click()
    await selectedToolTags.first().waitFor({ state: 'detached' })
    await session.page.waitForFunction(() => {
      const tagRow = document.querySelector(
        '[data-testid="talk-composer-tag-row"]',
      )
      return (
        tagRow instanceof HTMLElement &&
        Number.parseFloat(window.getComputedStyle(tagRow).opacity) <= 0.01
      )
    })

    const apifyAttachment = await measureToolAttachment({
      page: session.page,
      toolButton: apifyToolButton,
      toolId: attachedTools.apify.id,
      expectedTagCount: 1,
    })
    assert.equal(await selectedToolTags.count(), 1)
    assert.equal(
      await selectedToolTags.first().getAttribute('title'),
      attachedTools.apify.name,
    )

    const secondToolAttachment = await measureToolAttachment({
      page: session.page,
      toolButton: composioToolButton,
      toolId: attachedTools.composio.id,
      expectedTagCount: 2,
    })
    assert.deepEqual(
      (await selectedToolTags.evaluateAll((tags) =>
        tags.map((tag) => tag.getAttribute('title')),
      )).toSorted(),
      [attachedTools.apify.name, attachedTools.composio.name].toSorted(),
    )
    for (const [label, measurement] of Object.entries({
      composio: composioAttachment,
      apify: apifyAttachment,
      secondTool: secondToolAttachment,
    })) {
      assert.ok(
        measurement.eventProcessingMs <=
          TOOL_ATTACHMENT_MAXIMUM_EVENT_PROCESSING_MS,
        `${label} tool attachment used ${measurement.eventProcessingMs} ms of click-event work; the limit was ${TOOL_ATTACHMENT_MAXIMUM_EVENT_PROCESSING_MS} ms.`,
      )
      assert.ok(
        measurement.chipDomCommitMs <=
          TOOL_ATTACHMENT_MAXIMUM_DOM_COMMIT_MS,
        `${label} tool attachment took ${measurement.chipDomCommitMs} ms to commit its chip to the DOM; the limit was ${TOOL_ATTACHMENT_MAXIMUM_DOM_COMMIT_MS} ms.`,
      )
      assert.ok(
        measurement.chipFullyVisibleMs <=
          TOOL_ATTACHMENT_MAXIMUM_VISIBLE_MS,
        `${label} tool attachment took ${measurement.chipFullyVisibleMs} ms to become fully visible; the limit was ${TOOL_ATTACHMENT_MAXIMUM_VISIBLE_MS} ms.`,
      )
      assert.ok(
        measurement.animationFrameIntervals.maxMs <=
          TOOL_ATTACHMENT_MAXIMUM_FRAME_INTERVAL_MS,
        `${label} tool attachment blocked one animation frame for ${measurement.animationFrameIntervals.maxMs} ms; the limit was ${TOOL_ATTACHMENT_MAXIMUM_FRAME_INTERVAL_MS} ms.`,
      )
    }

    const result = {
      status: 'passed',
      test: 'talk-composer-input-performance',
      fixtureCardCount: fixture.cardCount,
      fixtureHistoryRunCount: fixture.historyRunCount,
      visibleSideCardCount,
      attachedTools,
      maximumOpenP95Ms: COMPOSER_INPUT_MAXIMUM_P95_MS,
      maximumToolAttachmentEventProcessingMs:
        TOOL_ATTACHMENT_MAXIMUM_EVENT_PROCESSING_MS,
      maximumToolAttachmentDomCommitMs:
        TOOL_ATTACHMENT_MAXIMUM_DOM_COMMIT_MS,
      maximumToolAttachmentVisibleMs: TOOL_ATTACHMENT_MAXIMUM_VISIBLE_MS,
      maximumToolAttachmentFrameIntervalMs:
        TOOL_ATTACHMENT_MAXIMUM_FRAME_INTERVAL_MS,
      measurements: {
        closed,
        open,
        toolAttachment: {
          composio: composioAttachment,
          apify: apifyAttachment,
          secondTool: secondToolAttachment,
        },
      },
    }
    await recordMarker('composer_input_regression.completed', result)
    console.log(JSON.stringify(result))
    throw new ComposerInputRegressionComplete()
  }

  await card.click()
  await closeTaskOutput.waitFor({ state: 'visible' })
  const outputScrollArea = session.page.locator(
    '[data-talk-task-output-scroll-area="true"]',
  )
  await outputScrollArea.waitFor({ state: 'visible' })
  await session.page.waitForFunction(() => {
    const scrollArea = document.querySelector(
      '[data-talk-task-output-scroll-area="true"]',
    )
    return (
      scrollArea instanceof HTMLElement &&
      scrollArea.scrollHeight > scrollArea.clientHeight
    )
  })
  const expectedRestoredScrollTop = await session.page.evaluate(() => {
    const scrollArea = document.querySelector(
      '[data-talk-task-output-scroll-area="true"]',
    )
    const closeButton = document.querySelector(
      '[aria-label="Close task output"]',
    )
    assertElement(scrollArea, 'Talk task output scroll area')
    assertElement(closeButton, 'Talk task output close button')

    scrollArea.scrollTop = Math.floor(
      (scrollArea.scrollHeight - scrollArea.clientHeight) * 0.42,
    )
    const scrollTop = scrollArea.scrollTop
    closeButton.click()
    return scrollTop

    function assertElement(element, label) {
      if (!(element instanceof HTMLElement)) {
        throw new Error(`${label} is missing.`)
      }
    }
  })
  assert.ok(expectedRestoredScrollTop > 0)
  await closeTaskOutput.waitFor({ state: 'detached' })

  await card.click()
  await closeTaskOutput.waitFor({ state: 'visible' })
  await session.page.waitForFunction(
    (expectedScrollTop) => {
      const scrollArea = document.querySelector(
        '[data-talk-task-output-scroll-area="true"]',
      )
      return (
        scrollArea instanceof HTMLElement &&
        Math.abs(scrollArea.scrollTop - expectedScrollTop) <= 1
      )
    },
    expectedRestoredScrollTop,
    { timeout: 5_000 },
  )
  assert.ok(
    Math.abs(
      (await outputScrollArea.evaluate((element) => element.scrollTop)) -
        expectedRestoredScrollTop,
    ) <= 1,
  )
  await closeTaskOutput.click()
  await closeTaskOutput.waitFor({ state: 'detached' })

  const mainPid = session.electronApp.process().pid
  const processMetadata = {
    ...(await waitForElectronProcessMetadata(mainPid)),
    packagedAppPath: session.packagedAppPath,
  }
  await fsp.writeFile(
    processMetadataPath,
    `${JSON.stringify(processMetadata, null, 2)}\n`,
  )
  await recordMarker('harness.ready', {
    workspaceRoot,
    outputTextLength: outputText.length,
    fixtureHistoryRunCount: fixture.historyRunCount,
    ...processMetadata,
  })
  console.log(
    `MARBLEOS_PERF_READY ${JSON.stringify({
      outputDirectory,
      markersPath,
      processMetadataPath,
      startGatePath,
      ...processMetadata,
    })}`,
  )

  await waitForStartGate(startGatePath)
  const focusedWindowState = await focusElectronWindow(session)
  await recordMarker('window.focused_for_measurement', focusedWindowState)
  await recordMarker('control.started', {
    cycleCount: CONTROL_CYCLE_COUNT,
    actionDelayMs: CONTROL_ACTION_DELAY_MS,
  })

  for (let cycle = 1; cycle <= CONTROL_CYCLE_COUNT; cycle += 1) {
    await card.click()
    await closeTaskOutput.waitFor({ state: 'visible' })
    await recordMarker('control.card_opened', { cycle })
    await session.page.waitForTimeout(CONTROL_ACTION_DELAY_MS)

    await closeTaskOutput.click()
    await closeTaskOutput.waitFor({ state: 'detached' })
    await recordMarker('control.card_closed', { cycle })
    await session.page.waitForTimeout(CONTROL_ACTION_DELAY_MS)
  }
  await recordMarker('control.completed')

  await card.click()
  await closeTaskOutput.waitFor({ state: 'visible' })
  const composer = session.page.locator('#talk-input')
  await composer.fill(TASK_PROMPT)
  const turnStartedAt = new Date(Date.now() - 100).toISOString()
  await session.page.getByRole('button', { name: 'Submit' }).click()
  await recordMarker('task.prompt_submitted', { prompt: TASK_PROMPT })

  const runningIndicator = card.locator(
    '[data-talk-running-indicator="true"]',
  )
  const runningIndicatorSpinner = runningIndicator.locator(
    '[data-talk-running-indicator-spinner="true"]',
  )
  async function assertRunningIndicatorLayout({ expectedScale, layout }) {
    await runningIndicator.waitFor({ state: 'visible' })
    assert.equal(await runningIndicator.count(), 1)
    assert.equal(await runningIndicatorSpinner.count(), 1)
    assert.equal(
      await runningIndicator.getAttribute('data-talk-running-indicator-location'),
      'task-card',
    )
    assert.equal(
      await session.page.locator(
        'body > [data-talk-running-indicator="true"]',
      ).count(),
      0,
    )
    assert.equal(
      await runningIndicator.evaluate(
        (element) => element.closest('[data-talk-task-card="true"]') !== null,
      ),
      true,
    )
    assert.equal(
      await runningIndicator.evaluate(
        (element) => window.getComputedStyle(element).color,
      ),
      'rgb(143, 195, 223)',
    )

    const indicatorBounds = await runningIndicator.boundingBox()
    const cardBounds = await card.boundingBox()
    assert.ok(indicatorBounds)
    assert.ok(cardBounds)
    assert.ok(indicatorBounds.width > 0)
    assert.ok(indicatorBounds.height > 0)
    assert.ok(indicatorBounds.x >= cardBounds.x)
    assert.ok(indicatorBounds.y >= cardBounds.y)
    assert.ok(
      indicatorBounds.x + indicatorBounds.width <=
        cardBounds.x + cardBounds.width,
    )
    assert.ok(
      indicatorBounds.y + indicatorBounds.height <=
        cardBounds.y + cardBounds.height,
    )
    assert.deepEqual(
      await runningIndicator.evaluate((element) => {
        const style = window.getComputedStyle(element)
        return { width: style.width, height: style.height }
      }),
      { width: '14px', height: '14px' },
    )

    return {
      layout,
      expectedScale,
      indicatorBounds,
      cardBounds,
    }
  }

  async function waitForCardTransformTransition() {
    await card.evaluate(
      (element) =>
        new Promise((resolve, reject) => {
          const wrapper = element.parentElement
          if (!wrapper) {
            reject(new Error('Task card transform wrapper is missing.'))
            return
          }

          const handleTransitionEnd = (event) => {
            if (event.target !== wrapper || event.propertyName !== 'transform') {
              return
            }
            wrapper.removeEventListener('transitionend', handleTransitionEnd)
            resolve()
          }
          wrapper.addEventListener('transitionend', handleTransitionEnd)
        }),
    )
  }

  const stagedIndicatorLayout = await assertRunningIndicatorLayout({
    expectedScale: 0.86,
    layout: 'staged',
  })
  const initialRunningIndicatorTransform = await runningIndicatorSpinner.evaluate(
    (element) => window.getComputedStyle(element).transform,
  )
  await session.page.waitForTimeout(100)
  const updatedRunningIndicatorTransform = await runningIndicatorSpinner.evaluate(
    (element) => window.getComputedStyle(element).transform,
  )
  assert.notEqual(updatedRunningIndicatorTransform, initialRunningIndicatorTransform)
  assert.equal(
    await runningIndicatorSpinner.evaluate(
      (element) => window.getComputedStyle(element).animationName,
    ),
    'marble-stepped-spinner-spin',
  )
  const runningIndicatorTimingFunction =
    await runningIndicatorSpinner.evaluate(
      (element) => window.getComputedStyle(element).animationTimingFunction,
    )
  assert.match(runningIndicatorTimingFunction, /^steps\(30(?:, end)?\)$/)
  assert.equal(
    await runningIndicatorSpinner.evaluate(
      (element) => window.getComputedStyle(element).animationDuration,
    ),
    '1.5s',
  )
  assert.equal(
    await runningIndicatorSpinner.evaluate(
      (element) => window.getComputedStyle(element).animationIterationCount,
    ),
    'infinite',
  )

  await closeTaskOutput.click()
  await closeTaskOutput.waitFor({ state: 'detached' })
  await waitForCardTransformTransition()
  await recordMarker('task.card_closed')
  const normalIndicatorLayout = await assertRunningIndicatorLayout({
    expectedScale: 1,
    layout: 'normal',
  })

  await card.getByRole('button', { name: 'Task card options' }).click()
  await session.page.getByRole('button', { name: 'Minimize', exact: true }).click()
  await waitForCardTransformTransition()
  const minimizedIndicatorLayout = await assertRunningIndicatorLayout({
    expectedScale: 0.64,
    layout: 'minimized',
  })
  assert.ok(
    stagedIndicatorLayout.indicatorBounds.height <
      normalIndicatorLayout.indicatorBounds.height,
  )
  assert.ok(
    minimizedIndicatorLayout.indicatorBounds.height <
      normalIndicatorLayout.indicatorBounds.height,
  )
  await recordMarker('task.card_minimized')
  await recordMarker('task.running_card_indicator_visible', {
    indicatorCount: await runningIndicator.count(),
    location: 'task-card',
    color: 'rgb(143, 195, 223)',
    animationDuration: '1.5s',
    animationTimingFunction: runningIndicatorTimingFunction,
    layouts: [
      stagedIndicatorLayout,
      normalIndicatorLayout,
      minimizedIndicatorLayout,
    ],
    windowState: await focusElectronWindow(session),
  })

  const turnRequest = await waitForLogEntry({
    filePath: session.fakeCodexAppServerLogPath,
    sinceIso: turnStartedAt,
    timeoutMs: PERFORMANCE_TIMEOUT_MS,
    description: 'performance harness turn/start request',
    predicate: (entry) => entry.event === 'request' && entry.method === 'turn/start',
  })
  await recordMarker('task.turn_started', {}, turnRequest.timestamp)

  const firstDelta = await waitForLogEntry({
    filePath: session.fakeCodexAppServerLogPath,
    sinceIso: turnStartedAt,
    timeoutMs: PERFORMANCE_TIMEOUT_MS,
    description: 'performance harness first assistant delta',
    predicate: (entry) => entry.event === 'turn.first-delta',
  })
  await recordMarker(
    'task.first_assistant_delta',
    {
      chunkCount: firstDelta.chunkCount,
      chunkSize: firstDelta.chunkSize,
    },
    firstDelta.timestamp,
  )

  const completed = await waitForLogEntry({
    filePath: session.fakeCodexAppServerLogPath,
    sinceIso: turnStartedAt,
    timeoutMs: PERFORMANCE_TIMEOUT_MS,
    description: 'performance harness completed turn',
    predicate: (entry) => entry.event === 'turn.completed',
  })
  await recordMarker(
    'task.completed',
    { outputTextLength: completed.outputTextLength },
    completed.timestamp,
  )

  const completedStateHandle = await session.page.waitForFunction(
    async ({ expectedPrompt, root }) => {
      const { state } = await window.marble.loadTalkModeState({
        workspaceRoot: root,
      })
      const run = state?.runs.find((candidate) => candidate.prompt === expectedPrompt)
      return run?.status === 'completed'
        ? {
            runId: run.id,
            status: run.status,
            eventCount: run.events.length,
          }
        : false
    },
    { expectedPrompt: TASK_PROMPT, root: workspaceRoot },
    { polling: 100, timeout: PERFORMANCE_TIMEOUT_MS },
  )
  const completedState = await completedStateHandle.jsonValue()
  assert.equal(completedState.status, 'completed')
  assert.equal(await closeTaskOutput.count(), 0)
  await recordMarker('harness.completed', completedState)

  console.log(
    JSON.stringify({
      status: 'passed',
      test: 'talk-running-card-performance',
      outputDirectory,
      markersPath,
      processMetadataPath,
      outputTextLength: outputText.length,
      completionChunkSize: COMPLETION_CHUNK_SIZE,
      completionChunkIntervalMs: COMPLETION_CHUNK_INTERVAL_MS,
      completionStartDelayMs: COMPLETION_START_DELAY_MS,
      fixtureCardCount,
      fixtureHistoryRunCount: fixture.historyRunCount,
      launchKind: packagedAppPath ? 'packaged' : 'development',
      controlDurationMs:
        CONTROL_CYCLE_COUNT * CONTROL_ACTION_DELAY_MS * 2,
      ...completedState,
    }),
  )
} catch (error) {
  if (!(error instanceof ComposerInputRegressionComplete)) {
    await recordMarker('harness.failed', {
      message: error instanceof Error ? error.message : String(error),
    }).catch(() => {})
    throw error
  }
} finally {
  await closeIsolatedElectronApp(session)
  await recordMarker('app.closed').catch(() => {})
}
