/**
 * DynamoDB single-table design:
 *
 * PK              | SK                 | type    | url    | createdAt | ttl
 * ----------------|--------------------|---------|--------|-----------|------
 * LINK#<slug>     | META               | link    | https… | <iso>     | —
 * LINK#<slug>     | EVENT#<iso>#<uuid> | event   | —      | —         | <epoch>
 *
 * Reads:
 *   - get link metadata    →  PK=LINK#abc12, SK=META
 *   - list events for slug →  PK=LINK#abc12, SK begins_with EVENT#
 *   - count events in window → query + Select=COUNT
 *
 * TTL field on EVENT rows: auto-delete events older than N days (cost control).
 */

import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

const client = new DynamoDBClient({ region: process.env.AWS_REGION || 'us-east-1' });
export const ddb = DynamoDBDocumentClient.from(client, {
  marshallOptions: { removeUndefinedValues: true },
});

export const TABLE_NAME = process.env.QUAVER_TABLE || 'quaver-links';

export interface LinkRecord {
  PK: string;       // LINK#<slug>
  SK: 'META';
  type: 'link';
  url: string;
  slug: string;
  createdAt: string;
  createdBy?: string;
}

export interface EventRecord {
  PK: string;       // LINK#<slug>
  SK: string;       // EVENT#<iso>#<uuid>
  type: 'event';
  slug: string;
  ts: string;
  ip?: string;
  referer?: string;
  userAgent?: string;
  country?: string;
  ttl: number;      // epoch seconds — DynamoDB TTL deletes after this
}

export const pk = (slug: string) => `LINK#${slug}`;
export const eventSk = (ts: string, uuid: string) => `EVENT#${ts}#${uuid}`;
