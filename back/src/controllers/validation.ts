import * as v from 'valibot';
import { ValidationError } from '@ahorroapp/core';

export function parseBody<TSchema extends v.GenericSchema>(
  schema: TSchema,
  input: unknown,
): v.InferOutput<TSchema> {
  const result = v.safeParse(schema, input);
  if (!result.success) {
    const firstIssue = result.issues[0]?.message ?? 'Datos de entrada invalidos';
    throw new ValidationError(firstIssue, 'VALIDATION_ERROR');
  }
  return result.output;
}
