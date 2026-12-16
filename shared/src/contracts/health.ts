import * as v from 'valibot';

export const ServiceDependencyStatusSchema = v.picklist(['up', 'down']);
export const LogsDbStatusSchema = v.picklist(['up', 'down', 'skipped']);

export const HealthResponseSchema = v.object({
  status: v.picklist(['ok', 'degraded']),
  db: ServiceDependencyStatusSchema,
  logsDb: LogsDbStatusSchema,
  timestamp: v.string(),
  version: v.string(),
});

export const LivenessResponseSchema = v.object({
  status: v.literal('ok'),
  timestamp: v.string(),
  version: v.string(),
});

export type HealthResponseDTO = v.InferOutput<typeof HealthResponseSchema>;
export type LivenessResponseDTO = v.InferOutput<typeof LivenessResponseSchema>;
