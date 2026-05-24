import type { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { randomUUID } from 'node:crypto';
import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE_NAME, pk, type LinkRecord } from '../lib/dynamo.js';
import { generateSlug, isValidSlug } from '../lib/slug.js';
import { json, badRequest, unauthorized, serverError } from '../lib/response.js';

const API_KEY = process.env.QUAVER_API_KEY;

interface CreateLinkBody {
  url: string;
  customSlug?: string;
}

function isValidUrl(s: string): boolean {
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export const handler: APIGatewayProxyHandlerV2 = async (event) => {
  try {
    // Auth — simple API key check
    const apiKey = event.headers?.['x-api-key'] ?? event.headers?.['X-Api-Key'];
    if (!API_KEY || apiKey !== API_KEY) return unauthorized();

    if (!event.body) return badRequest('Request body required');
    let body: CreateLinkBody;
    try {
      body = JSON.parse(event.body) as CreateLinkBody;
    } catch {
      return badRequest('Invalid JSON');
    }

    if (!body.url || typeof body.url !== 'string') {
      return badRequest('Field "url" required');
    }
    if (!isValidUrl(body.url)) {
      return badRequest('URL must be http or https');
    }
    if (body.url.length > 2048) {
      return badRequest('URL too long (max 2048 chars)');
    }

    let slug = body.customSlug?.trim();
    if (slug) {
      if (!isValidSlug(slug)) {
        return badRequest('Custom slug must be 4-32 alphanumeric chars');
      }
    } else {
      slug = generateSlug();
    }

    const record: LinkRecord = {
      PK: pk(slug),
      SK: 'META',
      type: 'link',
      url: body.url,
      slug,
      createdAt: new Date().toISOString(),
      createdBy: 'api', // could come from JWT in future
    };

    // ConditionExpression prevents overwriting an existing slug
    await ddb.send(new PutCommand({
      TableName: TABLE_NAME,
      Item: record as unknown as Record<string, unknown>,
      ConditionExpression: 'attribute_not_exists(PK)',
    }));

    return json(201, {
      slug,
      shortUrl: `${process.env.QUAVER_BASE_URL ?? 'https://qvr.example'}/${slug}`,
      url: body.url,
      createdAt: record.createdAt,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'ConditionalCheckFailedException') {
      return badRequest('Slug already in use');
    }
    return serverError(err);
  }
};
