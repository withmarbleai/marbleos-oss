import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import process from 'node:process'
import { setTimeout as sleep } from 'node:timers/promises'

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import * as z from 'zod/v4'
import { applyDiff } from './apply-diff-v4a.mjs'
import { recordImageArtifactRevision } from './artifact-revisions.mjs'
import {
  MARBLEOS_MCP_RESULT_IMAGES_ROOT_ENV_VAR,
  MARBLEOS_TALK_ATTACHMENTS_ROOT_ENV_VAR,
  getWorkspaceScopedImageDirectory,
} from './codex-mcp-image-storage.mjs'
import {
  createTransparentSelectionMaskPng,
  normalizeGptImageEditSelection,
} from './gpt-image-edit-mask.mjs'
import {
  ENABLE_GRAPHIC_ARG,
  getGraphicImageEditProxyUrl,
  getGraphicImageProxyUrl,
} from './marble-api-config.mjs'
import { readPdfText } from './read-pdf-text.mjs'
import { inferMimeType } from './workspace-file-utils.mjs'
import { isPathInsideAnyTaskTmpDirectory } from '../shared/marble-output-paths.js'
import {
  buildMcpImageContentBlocks,
  getMcpImageStructuredMetadata,
  readMcpImageFileContent,
} from './mcp-image-content.mjs'
import {
  ensureNodePackages,
  getDefaultNodePackageRuntimePaths,
  readNodePackageRuntimeInfo,
} from './node-package-runtime.mjs'

const MAX_RESPONSE_CHARS = 200_000
const MAX_PATCH_DIFF_CHARS = 1_000_000
const MAX_PDF_HTML_CHARS = 5_000_000
const MAX_RENDER_PAGE_DIMENSION = 8192
const MAX_RENDER_SCALE = 4
const MAX_GPT_IMAGE_GRAPHIC_PROMPT_CHARS = 32_000
const DEFAULT_TABLE_MAX_ROWS = 200
const DEFAULT_GPT_IMAGE_GRAPHIC_MODEL =
  process.env.MARBLEOS_GRAPHIC_IMAGE_MODEL?.trim() || 'gpt-image-2'
const DEFAULT_GPT_IMAGE_GRAPHIC_SIZE = '1024x1024'
const DEFAULT_GPT_IMAGE_GRAPHIC_QUALITY = 'medium'
const GPT_IMAGE_GRAPHIC_TIMEOUT_MS = 240_000
const GPT_IMAGE_PROXY_MAX_RETRIES = 2
const GPT_IMAGE_PROXY_RETRY_BASE_DELAY_MS = 750
const GPT_IMAGE_PROXY_RETRY_MAX_DELAY_MS = 5000
const GPT_IMAGE_PROXY_RETRYABLE_STATUSES = new Set([429])
const WORKSPACE_ROOT = path.resolve(process.cwd())
const RENDERER_BRIDGE_URL = process.env.MARBLE_RENDERER_BRIDGE_URL || ''
const RENDERER_BRIDGE_TOKEN = process.env.MARBLE_RENDERER_BRIDGE_TOKEN || ''
const TALK_ATTACHMENTS_ROOT = process.env[MARBLEOS_TALK_ATTACHMENTS_ROOT_ENV_VAR] || ''
const MCP_RESULT_IMAGES_ROOT =
  process.env[MARBLEOS_MCP_RESULT_IMAGES_ROOT_ENV_VAR] || ''
const PATCH_OPERATION_TYPES = ['create_file', 'update_file', 'delete_file']
const SUPPORTED_TABLE_EXTENSIONS = new Set(['csv', 'tsv', 'xlsx', 'xls'])
const SUPPORTED_GRAPHIC_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp'])
const GRAPHIC_EXTENSION_BY_MIME_TYPE = Object.freeze({
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
})
const GRAPHIC_MIME_TYPE_BY_OUTPUT_FORMAT = Object.freeze({
  png: 'image/png',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  webp: 'image/webp',
})
const patchOperationSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('create_file'),
    path: z.string().min(1),
    diff: z.string(),
  }),
  z.object({
    type: z.literal('update_file'),
    path: z.string().min(1),
    diff: z.string(),
  }),
  z.object({
    type: z.literal('delete_file'),
    path: z.string().min(1),
  }),
])

const server = new McpServer({
  name: 'marble-tools',
  version: '0.1.0',
})

