import { ALLOWED_TONES } from "./policies.js";

export const MAX_NAME_LENGTH = 100;
export const MAX_COMPLAINT_LENGTH = 2000;

const checkText = (value, field, maxLength) => {
  if (value === undefined || value === null) return `${field} is required`;
  if (typeof value !== "string") return `${field} must be a string`;
  if (!value.trim()) return `${field} must not be blank`;
  if (value.trim().length > maxLength) return `${field} must be at most ${maxLength} characters`;
  return null;
};

export const validateSupportRequest = (body) => {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { error: "Request body must be a JSON object with customerName, complaint and tone" };
  }

  const { customerName, complaint, tone } = body;

  const textError =
    checkText(customerName, "customerName", MAX_NAME_LENGTH) ??
    checkText(complaint, "complaint", MAX_COMPLAINT_LENGTH);
  if (textError) return { error: textError };

  if (typeof tone !== "string" || !ALLOWED_TONES.includes(tone.trim().toLowerCase())) {
    return { error: `tone must be one of: ${ALLOWED_TONES.join(", ")}` };
  }

  return {
    value: {
      customerName: customerName.trim(),
      complaint: complaint.trim(),
      tone: tone.trim().toLowerCase(),
    },
  };
};
