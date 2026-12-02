/**
 * Versioned, server-owned contract for first-party public forms.
 *
 * Form definitions are intentionally data-only: no arbitrary action URL, HTML,
 * file upload, script, or provider callback is accepted here. Public rendering,
 * editor binding, and submission handling must all consume this same schema.
 */
export const FORM_SCHEMA_VERSION = 1 as const;
export const CONDITIONAL_FORM_SCHEMA_VERSION = 2 as const;
export const RANGE_FORM_SCHEMA_VERSION = 3 as const;
export const BOUNDED_NUMBER_FORM_SCHEMA_VERSION = 4 as const;
export const MINIMUM_LENGTH_FORM_SCHEMA_VERSION = 5 as const;
export const CHECKBOX_GROUP_FORM_SCHEMA_VERSION = 6 as const;
export const DATETIME_FORM_SCHEMA_VERSION = 7 as const;
export const FORM_ERROR_MESSAGE_SCHEMA_VERSION = 8 as const;
export const FORM_DEFAULT_VALUE_SCHEMA_VERSION = 9 as const;
export const FORM_FILE_UPLOAD_SCHEMA_VERSION = 10 as const;
export const FORM_DATE_BOUNDS_SCHEMA_VERSION = 11 as const;
export const FORM_SUBMIT_LABEL_SCHEMA_VERSION = 12 as const;
export const DEFAULT_FORM_SUBMIT_LABEL = "Küldés";
export const DEFAULT_FORM_ERROR_MESSAGE = "A beküldést most nem tudtuk fogadni. Ellenőrizd az adatokat, majd próbáld újra.";
export const MAX_FORM_FIELDS = 24;
export const MAX_FORM_OPTIONS = 20;
export const MAX_FORM_UPLOADS_PER_SUBMISSION = 3;
export const MAX_FORM_EMAIL_LENGTH = 254;
export const MAX_FORM_DEFINITION_BYTES = 16_384;
export const MAX_FORM_SUBMISSION_BYTES = 12_288;

export type FormFieldType = "text" | "email" | "tel" | "url" | "number" | "textarea" | "select" | "radio" | "date" | "datetime" | "checkbox" | "checkbox_group" | "slider" | "file";
export type FormFieldCondition = { fieldId: string; equals: string | boolean };

export type FormFieldDefaultValue = string | number | boolean | string[];
export type FormFieldDefinition = {
  id: string;
  type: FormFieldType;
  label: string;
  required: boolean;
  helpText?: string;
  options?: string[];
  maxLength?: number;
  minLength?: number;
  min?: number;
  max?: number;
  step?: number;
  minDate?: string;
  maxDate?: string;
  condition?: FormFieldCondition;
  defaultValue?: FormFieldDefaultValue;
};

export type FormDefinition = {
  schemaVersion: typeof FORM_SCHEMA_VERSION | typeof CONDITIONAL_FORM_SCHEMA_VERSION | typeof RANGE_FORM_SCHEMA_VERSION | typeof BOUNDED_NUMBER_FORM_SCHEMA_VERSION | typeof MINIMUM_LENGTH_FORM_SCHEMA_VERSION | typeof CHECKBOX_GROUP_FORM_SCHEMA_VERSION | typeof DATETIME_FORM_SCHEMA_VERSION | typeof FORM_ERROR_MESSAGE_SCHEMA_VERSION | typeof FORM_DEFAULT_VALUE_SCHEMA_VERSION | typeof FORM_FILE_UPLOAD_SCHEMA_VERSION | typeof FORM_DATE_BOUNDS_SCHEMA_VERSION | typeof FORM_SUBMIT_LABEL_SCHEMA_VERSION;
  name: string;
  fields: FormFieldDefinition[];
  consent: {
    text: string;
    version: string;
    privacyUrl?: string;
  };
  successMessage: string;
  errorMessage?: string;
  submitLabel?: string;
  retentionDays: number;
};

export type FormSubmissionInput = {
  values: Record<string, unknown>;
  consentAccepted: unknown;
  website?: unknown;
  uploads?: unknown;
};

export type NormalizedFormSubmission = {
  values: Record<string, string | number | boolean | string[]>;
  consentAccepted: true;
  spam: boolean;
};

