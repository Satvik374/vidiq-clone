export async function getBasicAnalytics(
  token: string,
  channelId: string,
): Promise<{ views28d: number; subscribersGained28d: number }> {
  const end = new Date();
  const start = new Date(Date.now() - 28 * 864e5);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const params = new URLSearchParams({
    ids: `channel==${channelId}`,
    startDate: fmt(start),
    endDate: fmt(end),
    metrics: 'views,subscribersGained',
  });
  const res = await fetch(`https://youtubeanalytics.googleapis.com/v2/reports?${params}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!res.ok) return { views28d: 0, subscribersGained28d: 0 };
  const d = await res.json();
  const row = d.rows?.[0] ?? [0, 0];
  return { views28d: Number(row[0] ?? 0), subscribersGained28d: Number(row[1] ?? 0) };
}
