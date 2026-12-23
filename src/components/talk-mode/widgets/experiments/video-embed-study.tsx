import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { STATIC_COMPOSIO_CATEGORY_CATALOG } from '../../composio-static-catalog'
import { ExperimentFrame } from './visual-widget-parts'
import { buildVideoEmbedUrl, EMBED_TEST_VIDEOS, type EmbeddedVideo } from './video-embed-model'

function EmbeddedPlayer({ video }: { video: EmbeddedVideo }) {
  const [status, setStatus] = useState('Loading provider player')
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    function receive(event: MessageEvent) {
      if (event.source !== frame.current?.contentWindow || event.origin !== 'https://www.tiktok.com') return
      const message = event.data
      if (!message || typeof message !== 'object' || message['x-tiktok-player'] !== true) return
      if (message.type === 'onPlayerReady') setStatus('TikTok reports: player ready')
      if (message.type === 'onStateChange') setStatus(`TikTok playback state: ${message.value}`)
      if (message.type === 'onPlayerError') setStatus(`TikTok error: ${JSON.stringify(message.value)}`)
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [])
  return <>
    <iframe ref={frame} title={`${video.provider} embedded video`}
      src={buildVideoEmbedUrl(video, window.location.origin)}
      className="w-full bg-black" style={{ aspectRatio: video.provider === 'tiktok' ? '9 / 16' : '16 / 9', minHeight: 200, maxHeight: 570 }}
      allow="fullscreen; picture-in-picture; encrypted-media" allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
      sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
      onLoad={() => setStatus('Player document loaded. Playback is not yet verified.')} />
    <div className="px-5 py-3 text-[11px] text-[color:var(--talk-widget-secondary-text)]">
      <p role="status">{status}</p>
    </div>
  </>
}

export function VideoEmbedStudy() {
  const [index, setIndex] = useState(0)
  const video = EMBED_TEST_VIDEOS[index]
  const iconUrl = video.provider === 'youtube'
    ? STATIC_COMPOSIO_CATEGORY_CATALOG.integrations.youtube.logoUrl
    : `${import.meta.env.BASE_URL}icons/apps/tiktok.png`
  return <ExperimentFrame title="Embed playback test" iconUrl={iconUrl}>
    <div className="flex items-center justify-between gap-3 px-5 py-3">
      <p className="text-xs">{video.title}</p>
      <div className="flex shrink-0 items-center gap-2">
        <button className="vw-icon-button" aria-label="Previous embedded video" disabled={index === 0} onClick={() => setIndex(index - 1)}><ChevronLeft size={17} /></button>
        <span className="text-xs">{index + 1} / {EMBED_TEST_VIDEOS.length}</span>
        <button className="vw-icon-button" aria-label="Next embedded video" disabled={index === EMBED_TEST_VIDEOS.length - 1} onClick={() => setIndex(index + 1)}><ChevronRight size={17} /></button>
      </div>
    </div>
    <EmbeddedPlayer key={`${video.provider}:${video.id}`} video={video} />
  </ExperimentFrame>
}