export type FormValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; code: string; fieldId?: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const hasOnlyKeys = (value: Record<string, unknown>, allowed: readonly string[]): boolean =>
  Object.keys(value).every(key => allowed.includes(key));

const boundedText = (value: unknown, max: number, min = 1): value is string =>
  typeof value === "string" && value.trim().length >= min && value.trim().length <= max;

const validPrivacyUrl = (value: unknown): value is string => {
  if (value === undefined || value === "") return true;
  if (typeof value !== "string" || value.length > 2_048) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.hash;
  } catch {
    return false;
  }
};

const validHttpUrlFieldValue = (value: string): boolean => {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
};

const normalizeNumberFieldValue = (value: unknown): number | null => {
  if (typeof value === "number") return Number.isFinite(value) && Math.abs(value) <= 1_000_000_000_000 ? value : null;
  if (typeof value !== "string" || value.length > 64) return null;
  const normalized = value.trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && Math.abs(parsed) <= 1_000_000_000_000 ? parsed : null;
};

const validPhoneFieldValue = (value: string): boolean => {
  // Phone formatting varies by country; accept common display punctuation
  // without imposing a country-specific numbering plan.
  if (!/^[+0-9(). -]+$/.test(value) || !/[0-9]/.test(value)) return false;
  if (value.includes("+") && (value[0] !== "+" || value.indexOf("+") !== value.lastIndexOf("+"))) return false;
  let depth = 0;
  for (const character of value) {
    if (character === "(") {
      if (depth !== 0) return false;
      depth = 1;
    } else if (character === ")") {
      if (depth !== 1) return false;
      depth = 0;
    }
  }
  return depth === 0;
};

const validEmailFieldValue = (value: string): boolean => {
  if (value.length > MAX_FORM_EMAIL_LENGTH) return false;
  const separator = value.indexOf("@");
  if (separator <= 0 || separator !== value.lastIndexOf("@")) return false;
  const local = value.slice(0, separator);
  const domain = value.slice(separator + 1);
  if (local.length > 64 || !/^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(local) || /(^\.|\.\.|\.$)/.test(local)) return false;
  if (domain.length > 253) return false;
  const labels = domain.split(".");
  if (labels.length < 2 || labels.some(label => label.length > 63 || !/^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(label))) return false;
  const topLevel = labels.at(-1)!;
  return /^[A-Za-z]{2,63}$/.test(topLevel) || /^xn--[A-Za-z0-9](?:[A-Za-z0-9-]{0,57}[A-Za-z0-9])?$/.test(topLevel);
};

