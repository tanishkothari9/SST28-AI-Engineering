export const DEFAULT_ROADMAP_WEEKS = 4;
export const MAX_ROADMAP_WEEKS = 52;
export const MAX_TEXT_LENGTH = 120;
export const MAX_SKILLS = 50;
export const MAX_SKILL_LENGTH = 60;

const TEXT_FIELDS = ["targetRole", "experienceLevel", "location"];

const isNonBlankString = (value) => typeof value === "string" && value.trim().length > 0;

const fail = (error) => ({ ok: false, error });

const validateTextField = (body, field) => {
  const value = body[field];
  if (!isNonBlankString(value)) return `${field} is required and must be a non-empty string`;
  if (value.trim().length > MAX_TEXT_LENGTH) return `${field} must be at most ${MAX_TEXT_LENGTH} characters`;
  return null;
};

const validateSkills = (skills) => {
  if (!Array.isArray(skills)) return "currentSkills is required and must be an array of strings (it may be empty)";
  if (skills.length > MAX_SKILLS) return `currentSkills may contain at most ${MAX_SKILLS} items`;
  if (!skills.every(isNonBlankString)) return "currentSkills must contain only non-empty strings";
  if (skills.some((skill) => skill.trim().length > MAX_SKILL_LENGTH)) {
    return `each skill must be at most ${MAX_SKILL_LENGTH} characters`;
  }
  return null;
};

const validateWeeks = (weeks) => {
  if (weeks === undefined) return null;
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > MAX_ROADMAP_WEEKS) {
    return `weeksAvailable must be an integer between 1 and ${MAX_ROADMAP_WEEKS}`;
  }
  return null;
};

export const validateCareerRequest = (body) => {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return fail("Request body must be a JSON object");
  }

  for (const field of TEXT_FIELDS) {
    const error = validateTextField(body, field);
    if (error) return fail(error);
  }

  const skillsError = validateSkills(body.currentSkills);
  if (skillsError) return fail(skillsError);

  const weeksError = validateWeeks(body.weeksAvailable);
  if (weeksError) return fail(weeksError);

  return {
    ok: true,
    value: {
      targetRole: body.targetRole.trim(),
      experienceLevel: body.experienceLevel.trim(),
      location: body.location.trim(),
      currentSkills: body.currentSkills.map((skill) => skill.trim()),
      roadmapWeeks: body.weeksAvailable ?? DEFAULT_ROADMAP_WEEKS,
    },
  };
};
