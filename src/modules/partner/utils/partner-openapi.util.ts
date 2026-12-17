export function buildPartnerOpenApiSpec() {
  return {
    openapi: '3.0.3',
    info: {
      title: 'MMO Shopping Partner API V1',
      version: '1.0.0',
      description:
        'Public Partner API for approved resellers and integrators. Authenticate via X-API-Key header. Orders are billed synchronously from the partner wallet.',
    },
    servers: [
      {
        url: '/api/v1/partner',
        description: 'Partner API V1 Base Path',
      },
    ],
    security: [{ PartnerApiKey: [] }],
    components: {
      securitySchemes: {
        PartnerApiKey: {
          type: 'apiKey',
          in: 'header',
          name: 'X-API-Key',
          description: 'Partner API key generated from /v1/me/api-keys',
        },
      },
      schemas: {
        ApiEnvelope: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: { type: 'object', nullable: true },
            message: { type: 'string' },
            errorCode: { type: 'string', nullable: true },
          },
        },
        CreatePartnerOrderRequest: {
          type: 'object',
          required: ['inventoryItemId'],
          additionalProperties: false,
          properties: {
            inventoryItemId: { type: 'string', format: 'uuid' },
            partnerReference: { type: 'string', maxLength: 120 },
          },
        },
      },
    },
    paths: {
      '/products': {
        get: {
          summary: 'List active TikTok stores (Kho) with sellable accounts',
          description:
            'Requires scope: products:read. Each item has minPrice, availableCount and warrantyDurationDays.',
          parameters: [
            {
              name: 'page',
              in: 'query',
              schema: { type: 'integer', default: 1 },
            },
            {
              name: 'pageSize',
              in: 'query',
              schema: { type: 'integer', default: 20, maximum: 100 },
            },
            { name: 'search', in: 'query', schema: { type: 'string' } },
          ],
          responses: {
            '200': {
              description: 'Paginated catalog list',
            },
            '401': {
              description: 'Missing, invalid, revoked, or expired API key',
            },
            '403': {
              description: 'Disabled access, IP blocked, or insufficient scope',
            },
            '429': { description: 'Rate limit exceeded' },
          },
        },
      },
      '/inventory': {
        get: {
          summary: 'List available TikTok accounts (public metadata only)',
          description:
            'Requires scope: inventory:read. Each item has its own price; buy by inventoryItemId.',
          parameters: [
            {
              name: 'page',
              in: 'query',
              schema: { type: 'integer', default: 1 },
            },
            {
              name: 'pageSize',
              in: 'query',
              schema: { type: 'integer', default: 20, maximum: 100 },
            },
            {
              name: 'productId',
              in: 'query',
              schema: { type: 'string', format: 'uuid' },
            },
          ],
          responses: {
            '200': { description: 'Available inventory units' },
          },
        },
      },
      '/orders': {
        post: {
          summary: 'Place an instant wallet-paid partner order',
          description:
            'Requires scope: orders:write and Idempotency-Key header (8-120 chars)',
          parameters: [
            {
              name: 'Idempotency-Key',
              in: 'header',
              required: true,
              schema: { type: 'string', minLength: 8, maxLength: 120 },
            },
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/CreatePartnerOrderRequest',
                },
              },
            },
          },
          responses: {
            '201': { description: 'Order completed and paid from wallet' },
            '400': {
              description: 'Invalid input or insufficient wallet balance',
            },
            '409': {
              description:
                'Duplicate partnerReference or inventory unavailable',
            },
          },
        },
        get: {
          summary: 'List partner orders',
          description: 'Requires scope: orders:read',
          parameters: [
            {
              name: 'page',
              in: 'query',
              schema: { type: 'integer', default: 1 },
            },
            {
              name: 'pageSize',
              in: 'query',
              schema: { type: 'integer', default: 20, maximum: 100 },
            },
            { name: 'status', in: 'query', schema: { type: 'string' } },
            {
              name: 'partnerReference',
              in: 'query',
              schema: { type: 'string' },
            },
          ],
          responses: {
            '200': { description: 'Paginated partner orders' },
          },
        },
      },
      '/orders/{id}': {
        get: {
          summary: 'Get partner order detail',
          description: 'Requires scope: orders:read',
          parameters: [
            {
              name: 'id',
              in: 'path',
              required: true,
              schema: { type: 'string', format: 'uuid' },
            },
          ],
          responses: {
            '200': { description: 'Order summary without credentials' },
            '404': { description: 'Order not found' },
          },
        },
      },
      '/orders/{id}/delivery': {
        get: {
          summary:
            'Decrypt and download delivered credentials for a paid COMPLETED order',
          description:
            'Requires scope: orders:read. Returns Cache-Control: no-store.',
          parameters: [
            {
              name: 'id',
              in: 'path',
              required: true,
              schema: { type: 'string', format: 'uuid' },
            },
          ],
          responses: {
            '200': { description: 'Decrypted order delivery credentials' },
            '404': { description: 'Order not found' },
            '409': { description: 'Order is refunded, cancelled, or unpaid' },
          },
        },
      },
      '/docs': {
        get: {
          summary: 'Public OpenAPI 3.0.3 specification for Partner API V1',
          security: [],
          responses: {
            '200': { description: 'OpenAPI specification payload' },
          },
        },
      },
    },
  };
}
