import * as v from 'valibot';

export const ServiceDependencyStatusSchema = v.picklist(['up', 'down']);

export const HealthResponseSchema = v.object({
  status: v.picklist(['ok', 'degraded']),
  db: ServiceDependencyStatusSchema,
  logsDb: ServiceDependencyStatusSchema,
  timestamp: v.string(),
  version: v.string(),
});

export type HealthResponseDTO = v.InferOutput<typeof HealthResponseSchema>;
