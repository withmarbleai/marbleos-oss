import assert from 'node:assert/strict'
import test from 'node:test'

import {
  parseWorkflowDeleteFilesResponse,
  parseWorkflowDeleteKeepFilesResponse,
  validateWorkflowDeleteFilesResult,
  validateWorkflowDeleteKeepFilesResult,
} from '../../electron/workflow-delete-files.mjs'

const workspaceFiles = [
  {
    name: 'shell-report.csv',
    relativePath: 'marble-output/shell-report.csv',
    absolutePath: '/workspace/marble-output/shell-report.csv',
    type: 'file',
    size: 123,
    modifiedAt: '2026-05-21T00:00:00.000Z',
  },
  {
    name: 'script-chart.png',
    relativePath: 'exports/script-chart.png',
    absolutePath: '/workspace/exports/script-chart.png',
    type: 'file',
    size: 456,
    modifiedAt: '2026-05-21T00:01:00.000Z',
  },
  {
    name: 'shown-artifact.pdf',
    relativePath: 'shown-artifact.pdf',
    absolutePath: '/workspace/shown-artifact.pdf',
    type: 'file',
    size: 789,
    modifiedAt: '2026-05-21T00:02:00.000Z',
  },
  {
    name: 'exports',
    relativePath: 'exports',
    absolutePath: '/workspace/exports',
    type: 'directory',
    size: 0,
    modifiedAt: '2026-05-21T00:03:00.000Z',
  },
]

test('workflow delete file validation keeps existing files and drops invented paths', () => {
  const validated = validateWorkflowDeleteFilesResult(
    {
      files: [
        {
          relativePath: './marble-output/shell-report.csv',
          confidence: 'high',
          reason: 'A shell command wrote this CSV.',
        },
        {
          relativePath: 'missing/invented.csv',
          confidence: 'high',
          reason: 'This path is not present.',
        },
        {
          relativePath: 'exports',
          confidence: 'medium',
          reason: 'Directories are not files.',
        },
      ],
    },
    workspaceFiles,
  )

  assert.deepEqual(validated, [
    {
      relativePath: 'marble-output/shell-report.csv',
      confidence: 'high',
      reason: 'A shell command wrote this CSV.',
    },
  ])
})

test('workflow delete file validation deduplicates by path and keeps stronger confidence', () => {
  const validated = validateWorkflowDeleteFilesResult(
    {
      files: [
        {
          relativePath: 'exports/script-chart.png',
          confidence: 'low',
          reason: 'The script may have written this chart.',
        },
        {
          relativePath: 'exports/script-chart.png',
          confidence: 'high',
          reason: 'The visible script writes exports/script-chart.png.',
        },
      ],
    },
    workspaceFiles,
  )

  assert.deepEqual(validated, [
    {
      relativePath: 'exports/script-chart.png',
      confidence: 'high',
      reason: 'The visible script writes exports/script-chart.png.',
    },
  ])
})

test('workflow delete file parser accepts shell, script, and show_file candidates', () => {
  const parsed = parseWorkflowDeleteFilesResponse(`{
    "files": [
      {
        "relativePath": "marble-output/shell-report.csv",
        "confidence": "high",
        "reason": "The shell command redirected output to this path."
      },
      {
        "relativePath": "exports/script-chart.png",
        "confidence": "medium",
        "reason": "The script source in the transcript saved this chart."
      },
      {
        "relativePath": "shown-artifact.pdf",
        "confidence": "high",
        "reason": "The transcript emitted this as a session artifact."
      }
    ]
  }`)
  const validated = validateWorkflowDeleteFilesResult(parsed, workspaceFiles)

  assert.deepEqual(
    validated.map((file) => file.relativePath),
    [
      'marble-output/shell-report.csv',
      'exports/script-chart.png',
      'shown-artifact.pdf',
    ],
  )
})

test('workflow delete file parser treats malformed JSON as empty results', () => {
  const parsed = parseWorkflowDeleteFilesResponse('not json')
  const validated = validateWorkflowDeleteFilesResult(parsed, workspaceFiles)

  assert.deepEqual(validated, [])
})

test('workflow delete file validation accepts empty AI results', () => {
  const validated = validateWorkflowDeleteFilesResult({ files: [] }, workspaceFiles)

  assert.deepEqual(validated, [])
})

test('workflow delete file validation drops plausible paths without creation evidence', () => {
  const turns = [
    {
      events: [
        {
          type: 'session.started',
          projectPath: '/workspace',
          prompt: 'Summarize this report.',
          command: 'codex exec',
          mode: 'new',
          timestamp: '2026-05-21T00:00:00.000Z',
        },
        {
          type: 'agent.output',
          stream: 'stdout',
          parsed: {
            type: 'item.completed',
            item: {
              type: 'agent_message',
              text: 'I can turn this into a cleaner table if you want.',
            },
          },
          timestamp: '2026-05-21T00:00:01.000Z',
        },
      ],
    },
  ]

  const validated = validateWorkflowDeleteFilesResult(
    {
      files: [
        {
          relativePath: 'marble-output/shell-report.csv',
          confidence: 'high',
          reason: 'This filename appears related to the workflow.',
        },
      ],
    },
    workspaceFiles,
    { turns },
  )

  assert.deepEqual(validated, [])
})

