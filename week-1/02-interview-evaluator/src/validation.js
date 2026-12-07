export const DIFFICULTIES = ["beginner", "intermediate", "advanced"];

const LIMITS = {
  topic: 100,
  question: 1000,
  candidateAnswer: 5000,
  referenceAnswer: 5000,
};

const isPlainObject = (value) =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const checkText = (body, field, maxLength) => {
  const value = body[field];
  if (typeof value !== "string" || !value.trim()) {
    return `${field} must be a non-empty string`;
  }
  if (value.trim().length > maxLength) {
    return `${field} must be at most ${maxLength} characters`;
  }
  return null;
};

export const validateEvaluationRequest = (body) => {
  if (!isPlainObject(body)) {
    return { error: "Request body must be a JSON object" };
  }

  const fieldError =
    checkText(body, "topic", LIMITS.topic) ??
    checkText(body, "difficulty", 20) ??
    checkText(body, "question", LIMITS.question) ??
    checkText(body, "candidateAnswer", LIMITS.candidateAnswer);
  if (fieldError) return { error: fieldError };

  const difficulty = body.difficulty.trim().toLowerCase();
  if (!DIFFICULTIES.includes(difficulty)) {
    return { error: `difficulty must be one of: ${DIFFICULTIES.join(", ")}` };
  }

  const hasReference = body.referenceAnswer !== undefined;
  if (hasReference) {
    const referenceError = checkText(body, "referenceAnswer", LIMITS.referenceAnswer);
    if (referenceError) return { error: referenceError };
  }

  return {
    value: {
      topic: body.topic.trim(),
      difficulty,
      question: body.question.trim(),
      candidateAnswer: body.candidateAnswer.trim(),
      referenceAnswer: hasReference ? body.referenceAnswer.trim() : undefined,
    },
  };
};
