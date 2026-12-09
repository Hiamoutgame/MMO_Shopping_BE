import { applyDecorators, Type } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiOkResponse,
  ApiProperty,
  ApiPropertyOptional,
  ApiResponse,
  getSchemaPath,
} from '@nestjs/swagger';

export class ApiErrorResponseDto {
  @ApiProperty({ example: false })
  success!: boolean;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    nullable: true,
    example: null,
  })
  data!: Record<string, unknown> | null;

  @ApiProperty({ example: 'Readable error message' })
  message!: string;

  @ApiProperty({ example: 'VALIDATION_ERROR' })
  errorCode!: string;
}

export class PaginatedMetaDto {
  @ApiProperty({ example: 0 })
  total!: number;

  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  pageSize!: number;

  @ApiProperty({ example: 0 })
  totalPages!: number;
}

export class ApiEnvelopeBaseDto {
  @ApiProperty({ example: true })
  success!: boolean;

  @ApiProperty({ example: 'OK' })
  message!: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: null })
  errorCode!: string | null;
}

export function ApiEnvelopeResponse<TModel extends Type<unknown>>(
  model: TModel,
  options?: { status?: number; description?: string; isArray?: boolean },
) {
  const status = options?.status ?? 200;
  const description = options?.description ?? 'Success';
  const dataSchema = options?.isArray
    ? { type: 'array', items: { $ref: getSchemaPath(model) } }
    : { $ref: getSchemaPath(model) };

  return applyDecorators(
    ApiExtraModels(model),
    ApiResponse({
      status,
      description,
      schema: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          data: dataSchema,
          message: { type: 'string', example: 'OK' },
          errorCode: { type: 'string', nullable: true, example: null },
        },
        required: ['success', 'data', 'message', 'errorCode'],
      },
    }),
  );
}

export function ApiPaginatedResponse<TModel extends Type<unknown>>(
  model: TModel,
  options?: { description?: string },
) {
  const description = options?.description ?? 'Paginated list response';

  return applyDecorators(
    ApiExtraModels(model),
    ApiOkResponse({
      description,
      schema: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          data: {
            type: 'object',
            properties: {
              items: {
                type: 'array',
                items: { $ref: getSchemaPath(model) },
              },
              total: { type: 'number', example: 0 },
              page: { type: 'number', example: 1 },
              pageSize: { type: 'number', example: 20 },
              totalPages: { type: 'number', example: 0 },
            },
            required: ['items', 'total', 'page', 'pageSize', 'totalPages'],
          },
          message: { type: 'string', example: 'OK' },
          errorCode: { type: 'string', nullable: true, example: null },
        },
        required: ['success', 'data', 'message', 'errorCode'],
      },
    }),
  );
}
