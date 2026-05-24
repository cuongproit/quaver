import type { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { randomUUID } from 'node:crypto';
import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE_NAME, pk, eventSk, type EventRecord } from '../lib/dynamo.js';
import { isValidSlug } from '../lib/slug.js';
import { redirect, notFound, serverError } from '../lib/response.js';

const EVENT_TTL_DAYS = parseInt(process.env.EVENT_TTL_DAYS || '90', 10);

export const handler: APIGatewayProxyHandlerV2 = async (event) => {
  try {
    const slug = event.pathParameters?.slug;
    if (!slug || !isValidSlug(slug)) return notFound('Invalid slug');

    // Look up link
    const result = await ddb.send(new GetCommand({
      TableName: TABLE_NAME,
      Key: { PK: pk(slug), SK: 'META' },
      ProjectionExpression: '#u',
      ExpressionAttributeNames: { '#u': 'url' },
    }));

    if (!result.Item?.url) return notFound('Link not found');

    // Fire-and-forget click event (don't await — adds latency)
    // For production-grade you'd push to SQS instead; this is simpler and good enough
    const now = new Date();
    const eventRecord: EventRecord = {
      PK: pk(slug),
      SK: eventSk(now.toISOString(), randomUUID()),
      type: 'event',
      slug,
      ts: now.toISOString(),
      ip: event.headers?.['x-forwarded-for']?.split(',')[0]?.trim(),
      referer: event.headers?.referer,
      userAgent: event.headers?.['user-agent'],
      country: event.headers?.['cloudfront-viewer-country'],
      ttl: Math.floor(now.getTime() / 1000) + EVENT_TTL_DAYS * 86400,
    };

    // Note: we DO await this so DynamoDB writes complete before Lambda cold-resumes.
    // If you want lower latency, push to SQS instead and process async.
    await ddb.send(new PutCommand({
      TableName: TABLE_NAME,
      Item: eventRecord as unknown as Record<string, unknown>,
    })).catch(err => console.error('event log failed (continuing):', err));

    return redirect(result.Item.url as string);
  } catch (err) {
    return serverError(err);
  }
};
