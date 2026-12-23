export const CURATED_APIFY_MCP_TOOL_DESCRIPTIONS_BY_APP_ID = Object.freeze({
  'website-content-crawler': [
    'Read website pages and pull back clean text and markdown for research or content review.',
    'Use one crawl per site or section when possible: start from the site root or nearest shared parent URL, set maxDepth high enough to follow relevant links, and set maxItems high enough for the pages you need.',
    'Avoid duplicate same-site crawls such as crawling /about and /pricing separately when one crawl from the root or shared parent would discover both.',
  ].join(' '),
  'tiktok-scraper': [
    'Extract TikTok posts from hashtags, profiles, search queries, or direct post URLs.',
    'maxItems is the total number of posts to scrape across every hashtag, profile, search query, and post URL in one call. Use 1-50; Marble divides the total across the input sources.',
    'For broader research, run multiple focused calls instead of putting unrelated sources into one large scrape.',
    'Subtitle and transcript fetching is not exposed right now; use the returned post description, metrics, author, hashtags, and comment dataset link instead.',
    'Set commentsPerPost only when comments are needed; it defaults to 0 and accepts 0-250 comments per result.',
  ].join(' '),
  'instagram-scraper': [
    'For most Instagram research, start with search-based discovery before choosing hashtags or posts. Use search_posts to explore a topic and discover with searchType hashtag, user, or place to find current sources. Inspect relevance, then use returned sources or hashtags from retrieved posts for subsequent scraping. Do not invent relevant hashtags, accounts, or URLs from memory. Skip discovery when the user supplies exact hashtags, accounts, or URLs to read.',
    'Use operation hashtag_posts with exact hashtags for posts/reels, not run hashtag search. It does not support date filters; inspect timestamps.',
    'Use operation search_posts with search for topics: popular Reels, not an exhaustive search; not guaranteed to be recent. Separate topics with commas.',
    'Use operation reels with usernames or directUrls for known profiles/reels, transcripts, downloads, share counts, and pinned/trial controls.',
    'Use operation hashtag_analytics with hashtags for popularity and related tags; latest/top posts are optional samples.',
    'Use operation run for other source-specific work: profiles, places, direct posts, comments, mentions, or stories.',
    'Paid extras are off by default; request only when needed. Transcripts cover spoken audio, not visuals. Text fields are returned in full. maxItems is 1-50 total results across sources; analytics counts hashtags, not nested samples.',
  ].join(' '),
  linkedin: [
    'Search LinkedIn posts, pull profile or company posts, enrich known profiles, discover profiles by title/location/company filters, discover companies by LinkedIn-native firm filters, and list employees at known companies.',
    'For lead discovery, prefer profile_search for people-first searches, company_search for firm-first searches, and company_employees after you have company URLs or names.',
    'For profile_search and company_search company size filters, pass LinkedIn size codes only: A=Self-employed, B=1-10, C=11-50, D=51-200, E=201-500, F=501-1000, G=1001-5000, H=5001-10000, I=10001+.',
    'For owner/founder/principal searches, prefer currentJobTitles plus seniorityLevelIds ["320"] instead of trying to express ownership with generic keywords only.',
  ].join(' '),
})

export const CURATED_APIFY_TOOL_EXAMPLES_BY_APP_ID = Object.freeze({
  'google-maps-scraper': Object.freeze([
    Object.freeze({
      label: 'Coffee shops',
      prompt:
        'Use Google Maps Scraper to find 10 coffee shops in San Francisco with ratings, websites, and hours.',
    }),
    Object.freeze({
      label: 'Dentists nearby',
      prompt:
        'Use Google Maps Scraper to find 5 dentists in Austin, Texas with addresses and phone numbers.',
    }),
  ]),
  'website-content-crawler': Object.freeze([
    Object.freeze({
      label: 'Crawl docs',
      prompt:
        'Use Website Reader to read https://docs.apify.com/ and summarize the first few pages.',
    }),
    Object.freeze({
      label: 'Prep a site for RAG',
      prompt:
        'Use Website Reader to pull the top pages from a documentation site and return concise markdown previews.',
    }),
  ]),
  'google-search-results': Object.freeze([
    Object.freeze({
      label: 'Search the web',
      prompt:
        'Use Google Search Results to find the top results for "OpenAI API pricing" and summarize the best links.',
    }),
    Object.freeze({
      label: 'Competitor scan',
      prompt:
        'Use Google Search Results to collect the top search results for "best AI note taking tools" and compare them.',
    }),
  ]),
  'tiktok-scraper': Object.freeze([
    Object.freeze({
      label: 'Hashtag scan',
      prompt:
        'Use TikTok Scraper to pull 5 recent posts for the hashtag "booktok" and summarize the recurring themes.',
    }),
    Object.freeze({
      label: 'Profile videos',
      prompt:
        'Use TikTok Scraper to pull the latest 5 videos from a TikTok profile and summarize what the creator posts about.',
    }),
  ]),
  'instagram-scraper': Object.freeze([
    Object.freeze({
      label: 'Profile posts',
      prompt:
        'Use Instagram Scraper to pull recent posts from an Instagram profile URL.',
    }),
    Object.freeze({
      label: 'Topic search',
      prompt:
        'Use Instagram to search for posts about sustainable travel and summarize the themes in the popular Reels returned.',
    }),
    Object.freeze({
      label: 'Hashtag posts',
      prompt:
        'Use Instagram to pull posts from the bookstagram hashtag and summarize the recurring themes.',
    }),
  ]),
  pinterest: Object.freeze([
    Object.freeze({
      label: 'Trend search',
      prompt:
        'Use Pinterest Scraper to find recent pins for "modern coffee shop interiors" and summarize the recurring visual themes.',
    }),
    Object.freeze({
      label: 'Board research',
      prompt:
        'Use Pinterest Scraper to pull pins from a Pinterest board URL and summarize the design patterns.',
    }),
  ]),
  linkedin: Object.freeze([
    Object.freeze({
      label: 'Market signals',
      prompt:
        'Use LinkedIn to search posts about retail development in Las Vegas and summarize the companies or developers mentioned.',
    }),
    Object.freeze({
      label: 'Company posts',
      prompt:
        'Use LinkedIn to pull recent posts from a LinkedIn company URL and summarize expansion signals.',
    }),
    Object.freeze({
      label: 'Profile details',
      prompt:
        'Use LinkedIn to enrich public profile details for a LinkedIn profile URL without email discovery.',
    }),
    Object.freeze({
      label: 'Profile search',
      prompt:
        'Use LinkedIn to find boutique consulting founders and principals in Toronto and Montreal, then summarize the strongest profile matches.',
    }),
    Object.freeze({
      label: 'Company search',
      prompt:
        'Use LinkedIn to find boutique consulting firms in Toronto and Montreal and summarize their company pages.',
    }),
  ]),
  reddit: Object.freeze([
    Object.freeze({
      label: 'Subreddit scan',
      prompt:
        'Use Reddit to scan hot posts from r/ProductManagement and summarize the recurring product work themes.',
    }),
    Object.freeze({
      label: 'Discussion search',
      prompt:
        'Use Reddit to search for recent posts about AI project management tools and summarize buyer complaints.',
    }),
    Object.freeze({
      label: 'Comment summary',
      prompt:
        'Use Reddit to pull comments from a Reddit post URL and summarize the main arguments or reactions.',
    }),
  ]),
})
