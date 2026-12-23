// Static design fixtures. These are not live results or production schemas.
export type TrendPoint = { label: string; value: number }

export type TrendSeries = {
  id: string
  label: string
  format: 'number' | 'currency'
  aggregation: 'latest' | 'sum'
  chartCaption: string
  points: TrendPoint[]
  previous: number
  comparisonLabel: string
}

const intervalLabel = (index: number) => new Date(Date.UTC(2026, 7, 9 + index * 2))
  .toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

export const GROWTH_SERIES: TrendSeries[] = [
  {
    id: 'subscribers', label: 'Subscribers', format: 'number', previous: 11480,
    aggregation: 'latest', chartCaption: 'Total subscribers at each measurement',
    comparisonLabel: 'vs Aug 7',
    points: [11480, 11550, 11510, 11620, 11700, 11680, 11820, 11870, 11820, 11950, 12090, 12030, 12210, 12400]
      .map((value, index) => ({ label: intervalLabel(index), value })),
  },
  {
    id: 'views', label: 'Views', format: 'number', previous: 179400,
    aggregation: 'sum', chartCaption: 'Views per two-day interval',
    comparisonLabel: 'vs previous 28 days',
    points: [8200, 10100, 9400, 13200, 14600, 12300, 16800, 19100, 17300, 21000, 20800, 18500, 24100, 25200]
      .map((value, index) => ({ label: intervalLabel(index), value })),
  },
]

export type VideoSample = {
  id: string
  title: string
  creator: string
  image: string
  duration: string
  views: number
  retention: number
  likes: number
  caption: string
}

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`

export const VIDEO_SAMPLES: VideoSample[] = [
  {
    id: 'flowers', title: 'A little shop, a very busy morning',
    creator: '@petalandstem', image: asset('images/flower-shop-smb.jpeg'),
    duration: '0:42', views: 48200, retention: 62, likes: 3100,
    caption: 'From the first delivery to the last bouquet. A morning behind the counter.',
  },
  {
    id: 'desk', title: 'The five-minute Friday reset',
    creator: '@workflowswithmaya', image: asset('images/person-on-pc.jpeg'),
    duration: '0:58', views: 31700, retention: 78, likes: 2400,
    caption: 'Close the tabs. Clear the desk. Leave a little room for Monday.',
  },
  {
    id: 'site', title: 'One small change to the daily walkthrough',
    creator: '@buildwithalex', image: asset('images/construction-ipad.jpeg'),
    duration: '1:12', views: 26400, retention: 54, likes: 1800,
    caption: 'How a shared checklist keeps a whole crew moving together.',
  },
]

export const PRODUCT_SAMPLES = [
  { label: 'Everyday tote', detail: '96 orders', value: 3840 },
  { label: 'Studio notebook', detail: '84 orders', value: 2520 },
  { label: 'Ceramic cup', detail: '61 orders', value: 2135 },
  { label: 'Desk tray', detail: '38 orders', value: 1520 },
]

export const SALES_POINTS: TrendPoint[] = [
  { label: 'Mon', value: 820 }, { label: 'Tue', value: 1240 },
  { label: 'Wed', value: 980 }, { label: 'Thu', value: 1680 },
  { label: 'Fri', value: 1420 }, { label: 'Sat', value: 2210 },
  { label: 'Sun', value: 1840 },
]
