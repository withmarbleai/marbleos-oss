export type EmbeddedVideo = { provider: 'youtube' | 'tiktok'; id: string; title: string }

export const EMBED_TEST_VIDEOS: EmbeddedVideo[] = [
  { provider: 'youtube', id: 'M7lc1UVf-VE', title: 'YouTube IFrame API example' },
  { provider: 'tiktok', id: '6718335390845095173', title: 'TikTok developer documentation example' },
  { provider: 'youtube', id: 'aqz-KE-bpKQ', title: 'Big Buck Bunny - Blender Foundation' },
]

export function buildVideoEmbedUrl(video: EmbeddedVideo, origin: string) {
  if (video.provider === 'youtube') {
    if (!/^[A-Za-z0-9_-]{11}$/.test(video.id)) throw new Error('Invalid YouTube video ID')
    const url = new URL(`https://www.youtube.com/embed/${video.id}`)
    url.search = new URLSearchParams({ autoplay: '0', playsinline: '1', controls: '1', enablejsapi: '1' }).toString()
    if (/^https?:\/\//.test(origin)) url.searchParams.set('origin', new URL(origin).origin)
    return url.href
  }
  if (video.provider !== 'tiktok' || !/^\d{15,25}$/.test(video.id)) throw new Error('Invalid TikTok video ID')
  return `https://www.tiktok.com/player/v1/${video.id}?autoplay=0&controls=1&description=0&music_info=0`
}
