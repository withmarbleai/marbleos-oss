export type ReleaseChannel = 'development' | 'staging' | 'prod' | 'hotfix'

export const RELEASE_CHANNELS: ReleaseChannel[]

export function normalizeReleaseChannel(
  value: unknown,
  defaultChannel?: ReleaseChannel,
): ReleaseChannel

export function isReleaseChannel(value: unknown): value is ReleaseChannel
