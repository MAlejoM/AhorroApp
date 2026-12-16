import * as v from 'valibot';
import { ValidationError } from './Errors';

export function validateInput<TSchema extends v.BaseSchema<unknown, unknown, v.BaseIssue<unknown>>>(
  schema: TSchema,
  input: unknown,
): v.InferOutput<TSchema> {
  const result = v.safeParse(schema, input);
  if (!result.success) {
    const first = result.issues[0];
    throw new ValidationError(first?.message ?? 'Datos de entrada invalidos', 'VALIDATION_ERROR');
  }
  return result.output;
}
