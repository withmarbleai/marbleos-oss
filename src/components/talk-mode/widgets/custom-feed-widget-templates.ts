import { getCuratedApifyApp } from '../../../lib/curated-apify-apps'
import { STATIC_COMPOSIO_CATEGORY_CATALOG } from '../composio-static-catalog'
import { getComposioToolGroupId } from '../integration-picker-model'
import {
  DEFAULT_TALK_BREVO_CAMPAIGN_INSTRUCTIONS,
  DEFAULT_TALK_CALENDAR_INSTRUCTIONS,
  DEFAULT_TALK_GMAIL_ATTACHMENTS_INSTRUCTIONS,
  DEFAULT_TALK_GMAIL_INBOX_INSTRUCTIONS,
  DEFAULT_TALK_GMAIL_STARRED_INSTRUCTIONS,
  DEFAULT_TALK_GOOGLE_ANALYTICS_PAGEVIEWS_INSTRUCTIONS,
  DEFAULT_TALK_GOOGLE_ADS_SPEND_INSTRUCTIONS,
  DEFAULT_TALK_INDUSTRY_NEWS_INSTRUCTIONS,
  DEFAULT_TALK_POSTHOG_ACTIVITY_INSTRUCTIONS,
  DEFAULT_TALK_REDDIT_FEED_INSTRUCTIONS,
  DEFAULT_TALK_SHOPIFY_RECENT_ORDERS_INSTRUCTIONS,
  DEFAULT_TALK_SHOPIFY_SALES_INSTRUCTIONS,
  DEFAULT_TALK_SHOPIFY_UNFULFILLED_INSTRUCTIONS,
  DEFAULT_TALK_YOUTUBE_ACTIVITY_INSTRUCTIONS,
  DEFAULT_TALK_YOUTUBE_CHANNEL_INSTRUCTIONS,
  DEFAULT_TALK_YOUTUBE_TOP_VIDEOS_INSTRUCTIONS,
  DEFAULT_TALK_YOUTUBE_UPLOADS_INSTRUCTIONS,
} from '../prompts/custom-feed-widget-prompts'

export type TalkCustomWidgetTemplateCategory =
  'communication' | 'research' | 'analytics'

export type TalkCustomWidgetTemplateConnection = {
  integration?: ComposioIntegrationDetail
  id: string
  candidateIds: string[]
  name: string
  iconUrl: string
}

export type TalkCustomWidgetTemplate = {
  id: string
  name: string
  description: string
  category: TalkCustomWidgetTemplateCategory
  featured: boolean
  searchTerms: string[]
  instructions: string
  display: CustomWidgetDisplay
  layout: CustomWidgetLayout
  connections: [TalkCustomWidgetTemplateConnection, ...TalkCustomWidgetTemplateConnection[]]
  sampleResult: CustomWidgetResult
}

export const TALK_CUSTOM_WIDGET_TEMPLATE_CATEGORIES: Array<{
  id: TalkCustomWidgetTemplateCategory
  name: string
}> = [
  { id: 'communication', name: 'Communication' },
  { id: 'research', name: 'Research' },
  { id: 'analytics', name: 'Analytics' },
]

function getComposioTemplateConnection(toolkitSlug: string) {
  const definition = STATIC_COMPOSIO_CATEGORY_CATALOG.integrations[toolkitSlug]
  if (!definition) {
    throw new Error(
      `The bundled integration catalog is missing ${toolkitSlug}.`,
    )
  }

  return {
    id: getComposioToolGroupId(toolkitSlug),
    candidateIds: [
      getComposioToolGroupId(toolkitSlug),
      `mcp_${toolkitSlug}`,
      toolkitSlug,
    ],
    name: definition.name,
    iconUrl: definition.logoUrl,
  }
}

const reddit = getCuratedApifyApp('reddit')
const gmailConnection = getComposioTemplateConnection('gmail')
const shopifyConnection = getComposioTemplateConnection('shopify')
const youtubeConnection = getComposioTemplateConnection('youtube')

export const TALK_REDDIT_FEED_CONNECTION_ID = reddit.groupId

const TEMPLATE_UPDATED_AT = '2026-01-01T00:00:00.000Z'
const CHART_SAMPLE_UPDATED_AT = '2026-09-09T00:00:00.000Z'
const CHART_SAMPLE_PERIOD = 'Sep 2 - 8, 2026'

