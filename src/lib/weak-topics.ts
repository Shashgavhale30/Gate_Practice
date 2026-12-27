export interface TopicStatInput {
  topicId: string;
  topicName: string;
  subjectName: string;
  attempted: number;
  correct: number;
  wrong: number;
  skipped: number;
  totalTimeSeconds: number;
}

export interface TopicStatRow extends TopicStatInput {
  accuracy: number;
  avgTimeSeconds: number;
}

export function buildTopicStats(rows: TopicStatInput[]): TopicStatRow[] {
  return rows.map((row) => {
    const graded = row.correct + row.wrong;
    const accuracy =
      graded > 0
        ? Math.round(((row.correct / graded) * 100 + Number.EPSILON) * 10) / 10
        : 0;
    const avgTimeSeconds =
      row.attempted > 0 ? Math.round(row.totalTimeSeconds / row.attempted) : 0;
    return {
      ...row,
      accuracy,
      avgTimeSeconds,
    };
  });
}

/**
 * Ranks weakest topics (lowest accuracy first, ties broken by higher wrong count).
 * Excludes topics with zero graded attempts.
 */
export function pickWeakestTopics(rows: TopicStatRow[], limit = 3): TopicStatRow[] {
  return rows
    .filter((r) => r.correct + r.wrong > 0)
    .sort((a, b) => {
      if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy;
      return b.wrong - a.wrong;
    })
    .slice(0, limit);
}
