export const DEFAULT_TALK_REDDIT_FEED_INSTRUCTIONS = `Find recent Reddit posts from people who are confused about using AI in their work.

Focus on communities and conversations about:

- Claude and Claude Cowork
- ChatGPT
- Practical AI workflows
- AI tool overload, clutter, and context problems

Prefer genuine questions, complaints, and descriptions of real problems. Avoid generic AI news, promotional posts, and broad technology discussions.

Keep the 15 strongest results.`

export const DEFAULT_TALK_GMAIL_INBOX_INSTRUCTIONS = `Show up to eight important unread emails from the last three days.

For each email, show the sender as the source, the subject as the title, a one-sentence summary, and the received time.

Prefer messages that appear to need a reply or contain a decision, request, deadline, or follow-up. Exclude newsletters, promotions, receipts, and automated notifications unless they require action.`

export const DEFAULT_TALK_GMAIL_STARRED_INSTRUCTIONS = `Show up to eight currently starred emails, ordered from newest to oldest.

For each email, show the sender as the source, the subject as the title, a one-sentence summary, and the received time.

Include only messages that are still starred. Do not include sent mail unless it also appears in the inbox.`

export const DEFAULT_TALK_GMAIL_ATTACHMENTS_INSTRUCTIONS = `Show up to eight emails from the last seven days that contain attachments, ordered from newest to oldest.

For each email, show the sender as the source, the subject as the title, a one-sentence summary that names the attachment files when available, and the received time.

Exclude inline signature images when the connection distinguishes them from attached files.`

export const DEFAULT_TALK_CALENDAR_INSTRUCTIONS = `Show my next eight calendar events over the coming seven days.

For each event, show the title, start time, end time, all-day state, location, description, and event URL when available.

Order events from soonest to latest. Exclude canceled events.`

export const DEFAULT_TALK_BREVO_CAMPAIGN_INSTRUCTIONS = `Show the latest performance for up to four recently sent email campaigns.

For each campaign show exactly these four values in this order: Sent, Delivered, Unique opens, and Unique clicks. Include a concise campaign name in each label.

Do not add campaign IDs, bounce counts, complaints, or dates.`

export const DEFAULT_TALK_POSTHOG_ACTIVITY_INSTRUCTIONS = `Show one group with exactly these three values for the current project: Visitors today, Events today, and Active users over the last seven days.

Use concise display-ready values. Do not add comparisons, percentages, or extra measurements.`

export const DEFAULT_TALK_YOUTUBE_CHANNEL_INSTRUCTIONS = `Show exactly these three values for my YouTube channel: Subscribers, Total views, and Published videos.

Use the authenticated user's channel. Preserve hidden subscriber counts as unavailable instead of estimating them. Use concise display-ready values and do not add historical growth because the connection only provides the current channel statistics.`

export const DEFAULT_TALK_YOUTUBE_UPLOADS_INSTRUCTIONS = `Show up to eight videos most recently published on my YouTube channel.

For each video, show the channel name as the source, video title as the title, a concise description as the summary, the public video URL, and the publication time. Include view, like, and comment counts when the connection returns them.

Order the videos from newest to oldest.`

export const DEFAULT_TALK_YOUTUBE_TOP_VIDEOS_INSTRUCTIONS = `Show the five most-viewed videos among the videos published on my YouTube channel during the last 90 days.

For each video, show the channel name as the source, video title as the title, a concise description as the summary, the public video URL, and the publication time. Include view, like, and comment counts when available.

Order the videos by view count from highest to lowest. Do not compare videos outside the requested 90-day period.`

export const DEFAULT_TALK_YOUTUBE_ACTIVITY_INSTRUCTIONS = `Show up to eight recent public activities from my YouTube channel.

Include video uploads, playlist additions, likes, and other channel activities returned by the connection. Show the channel name as the source, a concise activity title, useful context as the summary, a public URL when available, and the activity time.

Order activities from newest to oldest.`

export const DEFAULT_TALK_SHOPIFY_SALES_INSTRUCTIONS = `Show one value labeled Sales today for the current Shopify store.

Retrieve orders processed since the start of today in the store's local time and total their sales values in the store currency. Exclude canceled orders and preserve the currency returned by Shopify. Do not add order count or comparison values.`

export const DEFAULT_TALK_SHOPIFY_UNFULFILLED_INSTRUCTIONS = `Show up to eight open Shopify orders that still require fulfillment, ordered from oldest to newest.

For each order, show the customer name as the source when available, the order name or number as the title, and a concise summary containing the order total, payment status, fulfillment status, and age. Include the Shopify admin URL only when the connection returns a trustworthy URL.`

export const DEFAULT_TALK_SHOPIFY_RECENT_ORDERS_INSTRUCTIONS = `Show the eight most recent Shopify orders, ordered from newest to oldest.

For each order, show the customer name as the source when available, the order name or number as the title, and a concise summary containing the order total, payment status, and fulfillment status. Include the order creation time and Shopify admin URL when available.`

export const DEFAULT_TALK_INDUSTRY_NEWS_INSTRUCTIONS = `Find up to eight important news stories about practical AI products and how people are using AI at work.

For each story, show the publication as the source, the headline as the title, a one-sentence summary, the article URL, and the publication time when available.

Prefer substantive reporting from the last seven days. Exclude duplicate coverage, press-release rewrites, and generic opinion pieces.`


export const DEFAULT_TALK_GOOGLE_ANALYTICS_PAGEVIEWS_INSTRUCTIONS = `Show daily website pageviews for the last seven complete days from Google Analytics as one series labeled Pageviews.

Use the selected property and its reporting timezone. If multiple properties are available and none is selected, ask which property to use before configuring the widget.

Return one actual pageview count per day. Do not substitute users, sessions, or app screen views, add other measurements, or invent missing days.`

export const DEFAULT_TALK_GOOGLE_ADS_SPEND_INSTRUCTIONS = `Show total daily Google Ads spend across all campaigns in the selected advertising account for the last seven complete days as one series labeled Daily ad spend.

Use the account's reporting timezone and currency. Convert the returned cost units to normal currency amounts before submitting the daily values. If multiple accounts are available and none is selected, ask which account to use before configuring the widget.

Return one actual spend amount per day. Do not combine accounts with different currencies, add campaign breakdowns or other measurements, or invent missing days.`
