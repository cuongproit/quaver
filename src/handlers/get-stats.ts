import type { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE_NAME, pk } from '../lib/dynamo.js';
import { isValidSlug } from '../lib/slug.js';
import { json, notFound, unauthorized, serverError, badRequest } from '../lib/response.js';

const API_KEY = process.env.QUAVER_API_KEY;

export const handler: APIGatewayProxyHandlerV2 = async (event) => {
  try {
    const apiKey = event.headers?.['x-api-key'] ?? event.headers?.['X-Api-Key'];
    if (!API_KEY || apiKey !== API_KEY) return unauthorized();

    const slug = event.pathParameters?.slug;
    if (!slug || !isValidSlug(slug)) return badRequest('Invalid slug');

    // 1. Get link metadata
    const link = await ddb.send(new GetCommand({
      TableName: TABLE_NAME,
      Key: { PK: pk(slug), SK: 'META' },
    }));
    if (!link.Item) return notFound('Link not found');

    // 2. Query events (paginate — count up to N for stats; for full lists use a separate endpoint)
    const sinceDays = parseInt((event.queryStringParameters?.days ?? '7'), 10);
    const since = new Date(Date.now() - sinceDays * 86400 * 1000).toISOString();

    const events = await ddb.send(new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: 'PK = :pk AND SK BETWEEN :start AND :end',
      ExpressionAttributeValues: {
        ':pk': pk(slug),
        ':start': `EVENT#${since}`,
        ':end': `EVENT#${new Date().toISOString()}~`, // ~ sorts after any uuid
      },
      Select: 'SPECIFIC_ATTRIBUTES',
      ProjectionExpression: '#t, country, referer',
      ExpressionAttributeNames: { '#t': 'ts' },
      Limit: 1000,
    }));

    const items = events.Items ?? [];
    const byCountry: Record<string, number> = {};
    const byReferer: Record<string, number> = {};
    for (const item of items) {
      const country = (item.country as string) ?? 'unknown';
      byCountry[country] = (byCountry[country] ?? 0) + 1;
      const ref = referrerHost((item.referer as string | undefined) ?? '');
      byReferer[ref] = (byReferer[ref] ?? 0) + 1;
    }

    return json(200, {
      slug,
      url: link.Item.url,
      createdAt: link.Item.createdAt,
      windowDays: sinceDays,
      totalClicks: items.length,
      byCountry: topN(byCountry, 10),
      byReferer: topN(byReferer, 10),
    });
  } catch (err) {
    return serverError(err);
  }
};

function referrerHost(referer: string): string {
  if (!referer) return 'direct';
  try {
    return new URL(referer).host || 'direct';
  } catch {
    return 'direct';
  }
}

function topN(map: Record<string, number>, n: number): Array<{ key: string; count: number }> {
  return Object.entries(map)
    .sort(([, a], [, b]) => b - a)
    .slice(0, n)
    .map(([key, count]) => ({ key, count }));
}