server.registerTool(
  'get_node_runtime_info',
  {
    title: 'Get Node Runtime Info',
    description:
      'Report MarbleOS bundled Node, bundled pnpm, bundled helper binaries, and the hidden package cache used for local scripting.',
    inputSchema: {},
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async () => {
    try {
      const result = await readNodePackageRuntimeInfo(
        getDefaultNodePackageRuntimePaths(),
      )
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        structuredContent: result,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return {
        content: [{ type: 'text', text: `Failed to read Node runtime info: ${message}` }],
        isError: true,
      }
    }
  },
)

server.registerTool(
  'ensure_node_packages',
  {
    title: 'Ensure Node Packages',
    description:
      'Install npm package specs into MarbleOS hidden Node package cache using bundled pnpm, then return import/runtime details.',
    inputSchema: {
      packages: z
        .array(z.string().min(1))
        .min(1)
        .describe('npm package specs to install, such as pdf-lib, sharp, or @scope/package@version.'),
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
  async ({ packages }) => {
    try {
      const result = await ensureNodePackages({
        packages,
        paths: getDefaultNodePackageRuntimePaths(),
      })
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        structuredContent: result,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return {
        content: [{ type: 'text', text: `Failed to ensure Node packages: ${message}` }],
        isError: true,
      }
    }
  },
)

server.registerTool(
  'read_pdf',
  {
    title: 'Read PDF',
    description:
      'Extract text from a PDF file at an absolute path. Returns page-by-page ASCII-normalized text for safer prompt ingestion. Use this whenever you need to read a PDF; do not attempt to shell out to pdftotext, pypdf, PowerShell, or any other external tool.',
    inputSchema: {
      path: z
        .string()
        .min(1)
        .describe('Absolute path to the PDF file on the local filesystem.'),
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async ({ path: pdfPath }) => {
    try {
      const text = await readPdfText(pdfPath, {
        maxChars: MAX_RESPONSE_CHARS,
        asciiOnly: true,
      })
      return {
        content: [{ type: 'text', text }],
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return {
        content: [{ type: 'text', text: `Failed to read PDF: ${message}` }],
        isError: true,
      }
    }
  },
)

server.registerTool(
  'write_pdf_from_html',
  {
    title: 'Write PDF From HTML',
    description:
      'Render a complete print-ready HTML document into a PDF file under the current workspace root. Provide exactly one of html or htmlPath. Use htmlPath for large HTML documents that already exist in the workspace.',
    inputSchema: {
      html: z
        .string()
        .min(1)
        .max(MAX_PDF_HTML_CHARS)
        .optional()
        .describe('Complete HTML document or HTML fragment to render into the PDF.'),
      htmlPath: z
        .string()
        .min(1)
        .optional()
        .describe('Workspace-relative path, or absolute path under the current workspace root, to an existing .html or .htm file to render. Use this for large HTML documents.'),
      outputPath: z
        .string()
        .min(1)
        .describe('Workspace-relative path, or absolute path under the current workspace root, ending in .pdf.'),
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  async ({ html, htmlPath, outputPath }) => {
    try {
      const result = await writePdfFromHtml({ html, htmlPath, outputPath })
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        structuredContent: result,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return {
        content: [{ type: 'text', text: `Failed to write PDF: ${message}` }],
        isError: true,
      }
    }
  },
)

server.registerTool(
  'render_html_css_pages',
  {
    title: 'Render HTML/CSS Pages',
    description:
      'Render HTML and CSS into fixed-size visual pages with Electron Chromium, then write PNG pages, an image-parity PDF, or both under the current workspace root. Use native view_image on returned pageImages paths when detailed visual reading is needed.',
    inputSchema: {
      html: z
        .string()
        .min(1)
        .optional()
        .describe('HTML fragment or document content to render. Provide exactly one of html or htmlPath.'),
      htmlPath: z
        .string()
        .min(1)
        .optional()
        .describe('Workspace-relative path, or absolute path under the current workspace root, to an existing .html or .htm file. Full HTML documents keep their document-level styles and stylesheet links. Relative asset URLs in an htmlPath render resolve from the HTML file directory, so task-generated HTML, CSS, and local assets can live together under that task tmp_directory.'),
      css: z
        .string()
        .optional()
        .describe('Optional extra CSS for the rendered pages. Use break-after: page for paged mode, or top-level section/.slide/.page elements for deck mode.'),
      cssPath: z
        .string()
        .min(1)
        .optional()
        .describe('Optional workspace-relative path, or absolute path under the current workspace root, to an existing .css file. Relative asset URLs inside the CSS resolve from the CSS file directory.'),
      width: z
        .number()
        .int()
        .min(1)
        .max(MAX_RENDER_PAGE_DIMENSION)
        .describe('Output page width in CSS pixels.'),
      height: z
        .number()
        .int()
        .min(1)
        .max(MAX_RENDER_PAGE_DIMENSION)
        .describe('Output page height in CSS pixels.'),
      mode: z
        .enum(['paged', 'deck', 'viewport'])
        .optional()
        .describe('Render mode. paged uses CSS paged-media behavior; deck treats each top-level section, .slide, or .page element as one fixed page; viewport renders normal browser-flow HTML into one full-page screenshot. Defaults to paged.'),
      format: z
        .enum(['png', 'pdf', 'both'])
        .optional()
        .describe('Files to write: png, pdf, or both. Defaults to both.'),
      outDir: z
        .string()
        .min(1)
        .optional()
        .describe('Workspace-relative path, or absolute path under the current workspace root, for output files. Defaults to exports/html-css-pages.'),
      writeSource: z
        .boolean()
        .optional()
        .describe('When true, also writes source.html and any provided CSS source into outDir.'),
      scale: z
        .number()
        .positive()
        .max(MAX_RENDER_SCALE)
        .optional()
        .describe(`Optional PNG scale factor. Defaults to 1 and must be no more than ${MAX_RENDER_SCALE}.`),
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  async ({
    html,
    htmlPath,
    css,
    cssPath,
    width,
    height,
    mode,
    format,
    outDir,
    writeSource,
    scale,
  }) => {
    try {
      const result = await renderHtmlCssPagesTool({
        html,
        htmlPath,
        css,
        cssPath,
        width,
        height,
        mode,
        format,
        outDir,
        writeSource,
        scale,
      })
      const renderedPageImages = readRenderedPageImageMetadata(result)
      const structuredContent = {
        ...result,
        pageImages: renderedPageImages,
        inlineFullPageImages: 0,
        inspectionTool: 'view_image',
      }
      return {
        content: [{ type: 'text', text: JSON.stringify(structuredContent, null, 2) }],
        structuredContent,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return {
        content: [{ type: 'text', text: `Failed to render HTML/CSS pages: ${message}` }],
        isError: true,
      }
    }
  },
)

server.registerTool(
  'render_pdf_pages',
  {
    title: 'Render PDF Pages',
    description:
      'Render every page of a workspace PDF into PNG page images, write them under the current workspace root, and return a compact contact-sheet overview image plus page metadata. Use native view_image on specific pageImages paths when detailed visual reading is needed.',
    inputSchema: {
      pdfPath: z
        .string()
        .min(1)
        .describe('Workspace-relative path, or absolute path under the current workspace root, to an existing .pdf file.'),
      outDir: z
        .string()
        .min(1)
        .optional()
        .describe('Workspace-relative path, or absolute path under the current workspace root, for rendered page images. Defaults to exports/pdf-pages.'),
      scale: z
        .number()
        .positive()
        .optional()
        .describe('Optional PDF render scale. Defaults to 2. Higher values produce larger page images.'),
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  async ({ pdfPath, outDir, scale }) => {
    try {
      const result = await renderPdfPagesTool({ pdfPath, outDir, scale })
      const overviewImage = await readPdfOverviewImage(result)
      const structuredContent = {
        ...result,
        renderedPages: result.pages,
        pageImages: result.pageImages.map(getMcpImageStructuredMetadata),
        overviewImage: overviewImage
          ? getMcpImageStructuredMetadata(overviewImage)
          : null,
        overviewAttached: Boolean(overviewImage),
        inlineFullPageImages: 0,
        inspectionTool: 'view_image',
      }
      return {
        content: [
          { type: 'text', text: JSON.stringify(structuredContent, null, 2) },
          ...buildMcpImageContentBlocks(overviewImage ? [overviewImage] : [], {
            titlePrefix: 'PDF contact sheet overview',
          }),
        ],
        structuredContent,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return {
        content: [{ type: 'text', text: `Failed to render PDF pages: ${message}` }],
        isError: true,
      }
    }
  },
)

server.registerTool(
  'run_browser_script',
  {
    title: 'Run Browser Script',
    description:
      'Load an arbitrary HTTP(S) page in an isolated hidden Electron Chromium window, collect network and console logs, then run browser-side JavaScript in the page context. The script has DOM/browser APIs but no Node.js or filesystem access.',
    inputSchema: {
      url: z
        .string()
        .url()
        .describe('HTTP(S) URL to load in the isolated hidden browser.'),
      script: z
        .string()
        .optional()
        .describe('Optional browser-side JavaScript function body to run after navigation. Use return to provide JSON-serializable data from the page context.'),
      waitUntil: z
        .enum(['load', 'domcontentloaded', 'networkidle'])
        .optional()
        .describe('Navigation wait mode. Defaults to load. Use networkidle for asset discovery workflows.'),
      waitMs: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe('Optional additional milliseconds to wait after the navigation wait condition before running the script.'),
      timeoutMs: z
        .number()
        .int()
        .positive()
        .optional()
        .describe('Optional timeout in milliseconds for page loading, network idle, and script execution. Defaults to 30000.'),
      networkIdleQuietMs: z
        .number()
        .int()
        .positive()
        .optional()
        .describe('Optional quiet window in milliseconds for waitUntil: networkidle. Defaults to 750.'),
      viewport: z
        .object({
          width: z.number().int().positive().optional(),
          height: z.number().int().positive().optional(),
        })
        .optional()
        .describe('Optional hidden browser viewport size. Defaults to 1440x1000.'),
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
  async ({ url, script, waitUntil, waitMs, timeoutMs, networkIdleQuietMs, viewport }) => {
    try {
      const result = await runBrowserScriptTool({
        url,
        script,
        waitUntil,
        waitMs,
        timeoutMs,
        networkIdleQuietMs,
        viewport,
      })
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        structuredContent: result,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return {
        content: [{ type: 'text', text: `Failed to run browser script: ${message}` }],
        isError: true,
      }
    }
  },
)

server.registerTool(
  'show_file',
  {
    title: 'Show File',
    description:
      'Register an existing workspace file as an inline Marble artifact card.',
    inputSchema: {
      path: z
        .string()
        .min(1)
        .describe('Workspace-relative path, or absolute path under the current workspace root, to one existing file. Directories are not supported.'),
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async ({ path: requestedPath }) => {
    try {
      const result = showWorkspaceFile(requestedPath)
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        structuredContent: result,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return {
        content: [{ type: 'text', text: `Failed to show file: ${message}` }],
        isError: true,
      }
    }
  },
)

if (process.argv.includes(ENABLE_GRAPHIC_ARG)) server.registerTool(
  'generate_graphic_with_gpt_image',
  {
    title: 'Generate Graphic With GPT Image',
    description:
      'Generate or edit an image with GPT Image and save it under the current workspace root. Requires an OpenAI API key in Settings.',
    inputSchema: {
      prompt: z
        .string()
        .min(1)
        .max(MAX_GPT_IMAGE_GRAPHIC_PROMPT_CHARS)
        .describe('Detailed prompt for the image to generate.'),
      outputPath: z
        .string()
        .min(1)
        .describe('Workspace-relative path, or absolute path under the current workspace root. The final file will use a real image extension such as .png, .jpg, .jpeg, or .webp.'),
      inputPath: z
        .string()
        .min(1)
        .optional()
        .describe('Workspace-relative source image path for masked image edit mode. Omit this for text-only generation or reference-driven generation.'),
      referencePaths: z
        .array(z.string().min(1))
        .max(15)
        .optional()
        .describe('Optional original image paths to use as generation references. Paths can be workspace-relative, absolute paths under the current workspace root, pasted-image attachment paths, or persisted MCP-result image paths. Pass source paths directly; do not pre-resize, pre-pad, or pre-convert references before calling this tool. Without inputPath, Marble creates a new image from these references through GPT Image edits without a mask. With inputPath, the edit target is inputPath and referencePaths are sent as additional image[] parts after inputPath. If a reference image width or height is not divisible by 16, Marble submits a transparent-padded PNG copy whose dimensions are rounded up to the next multiple of 16; the source file is not modified.'),
      selection: z
        .object({
          x: z.number().int().min(0),
          y: z.number().int().min(0),
          width: z.number().int().min(1),
          height: z.number().int().min(1),
        })
        .optional()
        .describe('Source-image pixel rectangle to edit. Required when inputPath is provided. This rectangle becomes transparent in the generated PNG mask.'),
      size: z
        .string()
        .optional()
        .describe('Optional GPT Image output size such as 1024x1024. Defaults to 1024x1024, or is inferred from aspectRatio when provided.'),
      aspectRatio: z
        .string()
        .optional()
        .describe('Optional aspect ratio such as 1:1, 16:9, or 9:16. Used only when size is not provided.'),
      imageSize: z
        .string()
        .optional()
        .describe('Legacy alias for size. Use size for new calls.'),
      quality: z
        .enum(['low', 'medium', 'high', 'auto'])
        .optional()
        .describe('Optional GPT Image quality. Defaults to medium. Use high only when the user explicitly asks for maximum quality.'),
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
  async ({
    prompt,
    outputPath,
    inputPath,
    referencePaths,
    selection,
    size,
    aspectRatio,
    imageSize,
    quality,
  }, extra) => {
    try {
      const result = await generateGraphicWithGptImage({
        prompt,
        outputPath,
        inputPath,
        referencePaths,
        selection,
        size,
        aspectRatio,
        imageSize,
        quality,
        signal: extra.signal,
      })
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        structuredContent: result,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return {
        content: [{ type: 'text', text: `Failed to generate graphic: ${message}` }],
        isError: true,
      }
    }
  },
)

server.registerTool(
  'list_table_sheets',
  {
    title: 'List Table Sheets',
    description:
      'List the available sheet names for a CSV, TSV, XLSX, or XLS file inside the current workspace. CSV and TSV files are treated as a single logical sheet.',
    inputSchema: {
      path: z
        .string()
        .min(1)
        .describe('Workspace-relative path or absolute path under the current workspace root.'),
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async ({ path: requestedPath }) => {
    try {
      const absolutePath = resolveWorkspaceTargetPath(requestedPath)
      const extension = assertSupportedTablePath(absolutePath)
      const payload = {
        path: getWorkspaceRelativePath(absolutePath),
        format: extension,
        sheetNames: listWorkbookSheetNames(absolutePath, extension),
      }
      return {
        content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
        structuredContent: payload,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return {
        content: [{ type: 'text', text: `Failed to list sheets: ${message}` }],
        isError: true,
      }
    }
  },
)

server.registerTool(
  'read_table',
  {
    title: 'Read Table',
    description:
      'Read structured table data from a CSV, TSV, XLSX, or XLS file inside the current workspace. Returns columns, row count, sheet names, and a bounded row sample as JSON.',
    inputSchema: {
      path: z
        .string()
        .min(1)
        .describe('Workspace-relative path or absolute path under the current workspace root.'),
      sheet: z
        .string()
        .optional()
        .describe('Optional sheet name for XLSX/XLS files. Defaults to the first sheet.'),
      maxRows: z
        .number()
        .int()
        .min(1)
        .max(1000)
        .optional()
        .describe(`Maximum number of rows to return. Defaults to ${DEFAULT_TABLE_MAX_ROWS}.`),
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async ({ path: requestedPath, sheet, maxRows }) => {
    try {
      const result = serializeTableReadResult(requestedPath, { sheet, maxRows })
      return {
        content: [{ type: 'text', text: result.text }],
        structuredContent: result.structuredContent,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return {
        content: [{ type: 'text', text: `Failed to read table: ${message}` }],
        isError: true,
      }
    }
  },
)

server.registerTool(
  'write_table',
  {
    title: 'Write Table',
    description:
      'Write structured table data to a CSV, TSV, XLSX, or XLS file under the current workspace root.',
    inputSchema: {
      path: z
        .string()
        .min(1)
        .describe('Workspace-relative path or absolute path under the current workspace root.'),
      rows: z
        .array(z.union([z.record(z.string(), z.unknown()), z.array(z.unknown())]))
        .min(1)
        .describe('Rows to write as either objects or arrays.'),
      sheet: z
        .string()
        .optional()
        .describe('Optional sheet name for XLSX/XLS outputs.'),
      columns: z
        .array(z.string())
        .optional()
        .describe('Optional column order when writing object rows.'),
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  async ({ path: requestedPath, rows, sheet, columns }) => {
    try {
      const result = writeTableData({
        path: requestedPath,
        rows,
        sheet,
        columns,
      })
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        structuredContent: result,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return {
        content: [{ type: 'text', text: `Failed to write table: ${message}` }],
        isError: true,
      }
    }
  },
)

function isPathInsideWorkspace(targetPath) {
  const relative = path.relative(WORKSPACE_ROOT, targetPath)
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))
}

function isPathInsideRoot(rootPath, targetPath) {
  const relative = path.relative(rootPath, targetPath)
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))
}

function getCurrentWorkspaceTalkAttachmentDirectory() {
  return getWorkspaceScopedImageDirectory(TALK_ATTACHMENTS_ROOT, WORKSPACE_ROOT)
}

function getCurrentWorkspaceMcpResultImageDirectory() {
  return getWorkspaceScopedImageDirectory(MCP_RESULT_IMAGES_ROOT, WORKSPACE_ROOT)
}

function resolvePatchTargetPath(requestedPath) {
  if (typeof requestedPath !== 'string') {
    throw new Error('operation.path must be a string.')
  }

  const trimmed = requestedPath.trim()
  if (!trimmed) {
    throw new Error('operation.path must not be empty.')
  }

  if (trimmed.includes('\0')) {
    throw new Error('operation.path must not contain null bytes.')
  }

  const resolved = path.resolve(WORKSPACE_ROOT, trimmed)
  if (!isPathInsideWorkspace(resolved)) {
    throw new Error(
      `operation.path must stay under the current workspace root: ${WORKSPACE_ROOT}`,
    )
  }

  return resolved
}

function resolveWorkspaceTargetPath(requestedPath) {
  if (typeof requestedPath !== 'string') {
    throw new Error('path must be a string.')
  }

  const trimmed = requestedPath.trim()
  if (!trimmed) {
    throw new Error('path must not be empty.')
  }

  if (trimmed.includes('\0')) {
    throw new Error('path must not contain null bytes.')
  }

  const resolved = path.isAbsolute(trimmed)
    ? path.resolve(trimmed)
    : path.resolve(WORKSPACE_ROOT, trimmed)
  if (!isPathInsideWorkspace(resolved)) {
    throw new Error(
      `path must stay under the current workspace root: ${WORKSPACE_ROOT}`,
    )
  }

  return resolved
}

function resolveGraphicReferencePath(requestedPath) {
  const absoluteWorkspacePath = resolveWorkspaceTargetPath(requestedPath)
  return {
    absolutePath: absoluteWorkspacePath,
    toolPath: getWorkspaceRelativePath(absoluteWorkspacePath),
  }
}

function resolveGraphicReferencePathWithAttachments(requestedPath) {
  if (typeof requestedPath !== 'string') {
    throw new Error('referencePaths must contain strings.')
  }

  const trimmed = requestedPath.trim()
  if (!trimmed) {
    throw new Error('referencePaths must not contain empty paths.')
  }

  if (trimmed.includes('\0')) {
    throw new Error('referencePaths must not contain null bytes.')
  }

  if (!path.isAbsolute(trimmed)) {
    return resolveGraphicReferencePath(trimmed)
  }

  const resolved = path.resolve(trimmed)
  if (isPathInsideWorkspace(resolved)) {
    return {
      absolutePath: resolved,
      toolPath: getWorkspaceRelativePath(resolved),
    }
  }

  const attachmentDirectory = getCurrentWorkspaceTalkAttachmentDirectory()
  if (attachmentDirectory && isPathInsideRoot(attachmentDirectory, resolved)) {
    return {
      absolutePath: resolved,
      toolPath: resolved,
    }
  }

  const mcpResultImageDirectory = getCurrentWorkspaceMcpResultImageDirectory()
  if (
    mcpResultImageDirectory &&
    isPathInsideRoot(mcpResultImageDirectory, resolved)
  ) {
    return {
      absolutePath: resolved,
      toolPath: resolved,
    }
  }

  throw new Error(
    `referencePaths must stay under the current workspace root, current workspace pasted-image attachment directory, or current workspace MCP result image directory: ${WORKSPACE_ROOT}`,
  )
}

function getWorkspaceRelativePath(targetPath) {
  const relativePath = path.relative(WORKSPACE_ROOT, targetPath) || path.basename(targetPath)
  return relativePath.split(path.sep).join(path.posix.sep)
}

function showWorkspaceFile(requestedPath) {
  const absolutePath = resolveWorkspaceTargetPath(requestedPath)
  const relativePath = getWorkspaceRelativePath(absolutePath)
  if (isPathInsideAnyTaskTmpDirectory(relativePath)) {
    throw new Error('show_file path must not be inside a task tmp directory.')
  }

  const stats = fs.statSync(absolutePath)
  if (!stats.isFile()) {
    throw new Error('show_file path must point to a file.')
  }

  return {
    type: 'marble.show_file',
    path: relativePath,
    absolutePath,
    size: stats.size,
    mimeType: inferMimeType(relativePath) ?? 'application/octet-stream',
  }
}

function assertSupportedPdfPath(targetPath) {
  if (path.extname(targetPath).toLowerCase() !== '.pdf') {
    throw new Error('PDF output path must end with .pdf.')
  }
}

function getGraphicExtensionForMimeType(mimeType) {
  const normalized = typeof mimeType === 'string' ? mimeType.trim().toLowerCase() : ''
  return GRAPHIC_EXTENSION_BY_MIME_TYPE[normalized] || null
}

function normalizeGraphicOutputPathForMimeType(requestedPath, mimeType) {
  const resolvedPath = resolveWorkspaceTargetPath(requestedPath)
  const mimeExtension = getGraphicExtensionForMimeType(mimeType)
  if (!mimeExtension) {
    throw new Error(`Image generation returned unsupported MIME type: ${mimeType || 'unknown'}.`)
  }

  const requestedExtension = path.extname(resolvedPath).toLowerCase()
  if (requestedExtension === '.jpeg' && mimeExtension === '.jpg') {
    return resolvedPath
  }
  if (requestedExtension === mimeExtension) {
    return resolvedPath
  }
  if (!requestedExtension) {
    return `${resolvedPath}${mimeExtension}`
  }
  if (SUPPORTED_GRAPHIC_EXTENSIONS.has(requestedExtension)) {
    return `${resolvedPath.slice(0, -requestedExtension.length)}${mimeExtension}`
  }
  return `${resolvedPath.slice(0, -requestedExtension.length)}${mimeExtension}`
}

function assertSupportedHtmlPath(targetPath) {
  const extension = path.extname(targetPath).toLowerCase()
  if (extension !== '.html' && extension !== '.htm') {
    throw new Error('HTML input path must end with .html or .htm.')
  }
}

function resolvePdfHtmlInput({ html, htmlPath }) {
  const normalizedHtml = typeof html === 'string' ? html : ''
  const normalizedHtmlPath = typeof htmlPath === 'string' ? htmlPath.trim() : ''

  if (normalizedHtml.trim() && normalizedHtmlPath) {
    throw new Error('Provide either html or htmlPath, not both.')
  }

  if (normalizedHtmlPath) {
    const absoluteHtmlPath = resolveWorkspaceTargetPath(normalizedHtmlPath)
    assertSupportedHtmlPath(absoluteHtmlPath)

    const stat = fs.statSync(absoluteHtmlPath)
    if (!stat.isFile()) {
      throw new Error('htmlPath must point to a file.')
    }

    return {
      htmlPath: absoluteHtmlPath,
      inputPath: getWorkspaceRelativePath(absoluteHtmlPath),
    }
  }

  if (!normalizedHtml.trim()) {
    throw new Error('Provide either html or htmlPath.')
  }

  return { html: normalizedHtml }
}

async function postJsonToRendererBridge(pathname, payload) {
  const requestId = randomUUID()
  const startedAt = Date.now()
  if (!RENDERER_BRIDGE_URL || !RENDERER_BRIDGE_TOKEN) {
    logRendererBridgeClientStage(requestId, 'not-configured', { pathname })
    throw new Error('Marble renderer bridge is not configured.')
  }

  const requestUrl = new URL(pathname, RENDERER_BRIDGE_URL)
  const body = JSON.stringify(payload)
  const transport = requestUrl.protocol === 'https:' ? https : http

  logRendererBridgeClientStage(requestId, 'request-start', {
    pathname,
    contentLength: Buffer.byteLength(body),
  })
  return new Promise((resolve, reject) => {
    const request = transport.request(
      requestUrl,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${RENDERER_BRIDGE_TOKEN}`,
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (response) => {
        const chunks = []
        logRendererBridgeClientStage(requestId, 'response-start', {
          pathname,
          statusCode: response.statusCode ?? null,
          durationMs: Date.now() - startedAt,
        })

        response.on('data', (chunk) => {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
        })

        response.on('end', () => {
          const rawBody = Buffer.concat(chunks).toString('utf8')
          let parsed

          try {
            parsed = rawBody ? JSON.parse(rawBody) : {}
          } catch {
            logRendererBridgeClientStage(requestId, 'response-invalid-json', {
              pathname,
              statusCode: response.statusCode ?? null,
              durationMs: Date.now() - startedAt,
              responseBytes: Buffer.byteLength(rawBody),
            })
            reject(new Error('Renderer bridge returned invalid JSON.'))
            return
          }

          if ((response.statusCode ?? 500) < 200 || (response.statusCode ?? 500) >= 300) {
            logRendererBridgeClientStage(requestId, 'response-failed', {
              pathname,
              statusCode: response.statusCode ?? null,
              durationMs: Date.now() - startedAt,
              responseBytes: Buffer.byteLength(rawBody),
              message: typeof parsed?.error === 'string' ? parsed.error : null,
            })
            reject(new Error(parsed?.error || 'Renderer bridge request failed.'))
            return
          }

          logRendererBridgeClientStage(requestId, 'response-complete', {
            pathname,
            statusCode: response.statusCode ?? null,
            durationMs: Date.now() - startedAt,
            responseBytes: Buffer.byteLength(rawBody),
          })
          resolve(parsed)
        })
      },
    )

    request.on('error', (error) => {
      logRendererBridgeClientStage(requestId, 'request-error', {
        pathname,
        durationMs: Date.now() - startedAt,
        message: error instanceof Error ? error.message : String(error),
      })
      reject(error)
    })
    request.end(body)
  })
}

function logRendererBridgeClientStage(requestId, stage, details = {}) {
  process.stderr.write(
    `${JSON.stringify({
      component: 'renderer-bridge-client',
      requestId,
      stage,
      ...details,
    })}\n`,
  )
}

async function postJsonToPdfRenderer(payload) {
  return postJsonToRendererBridge('/render-pdf', payload)
}

async function postJsonToHtmlCssPagesRenderer(payload) {
  return postJsonToRendererBridge('/render-html-css-pages', payload)
}

async function postJsonToPdfPagesRenderer(payload) {
  return postJsonToRendererBridge('/render-pdf-pages', payload)
}

async function postJsonToBrowserScriptRenderer(payload) {
  return postJsonToRendererBridge('/run-browser-script', payload)
}

async function writePdfFromHtml({ html, htmlPath, outputPath }) {
  const absolutePath = resolveWorkspaceTargetPath(outputPath)
  assertSupportedPdfPath(absolutePath)
  const htmlInput = resolvePdfHtmlInput({ html, htmlPath })

  const result = await postJsonToPdfRenderer({
    workspaceRoot: WORKSPACE_ROOT,
    outputPath: absolutePath,
    ...htmlInput,
  })
  const response = {
    path: getWorkspaceRelativePath(absolutePath),
    absolutePath,
    bytesWritten: fs.statSync(absolutePath).size,
    rendererPath: result.path,
  }

  if (htmlInput.inputPath) {
    response.inputPath = htmlInput.inputPath
    response.rendererInputPath = result.inputPath
  }

  return response
}

function readRenderedPageImageMetadata(result) {
  const pngFiles = Array.isArray(result?.files)
    ? result.files.filter((filePath) => path.extname(filePath).toLowerCase() === '.png')
    : []
  const pageSizes = Array.isArray(result?.pageSizes) ? result.pageSizes : []
  const scale = Number.isFinite(result?.scale) && result.scale > 0 ? result.scale : 1

  return pngFiles.map((relativePath, index) => {
    const absolutePath = resolveWorkspaceTargetPath(relativePath)
    const stats = fs.statSync(absolutePath)
    const pageSize = pageSizes[index]
    const width = Number.isFinite(pageSize?.width)
      ? Math.max(1, Math.round(pageSize.width * scale))
      : null
    const height = Number.isFinite(pageSize?.height)
      ? Math.max(1, Math.round(pageSize.height * scale))
      : null

    return getMcpImageStructuredMetadata({
      path: relativePath,
      pageNumber: index + 1,
      mimeType: 'image/png',
      byteSize: stats.size,
      ...(width ? { width } : {}),
      ...(height ? { height } : {}),
    })
  })
}

async function renderHtmlCssPagesTool({
  html,
  htmlPath,
  css,
  cssPath,
  width,
  height,
  mode,
  format,
  outDir,
  writeSource,
  scale,
}) {
  return postJsonToHtmlCssPagesRenderer({
    workspaceRoot: WORKSPACE_ROOT,
    html,
    htmlPath,
    css,
    cssPath,
    width,
    height,
    mode,
    format,
    outDir,
    writeSource,
    scale,
  })
}

async function renderPdfPagesTool({ pdfPath, outDir, scale }) {
  return postJsonToPdfPagesRenderer({
    workspaceRoot: WORKSPACE_ROOT,
    pdfPath,
    outDir,
    scale,
  })
}

async function readPdfOverviewImage(result) {
  const overviewImage = result?.overviewImage
  if (
    !overviewImage ||
    typeof overviewImage.path !== 'string' ||
    !overviewImage.path.trim()
  ) {
    return null
  }

  return readMcpImageFileContent({
    filePath: resolveWorkspaceTargetPath(overviewImage.path),
    path: overviewImage.path,
    width: overviewImage.width,
    height: overviewImage.height,
    mimeType: overviewImage.mimeType,
  })
}

async function runBrowserScriptTool({
  url,
  script,
  waitUntil,
  waitMs,
  timeoutMs,
  networkIdleQuietMs,
  viewport,
}) {
  return postJsonToBrowserScriptRenderer({
    url,
    script,
    waitUntil,
    waitMs,
    timeoutMs,
    networkIdleQuietMs,
    viewport,
  })
}

function normalizeGraphicStringOption(value, fallback) {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback
}

function parseRetryAfterMs(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return null
  }

  const trimmed = value.trim()
  const seconds = Number(trimmed)
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000
  }

  const timestamp = Date.parse(trimmed)
  if (Number.isFinite(timestamp)) {
    return Math.max(0, timestamp - Date.now())
  }

  return null
}

function getImageProxyRetryDelayMs(response, retryIndex) {
  const retryAfterMs = parseRetryAfterMs(response.headers.get('retry-after'))
  if (typeof retryAfterMs === 'number') {
    return retryAfterMs
  }

  const exponentialDelay = GPT_IMAGE_PROXY_RETRY_BASE_DELAY_MS * 2 ** retryIndex
  const jitter = Math.floor(Math.random() * 250)
  return Math.min(exponentialDelay + jitter, GPT_IMAGE_PROXY_RETRY_MAX_DELAY_MS)
}

function normalizeGptImageSize({
  size,
  imageSize,
  aspectRatio,
  fallbackSize = DEFAULT_GPT_IMAGE_GRAPHIC_SIZE,
}) {
  const explicitSize = normalizeGraphicStringOption(size, '')
  const legacySize = normalizeGraphicStringOption(imageSize, '')
  const selectedSize = explicitSize || legacySize

  if (selectedSize) {
    const compact = selectedSize.toLowerCase().replace(/\s+/g, '')
    if (/^\d+$/.test(compact)) {
      const requestedEdge = Number(compact)
      const edge = Math.max(1024, Math.min(3840, requestedEdge))
      const roundedEdge = Math.max(1024, Math.round(edge / 16) * 16)
      return `${roundedEdge}x${roundedEdge}`
    }
    return compact
  }

  const normalizedAspectRatio = normalizeGraphicStringOption(aspectRatio, '')
    .toLowerCase()
    .replace(/\s+/g, '')

  if (normalizedAspectRatio === '1:1') {
    return '1024x1024'
  }

  if (['3:2', '4:3', '16:9'].includes(normalizedAspectRatio)) {
    return '1536x1024'
  }

  if (['2:3', '3:4', '9:16'].includes(normalizedAspectRatio)) {
    return '1024x1536'
  }

  return fallbackSize
}

function normalizeGptImageQuality(value) {
  const normalized = normalizeGraphicStringOption(
    value,
    DEFAULT_GPT_IMAGE_GRAPHIC_QUALITY,
  ).toLowerCase()
  return ['low', 'medium', 'high', 'auto'].includes(normalized)
    ? normalized
    : DEFAULT_GPT_IMAGE_GRAPHIC_QUALITY
}

function getGraphicOutputFormatForPath(requestedPath) {
  const extension = path.extname(requestedPath || '').toLowerCase()
  if (extension === '.png') return 'png'
  if (extension === '.jpg' || extension === '.jpeg') return 'jpeg'
  if (extension === '.webp') return 'webp'
  return null
}

function getGraphicMimeTypeForOutputFormat(outputFormat) {
  const normalized =
    typeof outputFormat === 'string' ? outputFormat.trim().toLowerCase() : ''
  return GRAPHIC_MIME_TYPE_BY_OUTPUT_FORMAT[normalized] || null
}

function normalizeBase64ImageData(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return null
  }

  const trimmed = value.trim()
  const dataUrlMatch = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(trimmed)
  if (dataUrlMatch) {
    return {
      mimeType: dataUrlMatch[1].toLowerCase(),
      data: dataUrlMatch[2],
    }
  }

  return { mimeType: null, data: trimmed }
}

async function fetchImageUrl(imageUrl, timeoutMs) {
  const abortController = new AbortController()
  const timeoutHandle = setTimeout(() => abortController.abort(), timeoutMs)

  try {
    const response = await fetch(imageUrl, {
      method: 'GET',
      signal: abortController.signal,
    })
    if (!response.ok) {
      throw new Error(`Image URL request failed (${response.status}).`)
    }

    const mimeType = response.headers.get('content-type')?.split(';')[0]?.trim() || ''
    const arrayBuffer = await response.arrayBuffer()
    return {
      mimeType: getGraphicExtensionForMimeType(mimeType) ? mimeType : null,
      buffer: Buffer.from(arrayBuffer),
    }
  } catch (error) {
    if (abortController.signal.aborted) {
      throw new Error(`Image URL request timed out after ${timeoutMs}ms.`)
    }
    throw error
  } finally {
    clearTimeout(timeoutHandle)
  }
}

function readGptImageProxyError(rawText) {
  try {
    const parsed = JSON.parse(rawText)
    const message = parsed?.error?.message || parsed?.error
    return typeof message === 'string' && message.trim()
      ? message.trim()
      : rawText.slice(0, 400)
  } catch {
    return rawText.slice(0, 400)
  }
}

async function requestGptImageGeneration({
  prompt,
  model,
  size,
  quality,
  outputFormat,
  signal,
}) {
  const body = JSON.stringify({
    model,
    prompt,
    n: 1,
    size,
    quality,
    ...(outputFormat ? { output_format: outputFormat } : {}),
  })
  return requestGptImageProxy({
    proxyUrl: getGraphicImageProxyUrl(),
    body,
    headers: { 'Content-Type': 'application/json' },
    signal,
  })
}

async function requestGptImageProxy({ proxyUrl, body, headers, signal }) {
  const retryStatuses = []
  let response = null
  let rawText = ''
  const timeout = AbortSignal.timeout(GPT_IMAGE_GRAPHIC_TIMEOUT_MS)
  const requestSignal = AbortSignal.any([signal, timeout])

  for (let attemptIndex = 0; attemptIndex <= GPT_IMAGE_PROXY_MAX_RETRIES; attemptIndex += 1) {
    try {
      response = await fetch(proxyUrl, {
        method: 'POST',
        headers,
        body,
        signal: requestSignal,
      })

      rawText = await response.text()
    } catch (error) {
      if (timeout.aborted) {
        throw new Error(
          `GPT Image request timed out after ${GPT_IMAGE_GRAPHIC_TIMEOUT_MS}ms.`,
        )
      }
      throw error
    }

    if (
      response.ok ||
      !GPT_IMAGE_PROXY_RETRYABLE_STATUSES.has(response.status) ||
      attemptIndex >= GPT_IMAGE_PROXY_MAX_RETRIES
    ) {
      break
    }

    const delayMs = getImageProxyRetryDelayMs(response, attemptIndex)
    if (delayMs >= GPT_IMAGE_GRAPHIC_TIMEOUT_MS) break
    retryStatuses.push(response.status)
    await sleep(delayMs, undefined, { signal: requestSignal })
  }

  if (!response?.ok) {
    const status = response?.status ?? 0
    throw new Error(
      `GPT Image request failed (${status}) after ${retryStatuses.length + 1} attempt${retryStatuses.length === 0 ? '' : 's'}: ${readGptImageProxyError(rawText)}`,
    )
  }

  try {
    return JSON.parse(rawText)
  } catch {
    throw new Error('GPT Image returned a non-JSON response.')
  }
}

async function requestGptImageEdit({
  prompt,
  model,
  size,
  quality,
  outputFormat,
  inputImageBuffer = null,
  maskBuffer = null,
  referenceImages = [],
  signal,
}) {
  const formData = new FormData()
  formData.append('model', model)
  formData.append('prompt', prompt)
  formData.append('n', '1')
  formData.append('size', size)
  formData.append('quality', quality)
  if (outputFormat) {
    formData.append('output_format', outputFormat)
  }
  let imageCount = 0
  if (Buffer.isBuffer(inputImageBuffer) && inputImageBuffer.length > 0) {
    formData.append(
      'image[]',
      new Blob([inputImageBuffer], { type: 'image/png' }),
      'input.png',
    )
    imageCount += 1
  }
  for (let index = 0; index < referenceImages.length; index += 1) {
    const referenceImage = referenceImages[index]
    formData.append(
      'image[]',
      new Blob([referenceImage.buffer], { type: referenceImage.mimeType }),
      referenceImage.fileName,
    )
    imageCount += 1
  }
  if (imageCount === 0) {
    throw new Error('GPT Image edit requests require at least one image input.')
  }
  if (Buffer.isBuffer(maskBuffer) && maskBuffer.length > 0) {
    formData.append(
      'mask',
      new Blob([maskBuffer], { type: 'image/png' }),
      'mask.png',
    )
  }

  return requestGptImageProxy({
    proxyUrl: getGraphicImageEditProxyUrl(),
    body: formData,
    signal,
  })
}

async function extractGptImageBuffer(response, fallbackOutputFormat) {
  const images = Array.isArray(response?.data) ? response.data : []
  const image = images.find(
    (candidate) =>
      candidate &&
      typeof candidate === 'object' &&
      (typeof candidate.b64_json === 'string' || typeof candidate.url === 'string'),
  )

  if (!image) {
    throw new Error('GPT Image model did not return image bytes.')
  }

  const responseOutputFormat =
    typeof image.output_format === 'string'
      ? image.output_format
      : typeof response.output_format === 'string'
        ? response.output_format
        : fallbackOutputFormat
  const fallbackMimeType =
    getGraphicMimeTypeForOutputFormat(responseOutputFormat) || 'image/png'

  const base64Image = normalizeBase64ImageData(image.b64_json)
  if (base64Image) {
    return {
      mimeType: base64Image.mimeType || fallbackMimeType,
      buffer: Buffer.from(base64Image.data, 'base64'),
      revisedPrompt:
        typeof image.revised_prompt === 'string' ? image.revised_prompt : null,
    }
  }

  if (typeof image.url === 'string' && image.url.trim()) {
    const fetched = await fetchImageUrl(image.url.trim(), GPT_IMAGE_GRAPHIC_TIMEOUT_MS)
    return {
      mimeType: fetched.mimeType || fallbackMimeType,
      buffer: fetched.buffer,
      revisedPrompt:
        typeof image.revised_prompt === 'string' ? image.revised_prompt : null,
    }
  }

  throw new Error('GPT Image model did not return image bytes.')
}

function assertSupportedGraphicInputPath(targetPath, fieldName = 'inputPath') {
  const stats = fs.statSync(targetPath)
  if (!stats.isFile()) {
    throw new Error(`${fieldName} must point to a source image file.`)
  }

  const extension = path.extname(targetPath).toLowerCase()
  if (!SUPPORTED_GRAPHIC_EXTENSIONS.has(extension)) {
    throw new Error(`${fieldName} must be a PNG, JPG, JPEG, or WEBP image.`)
  }
}

async function loadGptImageCanvasModule() {
  try {
    return await import('@napi-rs/canvas')
  } catch (error) {
    throw new Error(
      `Image edit mask renderer is unavailable: ${
        error instanceof Error ? error.message : String(error)
      }`,
    )
  }
}

function assertGptImageInputDimensions({
  fieldName,
  imageWidth,
  imageHeight,
  relativePath,
}) {
  if (imageWidth < 1 || imageHeight < 1) {
    throw new Error(`${fieldName} image could not be decoded with positive dimensions.`)
  }

  if (imageWidth % 16 !== 0 || imageHeight % 16 !== 0) {
    throw new Error(
      `${fieldName} image dimensions must be divisible by 16 for GPT Image edits ` +
        `(${relativePath}: ${imageWidth}x${imageHeight}).`,
    )
  }
}

function getGptImageReferenceSubmitDimension(value) {
  return Math.ceil(value / 16) * 16
}

async function readGptImageEditReferenceInputs(referencePaths) {
  if (!Array.isArray(referencePaths) || referencePaths.length === 0) {
    return []
  }

  const { createCanvas, loadImage } = await loadGptImageCanvasModule()
  const referenceInputs = []
  for (let index = 0; index < referencePaths.length; index += 1) {
    const referencePath = referencePaths[index]
    const resolvedReference = resolveGraphicReferencePathWithAttachments(referencePath)
    const absoluteReferencePath = resolvedReference.absolutePath
    const toolPath = resolvedReference.toolPath
    assertSupportedGraphicInputPath(absoluteReferencePath, 'referencePaths')

    const buffer = fs.readFileSync(absoluteReferencePath)
    if (buffer.length === 0) {
      throw new Error('referencePaths must point to non-empty image files.')
    }

    const outputFormat = getGraphicOutputFormatForPath(toolPath)
    const mimeType = getGraphicMimeTypeForOutputFormat(outputFormat) || 'image/png'
    const extension = path.extname(toolPath).toLowerCase() || '.png'
    const referenceImage = await loadImage(buffer)
    const imageWidth = Math.round(referenceImage.width || 0)
    const imageHeight = Math.round(referenceImage.height || 0)
    if (imageWidth < 1 || imageHeight < 1) {
      throw new Error(
        `referencePaths[${index}] image could not be decoded with positive dimensions.`,
      )
    }

    const submittedWidth = getGptImageReferenceSubmitDimension(imageWidth)
    const submittedHeight = getGptImageReferenceSubmitDimension(imageHeight)
    const padded = submittedWidth !== imageWidth || submittedHeight !== imageHeight
    let submittedBuffer = buffer
    let submittedMimeType = mimeType
    let submittedExtension = extension
    if (padded) {
      const canvas = createCanvas(submittedWidth, submittedHeight)
      const context = canvas.getContext('2d')
      context.drawImage(referenceImage, 0, 0, imageWidth, imageHeight)
      submittedBuffer = canvas.toBuffer('image/png')
      submittedMimeType = 'image/png'
      submittedExtension = '.png'
    }

    referenceInputs.push({
      path: toolPath,
      buffer: submittedBuffer,
      mimeType: submittedMimeType,
      fileName: `reference-${index + 1}${submittedExtension}`,
      originalWidth: imageWidth,
      originalHeight: imageHeight,
      submittedWidth,
      submittedHeight,
      padded,
    })
  }

  return referenceInputs
}

async function createGptImageEditInput({ inputPath, selection }) {
  const absoluteInputPath = resolveWorkspaceTargetPath(inputPath)
  assertSupportedGraphicInputPath(absoluteInputPath, 'inputPath')

  const canvasModule = await loadGptImageCanvasModule()
  const { createCanvas, loadImage } = canvasModule
  const sourceBuffer = fs.readFileSync(absoluteInputPath)
  const sourceImage = await loadImage(sourceBuffer)
  const imageWidth = Math.round(sourceImage.width || 0)
  const imageHeight = Math.round(sourceImage.height || 0)
  const relativeInputPath = getWorkspaceRelativePath(absoluteInputPath)
  assertGptImageInputDimensions({
    fieldName: 'inputPath',
    imageWidth,
    imageHeight,
    relativePath: relativeInputPath,
  })

  const normalizedSelection = normalizeGptImageEditSelection(
    selection,
    imageWidth,
    imageHeight,
  )
  const inputCanvas = createCanvas(imageWidth, imageHeight)
  const inputContext = inputCanvas.getContext('2d')
  inputContext.drawImage(sourceImage, 0, 0, imageWidth, imageHeight)
  const inputImageBuffer = inputCanvas.toBuffer('image/png')
  const mask = createTransparentSelectionMaskPng({
    createCanvas,
    imageWidth,
    imageHeight,
    selection: normalizedSelection,
  })

  return {
    inputPath: relativeInputPath,
    width: imageWidth,
    height: imageHeight,
    maskMode: mask.maskMode,
    selection: mask.selection,
    inputImageBuffer,
    maskBuffer: mask.maskBuffer,
  }
}

async function generateGraphicWithGptImage({
  prompt,
  outputPath,
  inputPath,
  referencePaths,
  selection,
  size,
  aspectRatio,
  imageSize,
  quality,
  signal,
}) {
  const normalizedPrompt = typeof prompt === 'string' ? prompt.trim() : ''
  if (!normalizedPrompt) {
    throw new Error('prompt must not be empty.')
  }

  resolveWorkspaceTargetPath(outputPath)

  const requestedModel = DEFAULT_GPT_IMAGE_GRAPHIC_MODEL
  const requestedQuality = normalizeGptImageQuality(quality)
  const outputFormat = getGraphicOutputFormatForPath(outputPath)
  let response
  let requestedSize
  let editInput = null
  let referenceImages = []
  const hasInputPath = typeof inputPath === 'string' && inputPath.trim()
  const hasReferencePaths = Array.isArray(referencePaths) && referencePaths.length > 0

  if (!hasInputPath && selection) {
    throw new Error('selection can only be used with inputPath edit mode.')
  }

  if (hasInputPath) {
    editInput = await createGptImageEditInput({ inputPath, selection })
    referenceImages = await readGptImageEditReferenceInputs(referencePaths)
    requestedSize = normalizeGptImageSize({
      size,
      imageSize,
      aspectRatio,
      fallbackSize: `${editInput.width}x${editInput.height}`,
    })
    response = await requestGptImageEdit({
      prompt: normalizedPrompt,
      model: requestedModel,
      size: requestedSize,
      quality: requestedQuality,
      outputFormat,
      inputImageBuffer: editInput.inputImageBuffer,
      maskBuffer: editInput.maskBuffer,
      referenceImages,
      signal,
    })
  } else if (hasReferencePaths) {
    referenceImages = await readGptImageEditReferenceInputs(referencePaths)
    requestedSize = normalizeGptImageSize({ size, imageSize, aspectRatio })
    response = await requestGptImageEdit({
      prompt: normalizedPrompt,
      model: requestedModel,
      size: requestedSize,
      quality: requestedQuality,
      outputFormat,
      referenceImages,
      signal,
    })
  } else {
    requestedSize = normalizeGptImageSize({ size, imageSize, aspectRatio })
    response = await requestGptImageGeneration({
      prompt: normalizedPrompt,
      model: requestedModel,
      size: requestedSize,
      quality: requestedQuality,
      outputFormat,
      signal,
    })
  }

  const image = await extractGptImageBuffer(response, outputFormat)
  const absolutePath = normalizeGraphicOutputPathForMimeType(outputPath, image.mimeType)
  const buffer = image.buffer
  if (buffer.length === 0) {
    throw new Error('GPT Image returned empty image bytes.')
  }

  const revisionRecord = recordImageArtifactRevision({
    workspaceRoot: WORKSPACE_ROOT,
    artifactPath: absolutePath,
    imageBuffer: buffer,
    maskBuffer: editInput?.maskBuffer,
    operation: editInput ? 'image_edit' : 'generation',
    prompt: normalizedPrompt,
    model: requestedModel,
    size: requestedSize,
    quality: requestedQuality,
    mimeType: image.mimeType,
    selection: editInput?.selection,
    referencePaths: referenceImages.map((referenceImage) => referenceImage.path),
    maskMode: editInput?.maskMode,
  })

  return {
    path: revisionRecord.path,
    absolutePath: revisionRecord.absolutePath,
    mimeType: image.mimeType,
    bytesWritten: buffer.length,
    model: requestedModel,
    size: requestedSize,
    quality: requestedQuality,
    mode: editInput
      ? 'edit'
      : referenceImages.length > 0
        ? 'reference_generation'
        : 'generation',
    ...(referenceImages.length > 0
      ? {
          referencePaths: referenceImages.map(
            (referenceImage) => referenceImage.path,
          ),
          referenceInputs: referenceImages.map((referenceImage) => ({
            path: referenceImage.path,
            originalSize: {
              width: referenceImage.originalWidth,
              height: referenceImage.originalHeight,
            },
            submittedSize: {
              width: referenceImage.submittedWidth,
              height: referenceImage.submittedHeight,
            },
            padded: referenceImage.padded,
          })),
        }
      : {}),
    ...(editInput
      ? {
          inputPath: editInput.inputPath,
          selection: editInput.selection,
          mask: {
            width: editInput.width,
            height: editInput.height,
            mode: editInput.maskMode,
            transparentRegion: editInput.selection,
          },
        }
      : {}),
    revision: revisionRecord.revision,
    ...(image.revisedPrompt ? { revisedPrompt: image.revisedPrompt } : {}),
  }
}

function getTableExtension(targetPath) {
  return path.extname(targetPath).toLowerCase().replace(/^\./, '')
}

function assertSupportedTablePath(targetPath) {
  const extension = getTableExtension(targetPath)
  if (!SUPPORTED_TABLE_EXTENSIONS.has(extension)) {
    throw new Error(
      'Supported table formats are .csv, .tsv, .xlsx, and .xls.',
    )
  }
  return extension
}

function getDefaultSheetName(targetPath) {
  return path.basename(targetPath, path.extname(targetPath)) || 'Sheet1'
}

function listWorkbookSheetNames(targetPath, extension) {
  if (extension === 'xlsx' || extension === 'xls') {
    const workbook = XLSX.readFile(targetPath)
    return workbook.SheetNames
  }

  return [getDefaultSheetName(targetPath)]
}

function getWorksheetColumns(worksheet) {
  const headerRows = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    blankrows: false,
    raw: false,
  })
  const firstRow = Array.isArray(headerRows[0]) ? headerRows[0] : []

  return firstRow
    .map((value) => (value == null ? '' : String(value).trim()))
    .filter(Boolean)
}

function readTableData(targetPath, options = {}) {
  const extension = assertSupportedTablePath(targetPath)
  const requestedSheet =
    typeof options.sheet === 'string' && options.sheet.trim() ? options.sheet.trim() : ''

  if (extension === 'csv' || extension === 'tsv') {
    const delimiter = extension === 'tsv' ? '\t' : ','
    const rawText = fs.readFileSync(targetPath, 'utf8')
    const parsed = Papa.parse(rawText, {
      header: true,
      delimiter,
      skipEmptyLines: 'greedy',
    })
    const rows = Array.isArray(parsed.data) ? parsed.data : []
    const columns = Array.isArray(parsed.meta.fields) ? parsed.meta.fields : []

    return {
      extension,
      sheetNames: [getDefaultSheetName(targetPath)],
      sheetName: getDefaultSheetName(targetPath),
      columns,
      rows,
    }
  }

  const workbook = XLSX.readFile(targetPath)
  const sheetNames = workbook.SheetNames
  const sheetName = requestedSheet || sheetNames[0]
  if (!sheetName || !sheetNames.includes(sheetName)) {
    throw new Error(
      requestedSheet
        ? `Sheet not found: ${requestedSheet}`
        : 'Workbook does not contain any sheets.',
    )
  }

  const worksheet = workbook.Sheets[sheetName]
  const rows = XLSX.utils.sheet_to_json(worksheet, {
    defval: null,
    raw: false,
  })
  const columns = getWorksheetColumns(worksheet)

  return {
    extension,
    sheetNames,
    sheetName,
    columns,
    rows,
  }
}

function serializeTableReadResult(targetPath, options = {}) {
  const absolutePath = resolveWorkspaceTargetPath(targetPath)
  const relativePath = getWorkspaceRelativePath(absolutePath)
  const maxRows = Number.isInteger(options.maxRows)
    ? Math.max(1, Math.min(options.maxRows, 1000))
    : DEFAULT_TABLE_MAX_ROWS
  const result = readTableData(absolutePath, options)
  const truncatedRows = result.rows.slice(0, maxRows)
  const payload = {
    path: relativePath,
    format: result.extension,
    sheetNames: result.sheetNames,
    sheetName: result.sheetName,
    columns: result.columns,
    rowCount: result.rows.length,
    truncated: result.rows.length > maxRows,
    rows: truncatedRows,
  }

  return {
    text: JSON.stringify(payload, null, 2),
    structuredContent: payload,
  }
}

function normalizeWritableTableRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('rows must be a non-empty array.')
  }

  const firstRow = rows[0]
  const isObjectRows =
    firstRow && typeof firstRow === 'object' && !Array.isArray(firstRow)

  if (isObjectRows) {
    const columns = []
    const seen = new Set()

    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        throw new Error('All rows must have the same structure.')
      }

      for (const key of Object.keys(row)) {
        if (!seen.has(key)) {
          seen.add(key)
          columns.push(key)
        }
      }
    }

    return {
      type: 'object',
      columns,
      rows,
    }
  }

  if (!Array.isArray(firstRow)) {
    throw new Error('rows must be an array of objects or an array of arrays.')
  }

  for (const row of rows) {
    if (!Array.isArray(row)) {
      throw new Error('All rows must have the same structure.')
    }
  }

  return {
    type: 'array',
    rows,
  }
}

function writeTableData({ path: requestedPath, rows, sheet, columns }) {
  const absolutePath = resolveWorkspaceTargetPath(requestedPath)
  const relativePath = getWorkspaceRelativePath(absolutePath)
  const extension = assertSupportedTablePath(absolutePath)
  const normalizedRows = normalizeWritableTableRows(rows)
  const targetSheetName =
    typeof sheet === 'string' && sheet.trim() ? sheet.trim() : getDefaultSheetName(absolutePath)

  fs.mkdirSync(path.dirname(absolutePath), { recursive: true })

  if (extension === 'csv' || extension === 'tsv') {
    const delimiter = extension === 'tsv' ? '\t' : ','
    const nextText =
      normalizedRows.type === 'object'
        ? Papa.unparse(normalizedRows.rows, {
            delimiter,
            columns: Array.isArray(columns) && columns.length > 0 ? columns : normalizedRows.columns,
          })
        : Papa.unparse(normalizedRows.rows, { delimiter })
    fs.writeFileSync(absolutePath, nextText, 'utf8')
  } else {
    const workbook = XLSX.utils.book_new()
    const worksheet =
      normalizedRows.type === 'object'
        ? XLSX.utils.json_to_sheet(normalizedRows.rows, {
            header:
              Array.isArray(columns) && columns.length > 0 ? columns : normalizedRows.columns,
          })
        : XLSX.utils.aoa_to_sheet(normalizedRows.rows)

    XLSX.utils.book_append_sheet(workbook, worksheet, targetSheetName)
    XLSX.writeFile(workbook, absolutePath, {
      bookType: extension === 'xls' ? 'biff8' : 'xlsx',
    })
  }

  return {
    path: relativePath,
    absolutePath,
    format: extension,
    sheetName: extension === 'csv' || extension === 'tsv' ? getDefaultSheetName(absolutePath) : targetSheetName,
    rowCount: rows.length,
  }
}

function keepOriginalLineEndings(updatedText, originalText) {
  const hasCrlf = originalText.includes('\r\n')
  const hasBareLf = /(^|[^\r])\n/.test(originalText)
  if (!hasCrlf || hasBareLf) {
    return updatedText
  }

  return updatedText.replace(/\n/g, '\r\n')
}

function toCompletedPatchResponse(result) {
  const statusLine =
    result.status === 'completed'
      ? `completed: ${result.output}`
      : `failed: ${result.output}`

  return {
    content: [{ type: 'text', text: statusLine }],
    structuredContent: result,
    isError: result.status !== 'completed',
  }
}

function parsePatchOperationInput(input) {
  if (input && typeof input === 'object' && input.operation) {
    const nested = patchOperationSchema.safeParse(input.operation)
    if (nested.success) {
      return nested.data
    }
  }

  const direct = patchOperationSchema.safeParse(input)
  if (direct.success) {
    return direct.data
  }

  const type =
    input && typeof input === 'object' && typeof input.type === 'string'
      ? input.type.trim()
      : ''
  if (!PATCH_OPERATION_TYPES.includes(type)) {
    throw new Error(
      'Invalid apply_patch payload. Provide either { operation } or direct { type, path, diff? } fields.',
    )
  }

  if (type === 'delete_file') {
    const parsedDelete = patchOperationSchema.safeParse({
      type,
      path: input?.path,
    })
    if (parsedDelete.success) {
      return parsedDelete.data
    }
  } else {
    const parsedChange = patchOperationSchema.safeParse({
      type,
      path: input?.path,
      diff: input?.diff,
    })
    if (parsedChange.success) {
      return parsedChange.data
    }
  }

  throw new Error('Invalid apply_patch payload. Required fields: type, path, and diff for create/update.')
}

function applyPatchOperation(operation) {
  const targetPath = resolvePatchTargetPath(operation.path)
  const relativePath = path.relative(WORKSPACE_ROOT, targetPath) || path.basename(targetPath)

  if (operation.type === 'create_file') {
    if (operation.diff.length > MAX_PATCH_DIFF_CHARS) {
      throw new Error(`operation.diff exceeds max size (${MAX_PATCH_DIFF_CHARS} chars).`)
    }

    if (fs.existsSync(targetPath)) {
      throw new Error(`File already exists: ${relativePath}`)
    }

    const nextText = applyDiff('', operation.diff, 'create')
    fs.mkdirSync(path.dirname(targetPath), { recursive: true })
    fs.writeFileSync(targetPath, nextText, 'utf8')

    return {
      status: 'completed',
      output: `created ${relativePath}`,
      operation: operation.type,
      path: operation.path,
      absolutePath: targetPath,
      bytesWritten: Buffer.byteLength(nextText, 'utf8'),
    }
  }

  if (operation.type === 'update_file') {
    if (operation.diff.length > MAX_PATCH_DIFF_CHARS) {
      throw new Error(`operation.diff exceeds max size (${MAX_PATCH_DIFF_CHARS} chars).`)
    }

    if (!fs.existsSync(targetPath)) {
      throw new Error(`File not found: ${relativePath}`)
    }

    const currentText = fs.readFileSync(targetPath, 'utf8')
    const normalizedCurrent = currentText.replace(/\r\n/g, '\n')
    const normalizedNext = applyDiff(normalizedCurrent, operation.diff, 'default')
    const nextText = keepOriginalLineEndings(normalizedNext, currentText)
    fs.writeFileSync(targetPath, nextText, 'utf8')

    return {
      status: 'completed',
      output: `updated ${relativePath}`,
      operation: operation.type,
      path: operation.path,
      absolutePath: targetPath,
      bytesWritten: Buffer.byteLength(nextText, 'utf8'),
    }
  }

  if (!fs.existsSync(targetPath)) {
    throw new Error(`File not found: ${relativePath}`)
  }

  const stat = fs.statSync(targetPath)
  if (stat.isDirectory()) {
    throw new Error(`Refusing to delete directory path: ${relativePath}`)
  }

  fs.rmSync(targetPath)
  return {
    status: 'completed',
    output: `deleted ${relativePath}`,
    operation: operation.type,
    path: operation.path,
    absolutePath: targetPath,
  }
}

if (process.platform === 'win32') {
  server.registerTool(
    'apply_patch',
    {
      title: 'Apply Patch',
      description:
        'Apply one OpenAI apply_patch operation (`create_file`, `update_file`, `delete_file`) against files under the current workspace root. This tool is available on Windows as a fallback when built-in patching is unreliable.',
      inputSchema: {
        operation: patchOperationSchema
          .optional()
          .describe('OpenAI apply_patch operation payload.'),
        type: z
          .enum(PATCH_OPERATION_TYPES)
          .optional()
          .describe('Optional direct operation type (instead of wrapping under `operation`).'),
        path: z
          .string()
          .optional()
          .describe('Optional direct operation path (instead of wrapping under `operation`).'),
        diff: z
          .string()
          .optional()
          .describe('V4A diff payload required for create_file and update_file.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (input) => {
      try {
        const operation = parsePatchOperationInput(input ?? {})
        const result = applyPatchOperation(operation)
        return toCompletedPatchResponse(result)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        return toCompletedPatchResponse({
          status: 'failed',
          output: message,
        })
      }
    },
  )
}

const transport = new StdioServerTransport()

server.connect(transport).catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
