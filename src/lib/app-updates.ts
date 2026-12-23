import { parseChangelogMarkdown } from '../../shared/changelog.js'

function getReleaseUrl(version: string) {
  return 'https://api.github.com/repos/withmarbleai/marbleos-oss/releases/tags/v' + encodeURIComponent(version)
}

type ChangelogEntry = {
  markdown: string
  updatePrompt: string | null
}

export async function fetchChangelogEntryForVersion(
  version: string,
): Promise<ChangelogEntry | null> {
  try {
    const response = await fetch(getReleaseUrl(version))

    if (response.status === 404 || !response.ok) {
      return null
    }

    const release = await response.json()
    if (typeof release.body !== 'string' || !release.body.trim()) {
      return null
    }
    const parsed = parseChangelogMarkdown(release.body)
    return {
      markdown: parsed.body,
      updatePrompt: parsed.metadata.updatePrompt,
    }
  } catch {
    return null
  }
}

export async function fetchChangelogForVersion(version: string): Promise<string | null> {
  const entry = await fetchChangelogEntryForVersion(version)
  return entry?.markdown ?? null
}

export function resolveChangelogAssetUrl(version: string, input: string): string | null {
  const normalized = input.trim()
  if (!normalized) {
    return null
  }

  if (/^(https?:|data:)/i.test(normalized)) {
    return normalized
  }

  if (normalized.startsWith('#')) {
    return null
  }

  try {
    const base = 'https://github.com/withmarbleai/marbleos-oss/releases/download/v' + encodeURIComponent(version) + '/'
    return new URL(normalized, base).toString()
  } catch {
    return null
  }
}
