/**
 * Builds the request body for a ResourcePage form.
 *
 * Create: empty values are omitted (the server applies its defaults).
 * Edit: an empty value is omitted, EXCEPT for a `clearable` field that previously held a value:
 * that one is sent as `null` so the user can clear an optional field or remove an assignment.
 * Required fields and checkboxes are never turned into null; `false` and `0` are real values.
 */
export interface PayloadField {
  name: string;
  type?: string;
  required?: boolean;
  clearable?: boolean;
  transform?: (v: unknown) => unknown;
}

export function isEmptyValue(v: unknown): boolean {
  return v === '' || v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
}

export function buildPayload(
  fields: PayloadField[],
  values: Record<string, unknown>,
  mode: 'create' | 'edit',
  initial: Record<string, unknown> = {},
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const f of fields) {
    let v = values[f.name];
    if (f.transform) v = f.transform(v);
    if (!isEmptyValue(v)) {
      payload[f.name] = v;
      continue;
    }
    const hadValue = !isEmptyValue(initial[f.name]);
    if (mode === 'edit' && f.clearable && !f.required && f.type !== 'checkbox' && hadValue) {
      payload[f.name] = null;
    }
  }
  return payload;
}
