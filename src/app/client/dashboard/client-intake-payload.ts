export type ClientSubmissionEditableFields = {
  business_problem: string;
  project_objectives: string;
  target_users: string;
  expected_features: string;
  business_rules: string;
  constraints: string;
  additional_context: string;
};

const editableKeys: (keyof ClientSubmissionEditableFields)[] = [
  'business_problem',
  'project_objectives',
  'target_users',
  'expected_features',
  'business_rules',
  'constraints',
  'additional_context',
];

export function toClientSubmissionPayload(source: Partial<ClientSubmissionEditableFields> | Record<string, unknown>): ClientSubmissionEditableFields {
  const record = source as Record<string, unknown>;
  return editableKeys.reduce((payload, key) => {
    payload[key] = typeof record[key] === 'string' ? record[key] as string : '';
    return payload;
  }, {} as ClientSubmissionEditableFields);
}