export function normalizeFormDefinition(input: unknown): FormValidationResult<FormDefinition> {
  if (!isRecord(input) || !hasOnlyKeys(input, ["schemaVersion", "name", "fields", "consent", "successMessage", "errorMessage", "submitLabel", "retentionDays"]) ||
      (input.schemaVersion !== FORM_SCHEMA_VERSION && input.schemaVersion !== CONDITIONAL_FORM_SCHEMA_VERSION && input.schemaVersion !== RANGE_FORM_SCHEMA_VERSION && input.schemaVersion !== BOUNDED_NUMBER_FORM_SCHEMA_VERSION && input.schemaVersion !== MINIMUM_LENGTH_FORM_SCHEMA_VERSION && input.schemaVersion !== CHECKBOX_GROUP_FORM_SCHEMA_VERSION && input.schemaVersion !== DATETIME_FORM_SCHEMA_VERSION && input.schemaVersion !== FORM_ERROR_MESSAGE_SCHEMA_VERSION && input.schemaVersion !== FORM_DEFAULT_VALUE_SCHEMA_VERSION && input.schemaVersion !== FORM_FILE_UPLOAD_SCHEMA_VERSION && input.schemaVersion !== FORM_DATE_BOUNDS_SCHEMA_VERSION && input.schemaVersion !== FORM_SUBMIT_LABEL_SCHEMA_VERSION)) {
    return { ok: false, code: "UNSUPPORTED_FORM_SCHEMA_VERSION" };
  }
  const schemaVersion = input.schemaVersion;
  if (!boundedText(input.name, 100)) return { ok: false, code: "INVALID_FORM_NAME" };
  if (!Array.isArray(input.fields) || input.fields.length < 1 || input.fields.length > MAX_FORM_FIELDS) {
    return { ok: false, code: "INVALID_FORM_FIELDS" };
  }
  const ids = new Set<string>();
  const fields: FormFieldDefinition[] = [];
  const conditions: Array<{ fieldId: string; condition: unknown }> = [];
  for (const raw of input.fields) {
    if (!isRecord(raw) || !hasOnlyKeys(raw, ["id", "type", "label", "required", "helpText", "options", "maxLength", "minLength", "min", "max", "step", "minDate", "maxDate", "condition", "defaultValue"]) ||
        typeof raw.id !== "string" || !/^[a-z][a-z0-9_-]{0,39}$/.test(raw.id) || ids.has(raw.id)) {
      return { ok: false, code: "INVALID_FORM_FIELD_ID" };
    }
    ids.add(raw.id);
    if (!(["text", "email", "tel", "url", "number", "textarea", "select", "radio", "date", "datetime", "checkbox", "checkbox_group", "slider", "file"] as unknown[]).includes(raw.type)) {
      return { ok: false, code: "UNSUPPORTED_FORM_FIELD_TYPE", fieldId: raw.id };
    }
    if (raw.type === "file" && schemaVersion < FORM_FILE_UPLOAD_SCHEMA_VERSION) {
      return { ok: false, code: "FORM_FILE_UPLOAD_SCHEMA_VERSION_REQUIRED", fieldId: raw.id };
    }
    if (!boundedText(raw.label, 120) || typeof raw.required !== "boolean") {
      return { ok: false, code: "INVALID_FORM_FIELD", fieldId: raw.id };
    }
    if (raw.helpText !== undefined && (typeof raw.helpText !== "string" || raw.helpText.length > 240)) {
      return { ok: false, code: "INVALID_FORM_FIELD_HELP", fieldId: raw.id };
    }
    const field: FormFieldDefinition = {
      id: raw.id,
      type: raw.type as FormFieldType,
      label: raw.label.trim(),
      required: raw.required
    };
    if (raw.helpText !== undefined && raw.helpText.trim()) field.helpText = raw.helpText.trim();
    if (raw.maxLength !== undefined) {
      if (!Number.isInteger(raw.maxLength) || (raw.maxLength as number) < 1 || (raw.maxLength as number) > (raw.type === "url" ? 2_048 : raw.type === "tel" ? 40 : 4_000) || raw.type === "checkbox" || raw.type === "checkbox_group" || raw.type === "select" || raw.type === "radio" || raw.type === "date" || raw.type === "datetime" || raw.type === "number" || raw.type === "slider" || raw.type === "file") {
        return { ok: false, code: "INVALID_FORM_FIELD_LENGTH", fieldId: raw.id };
      }
      // Older saved definitions could allow email text beyond the platform's
      // 254-character address limit. Normalize those definitions safely instead
      // of rejecting them or advertising an unusable limit to the editor.
      field.maxLength = raw.type === "email"
        ? Math.min(raw.maxLength as number, MAX_FORM_EMAIL_LENGTH)
        : raw.maxLength as number;
    }
    if (raw.minLength !== undefined) {
      if (schemaVersion < MINIMUM_LENGTH_FORM_SCHEMA_VERSION) {
        return { ok: false, code: "FORM_FIELD_MIN_LENGTH_SCHEMA_VERSION_REQUIRED", fieldId: raw.id };
      }
      if (!(raw.type === "text" || raw.type === "email" || raw.type === "tel" || raw.type === "url" || raw.type === "textarea")) {
        return { ok: false, code: "INVALID_FORM_FIELD_MIN_LENGTH", fieldId: raw.id };
      }
      const effectiveMaxLength = field.maxLength ?? (raw.type === "email" ? MAX_FORM_EMAIL_LENGTH : raw.type === "textarea" ? 4_000 : raw.type === "tel" ? 40 : 500);
      if (!Number.isInteger(raw.minLength) || (raw.minLength as number) < 1 || (raw.minLength as number) > effectiveMaxLength) {
        return { ok: false, code: "INVALID_FORM_FIELD_MIN_LENGTH", fieldId: raw.id };
      }
      field.minLength = raw.minLength as number;
    }
    if (raw.type === "select" || raw.type === "radio" || raw.type === "checkbox_group") {
      if (raw.type === "checkbox_group" && schemaVersion < CHECKBOX_GROUP_FORM_SCHEMA_VERSION) {
        return { ok: false, code: "FORM_CHECKBOX_GROUP_SCHEMA_VERSION_REQUIRED", fieldId: raw.id };
      }
      if (!Array.isArray(raw.options) || raw.options.length < 1 || raw.options.length > MAX_FORM_OPTIONS ||
          raw.options.some(option => !boundedText(option, 120)) ||
          new Set((raw.options as string[]).map(option => option.trim())).size !== raw.options.length) {
        return { ok: false, code: "INVALID_FORM_FIELD_OPTIONS", fieldId: raw.id };
      }
      field.options = (raw.options as string[]).map(option => option.trim());
    } else if (raw.options !== undefined) {
      return { ok: false, code: "UNEXPECTED_FORM_FIELD_OPTIONS", fieldId: raw.id };
    }
    if (raw.type === "datetime" && schemaVersion < DATETIME_FORM_SCHEMA_VERSION) {
      return { ok: false, code: "FORM_DATETIME_SCHEMA_VERSION_REQUIRED", fieldId: raw.id };
    }
    if (raw.type === "slider") {
      if (schemaVersion < RANGE_FORM_SCHEMA_VERSION) return { ok: false, code: "FORM_SLIDER_SCHEMA_VERSION_REQUIRED", fieldId: raw.id };
      if (typeof raw.min !== "number" || typeof raw.max !== "number" || typeof raw.step !== "number" ||
          !Number.isFinite(raw.min) || !Number.isFinite(raw.max) || !Number.isFinite(raw.step) ||
          Math.abs(raw.min) > 1_000_000_000_000 || Math.abs(raw.max) > 1_000_000_000_000 ||
          raw.max <= raw.min || raw.step <= 0) {
        return { ok: false, code: "INVALID_FORM_FIELD_RANGE", fieldId: raw.id };
      }
      const stepCount = (raw.max - raw.min) / raw.step;
      if (!Number.isFinite(stepCount) || stepCount > 1_000_000 || Math.abs(stepCount - Math.round(stepCount)) > 1e-8) {
        return { ok: false, code: "INVALID_FORM_FIELD_RANGE", fieldId: raw.id };
      }
      field.min = raw.min;
      field.max = raw.max;
      field.step = raw.step;
    } else if (raw.type === "number") {
      if (raw.min !== undefined || raw.max !== undefined) {
        if (schemaVersion < BOUNDED_NUMBER_FORM_SCHEMA_VERSION) return { ok: false, code: "FORM_NUMBER_SCHEMA_VERSION_REQUIRED", fieldId: raw.id };
        if ((raw.min !== undefined && (typeof raw.min !== "number" || !Number.isFinite(raw.min) || Math.abs(raw.min) > 1_000_000_000_000)) ||
            (raw.max !== undefined && (typeof raw.max !== "number" || !Number.isFinite(raw.max) || Math.abs(raw.max) > 1_000_000_000_000)) ||
            (raw.min !== undefined && raw.max !== undefined && (raw.max as number) < (raw.min as number))) {
          return { ok: false, code: "INVALID_FORM_FIELD_RANGE", fieldId: raw.id };
        }
        if (raw.min !== undefined) field.min = raw.min as number;
        if (raw.max !== undefined) field.max = raw.max as number;
      }
      if (raw.step !== undefined) return { ok: false, code: "UNEXPECTED_FORM_FIELD_RANGE", fieldId: raw.id };
    } else if (raw.min !== undefined || raw.max !== undefined || raw.step !== undefined) {
      return { ok: false, code: "UNEXPECTED_FORM_FIELD_RANGE", fieldId: raw.id };
    }
    if (raw.type === "date" || raw.type === "datetime") {
      if (raw.minDate !== undefined || raw.maxDate !== undefined) {
        if (schemaVersion < FORM_DATE_BOUNDS_SCHEMA_VERSION) {
          return { ok: false, code: "FORM_DATE_BOUNDS_SCHEMA_VERSION_REQUIRED", fieldId: raw.id };
        }
        const validBound = (value: unknown) => typeof value === "string" &&
          (raw.type === "date" ? isValidIsoDate(value) : isValidIsoDateTimeLocal(value));
        if ((raw.minDate !== undefined && !validBound(raw.minDate)) ||
            (raw.maxDate !== undefined && !validBound(raw.maxDate)) ||
            (raw.minDate !== undefined && raw.maxDate !== undefined && (raw.maxDate as string) < (raw.minDate as string))) {
          return { ok: false, code: "INVALID_FORM_FIELD_DATE_BOUNDS", fieldId: raw.id };
        }
        if (raw.minDate !== undefined) field.minDate = raw.minDate as string;
        if (raw.maxDate !== undefined) field.maxDate = raw.maxDate as string;
      }
    } else if (raw.minDate !== undefined || raw.maxDate !== undefined) {
      return { ok: false, code: "UNEXPECTED_FORM_FIELD_DATE_BOUNDS", fieldId: raw.id };
    }
    if (Object.hasOwn(raw, "defaultValue")) {
      if (schemaVersion < FORM_DEFAULT_VALUE_SCHEMA_VERSION) {
        return { ok: false, code: "FORM_FIELD_DEFAULT_SCHEMA_VERSION_REQUIRED", fieldId: raw.id };
      }
      if ((field.type === "checkbox" && typeof raw.defaultValue !== "boolean") ||
          ((field.type === "text" || field.type === "email" || field.type === "tel" || field.type === "url" || field.type === "textarea" || field.type === "date" || field.type === "datetime" || field.type === "select" || field.type === "radio") && typeof raw.defaultValue !== "string") ||
          ((field.type === "number" || field.type === "slider") && typeof raw.defaultValue !== "number") ||
          (field.type === "checkbox_group" && !Array.isArray(raw.defaultValue))) {
        return { ok: false, code: "INVALID_FORM_FIELD_DEFAULT", fieldId: raw.id };
      }
      // Reuse the submission validator so defaults obey exactly the same type,
      // format, bounds, option, and length rules as values submitted by people.
      const defaultDefinition: FormDefinition = {
        schemaVersion,
        name: "Default value validation",
        fields: [{ ...field, required: false, condition: undefined }],
        consent: { text: "", version: "" },
        successMessage: "",
        retentionDays: 1
      };
      const normalizedDefault = normalizeFormSubmission(defaultDefinition, {
        values: { [field.id]: raw.defaultValue }, consentAccepted: true
      });
      if (!normalizedDefault.ok || !Object.hasOwn(normalizedDefault.value.values, field.id)) {
        return { ok: false, code: "INVALID_FORM_FIELD_DEFAULT", fieldId: raw.id };
      }
      field.defaultValue = normalizedDefault.value.values[field.id];
    }
    if (raw.condition !== undefined) conditions.push({ fieldId: raw.id, condition: raw.condition });
    fields.push(field);
  }
  if (fields.filter(field => field.type === "file").length > MAX_FORM_UPLOADS_PER_SUBMISSION) {
    return { ok: false, code: "TOO_MANY_FORM_FILE_FIELDS" };
  }
  for (const { fieldId, condition } of conditions) {
    const target = fields.find(field => field.id === fieldId)!;
    if (schemaVersion < CONDITIONAL_FORM_SCHEMA_VERSION || !isRecord(condition) || !hasOnlyKeys(condition, ["fieldId", "equals"]) ||
        typeof condition.fieldId !== "string" || !/^[a-z][a-z0-9_-]{0,39}$/.test(condition.fieldId)) {
      return { ok: false, code: "INVALID_FORM_FIELD_CONDITION", fieldId };
    }
    const source = fields.find(field => field.id === condition.fieldId);
    if (!source || source.id === target.id || source.condition || !["select", "radio", "checkbox", "checkbox_group"].includes(source.type)) {
      return { ok: false, code: "INVALID_FORM_CONDITION_SOURCE", fieldId };
    }
    if (source.type === "checkbox") {
      if (typeof condition.equals !== "boolean") return { ok: false, code: "INVALID_FORM_CONDITION_VALUE", fieldId };
    } else if (typeof condition.equals !== "string" || !source.options?.includes(condition.equals)) {
      return { ok: false, code: "INVALID_FORM_CONDITION_VALUE", fieldId };
    }
    target.condition = { fieldId: source.id, equals: condition.equals as string | boolean };
  }
  if (!isRecord(input.consent) || !hasOnlyKeys(input.consent, ["text", "version", "privacyUrl"]) || !boundedText(input.consent.text, 2_000) ||
      !boundedText(input.consent.version, 64) || !validPrivacyUrl(input.consent.privacyUrl)) {
    return { ok: false, code: "INVALID_FORM_CONSENT" };
  }
  if (!boundedText(input.successMessage, 240)) return { ok: false, code: "INVALID_FORM_SUCCESS_MESSAGE" };
  if (input.errorMessage !== undefined && schemaVersion < FORM_ERROR_MESSAGE_SCHEMA_VERSION) {
    return { ok: false, code: "FORM_ERROR_MESSAGE_SCHEMA_VERSION_REQUIRED" };
  }
  if (input.errorMessage !== undefined && !boundedText(input.errorMessage, 240)) {
    return { ok: false, code: "INVALID_FORM_ERROR_MESSAGE" };
  }
  if (input.submitLabel !== undefined && schemaVersion < FORM_SUBMIT_LABEL_SCHEMA_VERSION) {
    return { ok: false, code: "FORM_SUBMIT_LABEL_SCHEMA_VERSION_REQUIRED" };
  }
  if (input.submitLabel !== undefined && !boundedText(input.submitLabel, 120)) {
    return { ok: false, code: "INVALID_FORM_SUBMIT_LABEL" };
  }
  if (!Number.isInteger(input.retentionDays) || (input.retentionDays as number) < 1 || (input.retentionDays as number) > 365) {
    return { ok: false, code: "INVALID_FORM_RETENTION" };
  }
  const definition: FormDefinition = {
    schemaVersion,
    name: input.name.trim(),
    fields,
    consent: {
      text: input.consent.text.trim(),
      version: input.consent.version.trim(),
      ...(input.consent.privacyUrl ? { privacyUrl: input.consent.privacyUrl } : {})
    },
    successMessage: input.successMessage.trim(),
    ...(schemaVersion >= FORM_ERROR_MESSAGE_SCHEMA_VERSION
      ? { errorMessage: typeof input.errorMessage === "string" ? input.errorMessage.trim() : DEFAULT_FORM_ERROR_MESSAGE }
      : {}),
    ...(typeof input.submitLabel === "string" ? { submitLabel: input.submitLabel.trim() } : {}),
    retentionDays: input.retentionDays as number
  };
  if (new TextEncoder().encode(JSON.stringify(definition)).byteLength > MAX_FORM_DEFINITION_BYTES) {
    return { ok: false, code: "FORM_DEFINITION_TOO_LARGE" };
  }
  return { ok: true, value: definition };
}

