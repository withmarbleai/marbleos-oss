export const METRIC_TREND_GUIDANCE = `For daily charts, the headline is the sum of the shown daily values. The trend
badge is the percentage change from the first plotted daily value to the last:
(last - first) / first * 100. It does not compare totals from different periods.
A single point has no trend; a zero first value has no percentage change.
The badge is derived from the plotted points and needs no previous-period query.
Ignore legacy history.comparison values when explaining this badge.`

export const METRIC_PRESENTATION_GUIDANCE = `Select Numbers grid (numbers-grid) for related labeled values with optional details.
Select Bar chart (bar-chart) for one daily series, or Line charts (line-charts)
for one or more daily series. Each format uses its matching layout ID.
Marble controls columns and chart presentation. Choose the measurements, not their arrangement.
Keep plain values together; use separate widgets when both numbers and charts are requested.
The old Metrics format is only supported for existing saved widgets.
${METRIC_TREND_GUIDANCE}`

export const METRIC_HISTORY_INSTRUCTIONS = `A metric can instead have numeric daily history. Use this form in the same
groups[].metrics array, without the scalar value or detail fields:
{"label":"Spend before credits","actions":["Explain spend total","Compare previous period"],"history":{"aggregation":"sum","periodLabel":"Sep 2 - 3, 2026","currency":"USD","comparison":null,"points":[{"date":"2026-09-02","value":7.14,"actions":["Break down services","Explain daily spend"]},{"date":"2026-09-03","value":11.34,"actions":["Break down services","Compare previous day"]}]},"presentation":{"chart":"bar","highlight":"highest"}}

- presentation is {"chart":"line"} or {"chart":"bar","highlight":"highest"}
  or {"chart":"bar","highlight":"clicked"} or {"chart":"bar","highlight":"latest"}.
  Latest emphasizes the most recent date. Highest emphasizes the largest
  positive value, including ties, without claiming an anomaly. Clicked
  emphasizes the user's local selection. Use highest unless the user requests
  clicked or latest. Never return a clicked index or any CSS, color, or component name.
- history.points contains at most 31 unique ascending ISO dates with finite,
  nonnegative numeric values. Return actual daily additive quantities, such as
  pageviews, download clicks, orders, or daily spend. Do not use cumulative
  totals, rates, balances, or peaks; the headline is the sum of shown days.
- Never fill missing dates with zero or invent history from a current total.
  An empty points array is valid when no daily measurements are available.
- periodLabel states the date range, with "today so far" for a partial current
  day. Use the user's local timezone for calculations without naming it in
  labels. Name a timezone only when the user requested a different one or the
  source cannot provide local-day data; do not relabel other-zone aggregates.
  currency is a three-letter
  uppercase currency code for money, otherwise null. Label cloud spend as
  before or after credits according to what the connection actually returns.
- ${METRIC_TREND_GUIDANCE}
- Set comparison to null. It is retained for compatibility with saved results
  and is not used by the chart badge. Do not return a separate percentage or
  fetch a previous-period total for this badge.
- Every history metric and every daily point needs exactly two generated
  actions of 2 through 4 words for a live result. Recommendation samples may
  use empty actions. Make point actions refer to that specific measurement
  and date and remain answerable by the selected connections.
- Use one column for one metric and usually two columns for paired trends.
  History and plain values may coexist in a group. Omit group titles; the
  widget already has a title. Each line uses its own scale; do not imply their heights are
  comparable or label download clicks as completed downloads.`
