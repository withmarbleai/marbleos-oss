export const DAILY_SPEND_METRIC: CustomHistoryMetricValue = {
  label: 'Spend before credits', actions: ['Break down services', 'Explain weekly spend'],
  history: {
    aggregation: 'sum', periodLabel: 'Aug 29 - Sep 4, 2026 (UTC)', currency: 'USD', comparison: null,
    points: [18.21, 21.34, 17.80, 54.12, 22.05, 19.48, 24.30].map((value, index) => ({
      date: new Date(Date.UTC(2026, 7, 29 + index)).toISOString().slice(0, 10), value,
      actions: ['Break down services', 'Explain daily spend'],
    })),
  },
  presentation: { chart: 'bar', highlight: 'highest' },
}