test('workflow delete file validation keeps explicit file-add evidence', () => {
  const turns = [
    {
      events: [
        {
          type: 'session.started',
          projectPath: '/workspace',
          prompt: 'Create a report.',
          command: 'codex exec',
          mode: 'new',
          timestamp: '2026-05-21T00:00:00.000Z',
        },
        {
          type: 'agent.output',
          stream: 'stdout',
          parsed: {
            type: 'item.completed',
            item: {
              type: 'file_change',
              changes: [
                {
                  path: '/workspace/marble-output/shell-report.csv',
                  kind: 'add',
                },
              ],
            },
          },
          timestamp: '2026-05-21T00:00:01.000Z',
        },
      ],
    },
  ]

  const validated = validateWorkflowDeleteFilesResult(
    {
      files: [
        {
          relativePath: 'marble-output/shell-report.csv',
          confidence: 'high',
          reason: 'The transcript includes a file-add event for this path.',
        },
      ],
    },
    workspaceFiles,
    { turns },
  )

  assert.deepEqual(validated, [
    {
      relativePath: 'marble-output/shell-report.csv',
      confidence: 'high',
      reason: 'The transcript includes a file-add event for this path.',
    },
  ])
})

test('workflow delete file validation keeps explicit write tool evidence', () => {
  const turns = [
    {
      events: [
        {
          type: 'session.started',
          projectPath: '/workspace',
          prompt: 'Create a chart.',
          command: 'codex exec',
          mode: 'new',
          timestamp: '2026-05-21T00:00:00.000Z',
        },
        {
          type: 'agent.output',
          stream: 'stdout',
          parsed: {
            type: 'item.completed',
            item: {
              type: 'mcp_tool_call',
              tool: 'generate_graphic_with_gpt_image',
              arguments: {
                outputPath: 'exports/script-chart.png',
              },
              result: {
                structured_content: {
                  path: 'exports/script-chart.png',
                },
              },
            },
          },
          timestamp: '2026-05-21T00:00:01.000Z',
        },
      ],
    },
  ]

  const validated = validateWorkflowDeleteFilesResult(
    {
      files: [
        {
          relativePath: 'exports/script-chart.png',
          confidence: 'medium',
          reason: 'The transcript includes a graphic write tool for this path.',
        },
      ],
    },
    workspaceFiles,
    { turns },
  )

  assert.deepEqual(validated, [
    {
      relativePath: 'exports/script-chart.png',
      confidence: 'medium',
      reason: 'The transcript includes a graphic write tool for this path.',
    },
  ])
})

test('workflow delete file validation does not treat show_file artifact alone as creation', () => {
  const turns = [
    {
      events: [
        {
          type: 'session.started',
          projectPath: '/workspace',
          prompt: 'Open this file.',
          command: 'codex exec',
          mode: 'new',
          timestamp: '2026-05-21T00:00:00.000Z',
        },
        {
          type: 'session.artifact',
          groupId: '__show_file',
          label: 'File',
          relativePath: 'shown-artifact.pdf',
          timestamp: '2026-05-21T00:00:01.000Z',
        },
      ],
    },
  ]

  const validated = validateWorkflowDeleteFilesResult(
    {
      files: [
        {
          relativePath: 'shown-artifact.pdf',
          confidence: 'high',
          reason: 'The file was shown as an artifact.',
        },
      ],
    },
    workspaceFiles,
    { turns },
  )

  assert.deepEqual(validated, [])
})

test('workflow delete keep parser accepts kept output files', () => {
  const parsed = parseWorkflowDeleteKeepFilesResponse(`{
    "keepFiles": [
      {
        "relativePath": "marble-output/client-report/final.pdf",
        "reason": "The transcript presents this as the final deliverable."
      }
    ]
  }`)

  assert.deepEqual(parsed, {
    keepFiles: [
      {
        relativePath: 'marble-output/client-report/final.pdf',
        reason: 'The transcript presents this as the final deliverable.',
      },
    ],
  })
})

test('workflow delete keep validation keeps only candidate files', () => {
  const candidateFiles = [
    {
      relativePath: 'marble-output/client-report/final.pdf',
      name: 'final.pdf',
      size: 100,
      modifiedAt: '2026-05-21T00:00:00.000Z',
      reason: 'Stored in this task output folder.',
    },
    {
      relativePath: 'marble-output/client-report/scratch.csv',
      name: 'scratch.csv',
      size: 50,
      modifiedAt: '2026-05-21T00:01:00.000Z',
      reason: 'Stored in this task output folder.',
    },
  ]

  const validated = validateWorkflowDeleteKeepFilesResult(
    {
      keepFiles: [
        {
          relativePath: './marble-output/client-report/final.pdf',
          reason: 'The transcript presents this as the final deliverable.',
        },
        {
          relativePath: 'marble-output/client-report/final.pdf',
          reason: 'Duplicate should be ignored.',
        },
        {
          relativePath: 'marble-output/other/final.pdf',
          reason: 'Invented outside the candidate list.',
        },
      ],
    },
    candidateFiles,
  )

  assert.deepEqual(validated, [
    {
      relativePath: 'marble-output/client-report/final.pdf',
      reason: 'The transcript presents this as the final deliverable.',
    },
  ])
})
