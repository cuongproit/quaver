import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'access-control-allow-headers': 'content-type,authorization,x-api-key',
};

export function json(statusCode: number, body: unknown): APIGatewayProxyStructuredResultV2 {
  return {
    statusCode,
    headers: { 'content-type': 'application/json', ...corsHeaders },
    body: JSON.stringify(body),
  };
}

export function redirect(url: string): APIGatewayProxyStructuredResultV2 {
  return {
    statusCode: 302,
    headers: { location: url, 'cache-control': 'no-store', ...corsHeaders },
    body: '',
  };
}

export function notFound(message = 'Not found'): APIGatewayProxyStructuredResultV2 {
  return json(404, { error: message });
}

export function badRequest(message: string, details?: unknown): APIGatewayProxyStructuredResultV2 {
  return json(400, { error: message, details });
}

export function unauthorized(): APIGatewayProxyStructuredResultV2 {
  return json(401, { error: 'API key required (set x-api-key header)' });
}

export function serverError(err: unknown): APIGatewayProxyStructuredResultV2 {
  console.error('handler error:', err);
  return json(500, {
    error: 'Internal server error',
    requestId: (typeof process !== 'undefined' && process.env.AWS_REQUEST_ID) || undefined,
  });
}