function chartSamplePoints(values: number[]): CustomChartSeries['points'] {
  return values.map((value, index) => ({
    date: `2026-09-${String(index + 2).padStart(2, '0')}`,
    value,
    actions: [],
  }))
}

export const TALK_CUSTOM_WIDGET_TEMPLATES: TalkCustomWidgetTemplate[] = [
  {
    id: 'important-inbox',
    name: 'Important inbox',
    description: 'Keep messages that need a reply or decision within reach.',
    category: 'communication',
    featured: true,
    searchTerms: ['email', 'inbox', 'unread', 'reply', 'follow-up'],
    instructions: DEFAULT_TALK_GMAIL_INBOX_INSTRUCTIONS,
    display: 'feed',
    layout: 'feed-list',
    connections: [gmailConnection],
    sampleResult: {
      display: 'feed',
      updatedAt: TEMPLATE_UPDATED_AT,
      items: [
        {
          source: 'Nico Delgado',
          title: 'Launch review follow-up',
          summary: 'Three decisions need your input before Friday.',
          url: null,
          publishedAt: null,
          metrics: [],
          actions: ['Summarize decisions', 'Draft response'],
        },
        {
          source: 'Maya Chen',
          title: 'Customer interview notes',
          summary: 'New feedback from this morning is ready to review.',
          url: null,
          publishedAt: null,
          metrics: [],
          actions: ['Summarize feedback', 'List recurring themes'],
        },
      ],
    },
  },
  {
    id: 'starred-email',
    name: 'Starred email',
    description: 'Keep the messages you marked as important close at hand.',
    category: 'communication',
    featured: false,
    searchTerms: ['gmail', 'email', 'inbox', 'starred', 'important'],
    instructions: DEFAULT_TALK_GMAIL_STARRED_INSTRUCTIONS,
    display: 'feed',
    layout: 'feed-list',
    connections: [gmailConnection],
    sampleResult: {
      display: 'feed',
      updatedAt: TEMPLATE_UPDATED_AT,
      items: [
        {
          source: 'Priya Shah',
          title: 'Q4 planning notes',
          summary: 'The draft plan is ready for your comments before Thursday.',
          url: null,
          publishedAt: null,
          metrics: [],
          actions: ['Summarize planning notes', 'Draft a reply'],
        },
        {
          source: 'Devon Brooks',
          title: 'Partnership proposal',
          summary: 'A revised proposal includes the terms discussed yesterday.',
          url: null,
          publishedAt: null,
          metrics: [],
          actions: ['Summarize the proposal', 'List changed terms'],
        },
      ],
    },
  },
  {
    id: 'recent-email-attachments',
    name: 'Recent attachments',
    description: 'See the files that recently arrived in your inbox.',
    category: 'communication',
    featured: false,
    searchTerms: ['gmail', 'email', 'attachments', 'files', 'documents'],
    instructions: DEFAULT_TALK_GMAIL_ATTACHMENTS_INSTRUCTIONS,
    display: 'feed',
    layout: 'feed-list',
    connections: [gmailConnection],
    sampleResult: {
      display: 'feed',
      updatedAt: TEMPLATE_UPDATED_AT,
      items: [
        {
          source: 'Morgan Lee',
          title: 'September invoice',
          summary: 'Attached: invoice-september.pdf',
          url: null,
          publishedAt: null,
          metrics: [],
          actions: ['Summarize the invoice', 'Extract payment details'],
        },
        {
          source: 'Alex Rivera',
          title: 'Research interview notes',
          summary: 'Attached: interview-notes.docx and recording.txt',
          url: null,
          publishedAt: null,
          metrics: [],
          actions: ['Summarize the notes', 'List recurring themes'],
        },
      ],
    },
  },
  {
    id: 'upcoming-schedule',
    name: 'Upcoming schedule',
    description: 'See the meetings and events coming up this week.',
    category: 'communication',
    featured: true,
    searchTerms: ['calendar', 'schedule', 'meetings', 'events', 'week'],
    instructions: DEFAULT_TALK_CALENDAR_INSTRUCTIONS,
    display: 'calendar',
    layout: 'calendar-agenda',
    connections: [getComposioTemplateConnection('googlecalendar')],
    sampleResult: {
      display: 'calendar',
      updatedAt: TEMPLATE_UPDATED_AT,
      events: [
        {
          title: 'Daily team sync',
          startsAt: '2026-01-01T11:00:00.000Z',
          endsAt: '2026-01-01T11:30:00.000Z',
          allDay: false,
          location: 'Video call',
          description: 'Daily priorities and blockers',
          url: null,
          actions: ['View meeting details', 'Check attendee list'],
        },
        {
          title: 'Product review',
          startsAt: '2026-01-02T14:30:00.000Z',
          endsAt: '2026-01-02T15:30:00.000Z',
          allDay: false,
          location: 'Studio',
          description: 'Review the latest product direction',
          url: null,
          actions: ['View meeting details', 'Review meeting agenda'],
        },
      ],
    },
  },
  {
    id: 'reddit-discussions',
    name: 'Community discussions',
    description: 'Track real questions and problems people share on Reddit.',
    category: 'research',
    featured: true,
    searchTerms: ['reddit', 'community', 'discussions', 'questions', 'social'],
    instructions: DEFAULT_TALK_REDDIT_FEED_INSTRUCTIONS,
    display: 'feed',
    layout: 'feed-list',
    connections: [{
      id: TALK_REDDIT_FEED_CONNECTION_ID,
      candidateIds: [TALK_REDDIT_FEED_CONNECTION_ID, 'mcp_reddit'],
      name: reddit.groupName,
      iconUrl: reddit.iconPath,
    }],
    sampleResult: {
      display: 'feed',
      updatedAt: TEMPLATE_UPDATED_AT,
      items: [
        {
          source: 'r/ChatGPT',
          title: 'How are people actually using AI at work?',
          summary: 'A discussion about practical workflows and daily friction.',
          url: null,
          publishedAt: null,
          metrics: [
            { kind: 'score', label: 'Upvotes', value: 124 },
            { kind: 'comments', label: 'Comments', value: 38 },
          ],
          actions: ['Summarize discussion', 'List practical uses'],
        },
        {
          source: 'r/ClaudeAI',
          title: 'What finally made agents useful for you?',
          summary: 'People compare the setups that saved them meaningful time.',
          url: null,
          publishedAt: null,
          metrics: [],
          actions: ['Summarize useful setups', 'Compare recommended tools'],
        },
      ],
    },
  },
  {
    id: 'industry-news',
    name: 'Industry news',
    description: 'Follow substantive news about AI products and work.',
    category: 'research',
    featured: true,
    searchTerms: ['news', 'industry', 'research', 'articles', 'web'],
    instructions: DEFAULT_TALK_INDUSTRY_NEWS_INSTRUCTIONS,
    display: 'feed',
    layout: 'feed-list',
    connections: [{
      id: '__builtin_web_search',
      candidateIds: ['__builtin_web_search', 'mcp_google_search'],
      name: 'Web Search',
      iconUrl: 'icons/web-search.svg',
    }],
    sampleResult: {
      display: 'feed',
      updatedAt: TEMPLATE_UPDATED_AT,
      items: [
        {
          source: 'Tech publication',
          title: 'A new way teams are putting agents to work',
          summary: 'The latest product changes and what they mean in practice.',
          url: null,
          publishedAt: null,
          metrics: [],
          actions: ['Explain practical impact', 'Find related coverage'],
        },
        {
          source: 'Business publication',
          title: 'Small teams rethink repetitive knowledge work',
          summary: 'A closer look at adoption beyond engineering teams.',
          url: null,
          publishedAt: null,
          metrics: [],
          actions: ['Summarize adoption examples', 'List reported outcomes'],
        },
      ],
    },
  },
  {
    id: 'campaign-performance',
    name: 'Campaign performance',
    description: 'Compare delivery, opens, and clicks across recent campaigns.',
    category: 'analytics',
    featured: true,
    searchTerms: ['email', 'campaigns', 'delivery', 'opens', 'clicks'],
    instructions: DEFAULT_TALK_BREVO_CAMPAIGN_INSTRUCTIONS,
    display: 'numbers-grid',
    layout: 'numbers-grid',
    connections: [getComposioTemplateConnection('brevo')],
    sampleResult: {
      display: 'numbers-grid',
      updatedAt: TEMPLATE_UPDATED_AT,
      values: [
        {
          label: 'Sent',
          value: '1.2K',
          detail: null,
          actions: ['View recipients', 'Check delivery gaps'],
        },
        {
          label: 'Delivered',
          value: '1.1K',
          detail: null,
          actions: ['Explain delivery gap', 'View failed deliveries'],
        },
        {
          label: 'Opens',
          value: '624',
          detail: null,
          actions: ['View openers', 'Explain open rate'],
        },
        {
          label: 'Clicks',
          value: '189',
          detail: null,
          actions: ['View clicked links', 'Find top clickers'],
        },
      ],
    },
  },
  {
    id: 'site-activity',
    name: 'Site activity',
    description: 'Keep the most important product activity numbers visible.',
    category: 'analytics',
    featured: true,
    searchTerms: ['analytics', 'product', 'visitors', 'events', 'active users'],
    instructions: DEFAULT_TALK_POSTHOG_ACTIVITY_INSTRUCTIONS,
    display: 'numbers',
    layout: 'numbers-highlight',
    connections: [getComposioTemplateConnection('posthog')],
    sampleResult: {
      display: 'numbers',
      updatedAt: TEMPLATE_UPDATED_AT,
      groups: [
        {
          title: 'Current project',
          values: [
            {
              label: 'Visitors today',
              value: '842',
              actions: ['Show traffic sources', 'Show daily breakdown'],
            },
            {
              label: 'Events today',
              value: '12.4K',
              actions: ['List common events', 'Show event trends'],
            },
            {
              label: '7-day active users',
              value: '3.1K',
              actions: ['Compare prior week', 'Show daily activity'],
            },
          ],
        },
      ],
    },
  },
  {
    id: 'google-analytics-pageviews',
    name: 'Daily pageviews',
    description: 'See how traffic to your website changes from day to day.',
    category: 'analytics',
    featured: true,
    searchTerms: ['google analytics', 'ga4', 'pageviews', 'website', 'traffic', 'daily', 'line chart'],
    instructions: DEFAULT_TALK_GOOGLE_ANALYTICS_PAGEVIEWS_INSTRUCTIONS,
    display: 'line-charts',
    layout: 'line-charts',
    connections: [getComposioTemplateConnection('google_analytics')],
    sampleResult: {
      display: 'line-charts',
      updatedAt: CHART_SAMPLE_UPDATED_AT,
      series: [{
        label: 'Pageviews',
        periodLabel: CHART_SAMPLE_PERIOD,
        currency: null,
        actions: [],
        points: chartSamplePoints([840, 960, 1120, 1050, 1380, 1540, 1720]),
      }],
    },
  },
  {
    id: 'google-ads-daily-spend',
    name: 'Daily ad spend',
    description: 'Keep an eye on how much you spend on Google Ads each day.',
    category: 'analytics',
    featured: true,
    searchTerms: ['google ads', 'advertising', 'campaigns', 'cost', 'spend', 'daily', 'bar chart'],
    instructions: DEFAULT_TALK_GOOGLE_ADS_SPEND_INSTRUCTIONS,
    display: 'bar-chart',
    layout: 'bar-chart',
    connections: [getComposioTemplateConnection('googleads')],
    sampleResult: {
      display: 'bar-chart',
      updatedAt: CHART_SAMPLE_UPDATED_AT,
      series: {
        label: 'Daily ad spend',
        periodLabel: CHART_SAMPLE_PERIOD,
        currency: 'USD',
        actions: [],
        points: chartSamplePoints([42.50, 48.20, 45.80, 63.40, 52.10, 49.70, 55.30]),
      },
    },
  },
  {
    id: 'youtube-channel-snapshot',
    name: 'YouTube channel snapshot',
    description:
      'Keep your current subscribers, views, and video count visible.',
    category: 'analytics',
    featured: true,
    searchTerms: ['youtube', 'channel', 'subscribers', 'views', 'videos'],
    instructions: DEFAULT_TALK_YOUTUBE_CHANNEL_INSTRUCTIONS,
    display: 'numbers-grid',
    layout: 'numbers-grid',
    connections: [youtubeConnection],
    sampleResult: {
      display: 'numbers-grid',
      updatedAt: TEMPLATE_UPDATED_AT,
      values: [
        {
          label: 'Subscribers',
          value: '24.8K',
          detail: null,
          actions: ['Explain subscriber count', 'Check channel details'],
        },
        {
          label: 'Total views',
          value: '1.7M',
          detail: null,
          actions: ['Explain total views', 'Find top videos'],
        },
        {
          label: 'Published videos',
          value: '146',
          detail: null,
          actions: ['Show recent videos', 'Review channel activity'],
        },
      ],
    },
  },
  {
    id: 'youtube-recent-uploads',
    name: 'Recent YouTube uploads',
    description: 'See your latest published videos and their engagement.',
    category: 'analytics',
    featured: false,
    searchTerms: ['youtube', 'recent', 'uploads', 'videos', 'engagement'],
    instructions: DEFAULT_TALK_YOUTUBE_UPLOADS_INSTRUCTIONS,
    display: 'feed',
    layout: 'feed-list',
    connections: [youtubeConnection],
    sampleResult: {
      display: 'feed',
      updatedAt: TEMPLATE_UPDATED_AT,
      items: [
        {
          source: 'Studio Notes',
          title: 'How we plan a product launch',
          summary:
            'A practical look at the planning process behind our latest launch.',
          url: null,
          publishedAt: null,
          metrics: [
            { kind: 'views', label: 'Views', value: 18400 },
            { kind: 'likes', label: 'Likes', value: 1260 },
            { kind: 'comments', label: 'Comments', value: 84 },
          ],
          actions: ['Summarize viewer response', 'Review recent comments'],
        },
        {
          source: 'Studio Notes',
          title: 'Three lessons from customer interviews',
          summary: 'What changed after listening to a month of customer calls.',
          url: null,
          publishedAt: null,
          metrics: [
            { kind: 'views', label: 'Views', value: 12700 },
            { kind: 'likes', label: 'Likes', value: 910 },
            { kind: 'comments', label: 'Comments', value: 61 },
          ],
          actions: ['Summarize viewer response', 'Compare recent videos'],
        },
      ],
    },
  },
  {
    id: 'youtube-top-videos',
    name: 'Top YouTube videos',
    description: 'See which recent videos earned the most views.',
    category: 'analytics',
    featured: false,
    searchTerms: ['youtube', 'top', 'videos', 'views', 'performance'],
    instructions: DEFAULT_TALK_YOUTUBE_TOP_VIDEOS_INSTRUCTIONS,
    display: 'feed',
    layout: 'feed-list',
    connections: [youtubeConnection],
    sampleResult: {
      display: 'feed',
      updatedAt: TEMPLATE_UPDATED_AT,
      items: [
        {
          source: 'Studio Notes',
          title: 'The workflow that saved us ten hours',
          summary: "A walkthrough of the team's most useful weekly automation.",
          url: null,
          publishedAt: null,
          metrics: [
            { kind: 'views', label: 'Views', value: 86400 },
            { kind: 'likes', label: 'Likes', value: 5400 },
            { kind: 'comments', label: 'Comments', value: 312 },
          ],
          actions: ['Explain video performance', 'Compare engagement rates'],
        },
        {
          source: 'Studio Notes',
          title: 'What customers actually asked for',
          summary: 'The unexpected themes that emerged from product feedback.',
          url: null,
          publishedAt: null,
          metrics: [
            { kind: 'views', label: 'Views', value: 63100 },
            { kind: 'likes', label: 'Likes', value: 3900 },
            { kind: 'comments', label: 'Comments', value: 247 },
          ],
          actions: ['Explain video performance', 'Summarize viewer response'],
        },
      ],
    },
  },
  {
    id: 'youtube-channel-activity',
    name: 'YouTube channel activity',
    description:
      'Follow recent uploads, playlist additions, and channel activity.',
    category: 'analytics',
    featured: false,
    searchTerms: ['youtube', 'channel', 'activity', 'uploads', 'playlists'],
    instructions: DEFAULT_TALK_YOUTUBE_ACTIVITY_INSTRUCTIONS,
    display: 'feed',
    layout: 'feed-list',
    connections: [youtubeConnection],
    sampleResult: {
      display: 'feed',
      updatedAt: TEMPLATE_UPDATED_AT,
      items: [
        {
          source: 'Studio Notes',
          title: 'Published a new product walkthrough',
          summary: 'The video is now available on the channel.',
          url: null,
          publishedAt: null,
          metrics: [],
          actions: ['Show video details', 'Review early engagement'],
        },
        {
          source: 'Studio Notes',
          title: 'Added a video to Customer Stories',
          summary: 'A recent interview was added to the public playlist.',
          url: null,
          publishedAt: null,
          metrics: [],
          actions: ['Show playlist details', 'List playlist videos'],
        },
      ],
    },
  },
  {
    id: 'shopify-sales-today',
    name: 'Shopify sales today',
    description: "Keep the value of today's processed orders visible.",
    category: 'analytics',
    featured: true,
    searchTerms: ['shopify', 'sales', 'revenue', 'orders', 'today'],
    instructions: DEFAULT_TALK_SHOPIFY_SALES_INSTRUCTIONS,
    display: 'numbers',
    layout: 'numbers-highlight',
    connections: [shopifyConnection],
    sampleResult: {
      display: 'numbers',
      updatedAt: TEMPLATE_UPDATED_AT,
      groups: [
        {
          title: 'Today',
          values: [
            {
              label: 'Sales today',
              value: '$2,840',
              actions: ['Show included orders', 'Explain sales total'],
            },
          ],
        },
      ],
    },
  },
  {
    id: 'shopify-unfulfilled-orders',
    name: 'Unfulfilled Shopify orders',
    description: 'Keep the open orders that still need shipping in view.',
    category: 'analytics',
    featured: false,
    searchTerms: ['shopify', 'orders', 'unfulfilled', 'shipping', 'operations'],
    instructions: DEFAULT_TALK_SHOPIFY_UNFULFILLED_INSTRUCTIONS,
    display: 'feed',
    layout: 'feed-list',
    connections: [shopifyConnection],
    sampleResult: {
      display: 'feed',
      updatedAt: TEMPLATE_UPDATED_AT,
      items: [
        {
          source: 'Taylor Morgan',
          title: 'Order #1842',
          summary: '$148.00, paid, unfulfilled for two days.',
          url: null,
          publishedAt: null,
          metrics: [],
          actions: ['Show order details', 'Check fulfillment items'],
        },
        {
          source: 'Jordan Kim',
          title: 'Order #1847',
          summary: '$86.50, paid, partially fulfilled.',
          url: null,
          publishedAt: null,
          metrics: [],
          actions: ['Show order details', 'Check remaining items'],
        },
      ],
    },
  },
  {
    id: 'shopify-recent-orders',
    name: 'Recent Shopify orders',
    description: 'See new orders with their payment and fulfillment status.',
    category: 'analytics',
    featured: false,
    searchTerms: ['shopify', 'orders', 'customers', 'sales', 'recent'],
    instructions: DEFAULT_TALK_SHOPIFY_RECENT_ORDERS_INSTRUCTIONS,
    display: 'feed',
    layout: 'feed-list',
    connections: [shopifyConnection],
    sampleResult: {
      display: 'feed',
      updatedAt: TEMPLATE_UPDATED_AT,
      items: [
        {
          source: 'Jamie Park',
          title: 'Order #1853',
          summary: '$214.00, paid and ready for fulfillment.',
          url: null,
          publishedAt: null,
          metrics: [],
          actions: ['Show order details', 'List purchased items'],
        },
        {
          source: 'Sam Wilson',
          title: 'Order #1852',
          summary: '$72.00, payment pending and unfulfilled.',
          url: null,
          publishedAt: null,
          metrics: [],
          actions: ['Show order details', 'Explain payment status'],
        },
      ],
    },
  },
]

export function getTalkCustomWidgetTemplate(templateId: string) {
  return (
    TALK_CUSTOM_WIDGET_TEMPLATES.find(
      (template) => template.id === templateId,
    ) ?? null
  )
}

export function getTalkCustomWidgetTemplatesForConnection(
  connectionId: string,
) {
  return TALK_CUSTOM_WIDGET_TEMPLATES.filter(
    (template) => template.connections.some((connection) => connection.id === connectionId),
  )
}

export function searchTalkCustomWidgetTemplates(query: string) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) {
    return TALK_CUSTOM_WIDGET_TEMPLATES
  }

  return TALK_CUSTOM_WIDGET_TEMPLATES.filter((template) => {
    const searchableText = [
      template.name,
      template.description,
      ...template.connections.map((connection) => connection.name),
      template.category,
      ...template.searchTerms,
    ]
      .join(' ')
      .toLowerCase()
    return terms.every((term) => searchableText.includes(term))
  })
}