const isValidIsoDate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
};

const isValidIsoDateTimeLocal = (value: string): boolean => {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(value);
  return Boolean(match && isValidIsoDate(match[1]) && Number(match[2]) <= 23 && Number(match[3]) <= 59);
};

export function normalizeFormSubmission(
  definition: FormDefinition,
  input: unknown,
  options: { allowStoredFileIds?: boolean } = {}
): FormValidationResult<NormalizedFormSubmission> {
  if (!isRecord(input) || !hasOnlyKeys(input, ["values", "consentAccepted", "website", "uploads"]) || !isRecord(input.values)) return { ok: false, code: "INVALID_FORM_SUBMISSION" };
  // The honeypot is evaluated before schema errors to avoid revealing field
  // behavior to common bot probes. It is never persisted or echoed.
  const spam = typeof input.website === "string" && input.website.length > 0;
  if (input.consentAccepted !== true) return { ok: false, code: "FORM_CONSENT_REQUIRED" };
  const allowedIds = new Set(definition.fields.map(field => field.id));
  if (Object.keys(input.values).some(id => !allowedIds.has(id))) return { ok: false, code: "UNKNOWN_FORM_FIELD" };
  const values: Record<string, string | number | boolean | string[]> = {};
  const uploadReferences = new Map<string, { uploadId: string; uploadToken: string }>();
  if (input.uploads !== undefined) {
    if (!Array.isArray(input.uploads) || input.uploads.length > MAX_FORM_UPLOADS_PER_SUBMISSION) return { ok: false, code: "INVALID_FORM_UPLOADS" };
    for (const reference of input.uploads) {
      if (!isRecord(reference) || !hasOnlyKeys(reference, ["fieldId", "uploadId", "uploadToken"]) ||
          typeof reference.fieldId !== "string" || !/^[a-z][a-z0-9_-]{0,39}$/.test(reference.fieldId) ||
          typeof reference.uploadId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(reference.uploadId) ||
          typeof reference.uploadToken !== "string" || !/^[A-Za-z0-9_-]{32,128}$/.test(reference.uploadToken) ||
          uploadReferences.has(reference.fieldId) || [...uploadReferences.values()].some(item => item.uploadId === reference.uploadId)) {
        return { ok: false, code: "INVALID_FORM_UPLOADS" };
      }
      uploadReferences.set(reference.fieldId, { uploadId: reference.uploadId, uploadToken: reference.uploadToken });
    }
  }
  const seenFileUploadIds = new Set<string>();
  let fileUploadCount = 0;
  for (const field of definition.fields) {
    if (field.condition) {
      const source = definition.fields.find(candidate => candidate.id === field.condition!.fieldId);
      // An omitted optional checkbox has the same meaning as an unchecked one.
      const sourceSubmitted = source ? Object.hasOwn(input.values, source.id) : false;
      const rawConditionValue = sourceSubmitted ? input.values[source!.id] : source?.defaultValue;
      const conditionValue = source?.type === "checkbox" && rawConditionValue === undefined ? false : rawConditionValue;
      // Choice values are trimmed by their normal field validators below. Use
      // that same representation here so whitespace-normalized submissions do
      // not hide a dependent field before the source field is normalized.
      const conditionMatches = source?.type === "checkbox_group"
        ? Array.isArray(conditionValue) && conditionValue.some(value =>
          typeof value === "string" && value.trim() === field.condition!.equals)
        : source?.type === "select" || source?.type === "radio"
          ? typeof conditionValue === "string" && conditionValue.trim() === field.condition.equals
          : conditionValue === field.condition.equals;
      if (!conditionMatches) {
        if (Object.hasOwn(input.values, field.id)) return { ok: false, code: "HIDDEN_FORM_FIELD_SUBMITTED", fieldId: field.id };
        continue;
      }
    }
    // A default applies only when the request omitted the key. Explicit empty
    // strings, false, and [] remain intentional user choices.
    const value = Object.hasOwn(input.values, field.id) ? input.values[field.id] : field.defaultValue;
    const empty = value === undefined || value === null || value === "" || (typeof value === "string" && value.trim() === "") || (field.type === "file" && Array.isArray(value) && value.length === 0);
    if (empty && field.required) return { ok: false, code: "FORM_FIELD_REQUIRED", fieldId: field.id };
    if (empty) continue;
    if (field.type === "file") {
      if (!Array.isArray(value) || value.length > 1 || value.some(item => typeof item !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(item) || seenFileUploadIds.has(item))) {
        return { ok: false, code: "INVALID_FORM_FILE_UPLOAD", fieldId: field.id };
      }
      for (const id of value as string[]) seenFileUploadIds.add(id);
      fileUploadCount += value.length;
      if (fileUploadCount > MAX_FORM_UPLOADS_PER_SUBMISSION) return { ok: false, code: "TOO_MANY_FORM_FILES", fieldId: field.id };
      if (field.required && value.length === 0) return { ok: false, code: "FORM_FIELD_REQUIRED", fieldId: field.id };
      const reference = uploadReferences.get(field.id);
      if (options.allowStoredFileIds === true) {
        if (uploadReferences.size > 0) return { ok: false, code: "INVALID_FORM_UPLOADS", fieldId: field.id };
      } else if ((value.length === 1) !== Boolean(reference) || (value.length === 1 && reference?.uploadId !== value[0])) {
        return { ok: false, code: "INVALID_FORM_UPLOADS", fieldId: field.id };
      }
      values[field.id] = [...value] as string[];
      continue;
    }
    if (field.type === "checkbox") {
      if (typeof value !== "boolean") return { ok: false, code: "INVALID_FORM_FIELD_VALUE", fieldId: field.id };
      if (field.required && value !== true) return { ok: false, code: "FORM_FIELD_REQUIRED", fieldId: field.id };
      values[field.id] = value;
      continue;
    }
    if (field.type === "checkbox_group") {
      if (!Array.isArray(value) || value.length > MAX_FORM_OPTIONS || value.some(item => typeof item !== "string")) {
        return { ok: false, code: "INVALID_FORM_FIELD_VALUE", fieldId: field.id };
      }
      const normalized = value.map(item => item.trim());
      if (new Set(normalized).size !== normalized.length || normalized.some(item => !item || !field.options?.includes(item))) {
        return { ok: false, code: "INVALID_FORM_OPTION", fieldId: field.id };
      }
      if (field.required && normalized.length === 0) return { ok: false, code: "FORM_FIELD_REQUIRED", fieldId: field.id };
      values[field.id] = normalized;
      continue;
    }
    if (field.type === "number" || field.type === "slider") {
      const normalized = normalizeNumberFieldValue(value);
      if (normalized === null) return { ok: false, code: "INVALID_FORM_NUMBER", fieldId: field.id };
      if (field.type === "number" && ((field.min !== undefined && normalized < field.min) || (field.max !== undefined && normalized > field.max))) {
        return { ok: false, code: "FORM_NUMBER_OUT_OF_RANGE", fieldId: field.id };
      }
      if (field.type === "slider") {
        if (normalized < field.min! || normalized > field.max!) {
          return { ok: false, code: "FORM_SLIDER_OUT_OF_RANGE", fieldId: field.id };
        }
        const stepPosition = (normalized - field.min!) / field.step!;
        if (Math.abs(stepPosition - Math.round(stepPosition)) > 1e-8) {
          return { ok: false, code: "FORM_SLIDER_INVALID_STEP", fieldId: field.id };
        }
      }
      values[field.id] = normalized;
      continue;
    }
    if (typeof value !== "string") return { ok: false, code: "INVALID_FORM_FIELD_VALUE", fieldId: field.id };
    const normalized = value.trim();
    const maxLength = field.type === "email"
      ? Math.min(field.maxLength ?? MAX_FORM_EMAIL_LENGTH, MAX_FORM_EMAIL_LENGTH)
      : field.maxLength ?? (field.type === "textarea" ? 4_000 : field.type === "tel" ? 40 : 500);
    if (normalized.length > maxLength) {
      return { ok: false, code: "FORM_FIELD_TOO_LONG", fieldId: field.id };
    }
    if (field.minLength !== undefined && normalized.length < field.minLength) {
      return { ok: false, code: "FORM_FIELD_TOO_SHORT", fieldId: field.id };
    }
    if (field.type === "date" && !isValidIsoDate(normalized)) {
      return { ok: false, code: "INVALID_FORM_DATE", fieldId: field.id };
    }
    if (field.type === "date" && ((field.minDate !== undefined && normalized < field.minDate) || (field.maxDate !== undefined && normalized > field.maxDate))) {
      return { ok: false, code: "FORM_DATE_OUT_OF_RANGE", fieldId: field.id };
    }
    if (field.type === "datetime" && !isValidIsoDateTimeLocal(normalized)) {
      return { ok: false, code: "INVALID_FORM_DATETIME", fieldId: field.id };
    }
    if (field.type === "datetime" && ((field.minDate !== undefined && normalized < field.minDate) || (field.maxDate !== undefined && normalized > field.maxDate))) {
      return { ok: false, code: "FORM_DATETIME_OUT_OF_RANGE", fieldId: field.id };
    }
    if (field.type === "url" && !validHttpUrlFieldValue(normalized)) {
      return { ok: false, code: "INVALID_FORM_URL", fieldId: field.id };
    }
    if (field.type === "tel" && !validPhoneFieldValue(normalized)) {
      return { ok: false, code: "INVALID_FORM_PHONE", fieldId: field.id };
    }
    if (field.type === "email" && !validEmailFieldValue(normalized)) {
      return { ok: false, code: "INVALID_FORM_EMAIL", fieldId: field.id };
    }
    if ((field.type === "select" || field.type === "radio") && !field.options?.includes(normalized)) {
      return { ok: false, code: "INVALID_FORM_OPTION", fieldId: field.id };
    }
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(normalized)) {
      return { ok: false, code: "INVALID_FORM_FIELD_VALUE", fieldId: field.id };
    }
    values[field.id] = normalized;
  }
  for (const fieldId of uploadReferences.keys()) {
    if (!definition.fields.some(field => field.id === fieldId && field.type === "file") || !Object.hasOwn(values, fieldId)) {
      return { ok: false, code: "INVALID_FORM_UPLOADS", fieldId };
    }
  }
  return { ok: true, value: { values, consentAccepted: true, spam } };
}
