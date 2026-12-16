import { expect, test } from '@playwright/test';
import { toClientSubmissionPayload } from '../src/app/client/dashboard/client-intake-payload';

test('Client intake PATCH payload excludes server-managed submission fields', () => {
  const payload = toClientSubmissionPayload({
    id: 'server-id',
    project_id: 'server-project',
    client_user_id: 'server-client',
    client_name: 'Client Name',
    client_email: 'client@example.com',
    status: 'SUBMITTED',
    created_at: 'server-created',
    updated_at: 'server-updated',
    submitted_at: 'server-submitted',
    business_problem: 'A real problem',
    project_objectives: 'A real objective',
    target_users: 'Users',
    expected_features: 'Features',
    business_rules: null,
    constraints: null,
    additional_context: null,
  });

  expect(payload).toEqual({
    business_problem: 'A real problem',
    project_objectives: 'A real objective',
    target_users: 'Users',
    expected_features: 'Features',
    business_rules: '',
    constraints: '',
    additional_context: '',
  });
  expect(Object.keys(payload)).toHaveLength(7);
});
