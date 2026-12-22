/* Plain scripts (not modules) keep the app compatible with file://. */
(function () {
  "use strict";
  const TITLE = "Cambridge IELTS 19 General Training Reading — Test 1";
  const TYPES = [
    "multiple-choice",
    "true-false-notgiven",
    "yes-no-notgiven",
    "matching",
    "completion",
    "short-answer",
  ];
  // The registry can be extended later. Only this one slot is currently available.
  const LIBRARY = [
    {
      id: "c19-1",
      title: TITLE,
      durationMinutes: 60,
      questionCount: 40,
      sectionCount: 3,
    },
  ];
  const normalize = (value) =>
    String(value ?? "")
      .normalize("NFKC")
      .trim()
      .replace(/\s+/gu, " ")
      .toLocaleLowerCase("en");
  const canonicalOptions = (type) =>
    type === "true-false-notgiven"
      ? ["TRUE", "FALSE", "NOT GIVEN"]
      : type === "yes-no-notgiven"
        ? ["YES", "NO", "NOT GIVEN"]
        : null;
  const getOptions = (group, question) =>
    canonicalOptions(group.type) || question.options || group.options || [];
  const template = () => ({
    id: "c19-1",
    title: TITLE,
    durationMinutes: 60,
    sections: [1, 2, 3].map((part) => ({
      part,
      title: "",
      passages: [{ heading: "", paragraphs: [""] }],
      questionGroups: [
        {
          instruction: "",
          type: "",
          options: [],
          questions: [
            {
              number: null,
              prompt: "",
              options: [],
              answer: "",
              alternatives: [],
              explanation: "",
              evidence: "",
            },
          ],
        },
      ],
    })),
  });
  const object = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const filled = (value) =>
    typeof value === "string" && value.trim().length > 0;
  function validate(raw) {
    const errors = [];
    const add = (message) => {
      if (errors.length < 30) errors.push(message);
    };
    if (!object(raw))
      return {
        errors: [
          "The JSON must contain a test object, not a list or a single value.",
        ],
      };
    if (raw.id !== "c19-1")
      add('Only the C19-1 slot is available. Set id to "c19-1".');
    if (raw.title !== TITLE) add(`Set title to "${TITLE}".`);
    if (raw.durationMinutes !== 60)
      add("durationMinutes must be the number 60.");
    if (!Array.isArray(raw.sections) || raw.sections.length !== 3) {
      add(
        "Include exactly three sections in a sections array, with part values 1, 2, and 3.",
      );
      return { errors };
    }
    let expectedNumber = 1;
    const sections = raw.sections.map((section, index) => {
      const location = `Part ${index + 1}`;
      if (!object(section)) {
        add(`${location}: the section must be an object.`);
        return null;
      }
      if (section.part !== index + 1)
        add(`${location}: set part to ${index + 1} and put sections in order.`);
      if (!filled(section.title)) add(`${location}: add a section title.`);
      if (!Array.isArray(section.passages) || !section.passages.length)
        add(`${location}: add at least one passage.`);
      const passages = (
        Array.isArray(section.passages) ? section.passages : []
      ).map((passage, pi) => {
        if (!object(passage)) {
          add(
            `${location}, passage ${pi + 1}: use an object with heading and paragraphs.`,
          );
          return null;
        }
        if (typeof passage.heading !== "string")
          add(
            `${location}, passage ${pi + 1}: heading must be a string (it may be empty).`,
          );
        if (
          !Array.isArray(passage.paragraphs) ||
          !passage.paragraphs.length ||
          !passage.paragraphs.every(filled)
        )
          add(
            `${location}, passage ${pi + 1}: paragraphs must contain non-empty text strings.`,
          );
        return { heading: passage.heading, paragraphs: passage.paragraphs };
      });
      if (
        !Array.isArray(section.questionGroups) ||
        !section.questionGroups.length
      )
        add(`${location}: add at least one question group.`);
      const groups = (
        Array.isArray(section.questionGroups) ? section.questionGroups : []
      ).map((group, gi) => {
        const context = `${location}, group ${gi + 1}`;
        if (!object(group)) {
          add(`${context}: use a question group object.`);
          return null;
        }
        if (!filled(group.instruction)) add(`${context}: add an instruction.`);
        if (!TYPES.includes(group.type))
          add(`${context}: choose a supported type: ${TYPES.join(", ")}.`);
        if (
          group.options !== undefined &&
          (!Array.isArray(group.options) || !group.options.every(filled))
        )
          add(
            `${context}: shared options must be a list of non-empty strings.`,
          );
        if (!Array.isArray(group.questions) || !group.questions.length)
          add(`${context}: add a non-empty questions array.`);
        const questions = (
          Array.isArray(group.questions) ? group.questions : []
        ).map((question) => {
          const qContext = `${context}, question ${expectedNumber}`;
          if (!object(question)) {
            add(`${qContext}: use a question object.`);
            expectedNumber++;
            return null;
          }
          if (question.number !== expectedNumber)
            add(
              `${qContext}: expected number ${expectedNumber}; question numbers must run from 1 to 40 without gaps or duplicates.`,
            );
          expectedNumber++;
          if (!filled(question.prompt))
            add(`${qContext}: prompt must contain text.`);
          if (!filled(question.answer))
            add(`${qContext}: answer must be a non-empty string.`);
          if (
            question.alternatives !== undefined &&
            (!Array.isArray(question.alternatives) ||
              !question.alternatives.every(filled))
          )
            add(
              `${qContext}: alternatives must be an array of non-empty strings (or []).`,
            );
          ["explanation", "evidence"].forEach((key) => {
            if (
              question[key] !== undefined &&
              typeof question[key] !== "string"
            )
              add(`${qContext}: ${key} must be a string.`);
          });
          if (
            question.options !== undefined &&
            (!Array.isArray(question.options) ||
              !question.options.every(filled))
          )
            add(`${qContext}: options must be a list of non-empty strings.`);
          const choice = [
            "multiple-choice",
            "matching",
            "true-false-notgiven",
            "yes-no-notgiven",
          ].includes(group.type);
          if (choice) {
            const options = getOptions(group, question);
            if (
              !Array.isArray(options) ||
              options.length < 2 ||
              !options.every(filled)
            )
              add(
                `${qContext}: provide at least two options on the question or its group. Omit question.options when using shared options.`,
              );
            else {
              if (new Set(options.map(normalize)).size !== options.length)
                add(`${qContext}: options must be distinct.`);
              const accepted = [
                question.answer,
                ...(Array.isArray(question.alternatives)
                  ? question.alternatives
                  : []),
              ];
              if (
                accepted.some(
                  (answer) =>
                    !options.some(
                      (option) => normalize(option) === normalize(answer),
                    ),
                )
              )
                add(
                  `${qContext}: answer and alternatives must match an option's full text, including any letter label.`,
                );
            }
            const canonical = canonicalOptions(group.type);
            const supplied = question.options ?? group.options;
            if (
              canonical &&
              supplied !== undefined &&
              (!Array.isArray(supplied) ||
                supplied.length !== 3 ||
                !canonical.every((option) =>
                  supplied.some(
                    (item) => normalize(item) === normalize(option),
                  ),
                ))
            )
              add(
                `${qContext}: options for ${group.type} must be ${canonical.join(", ")} (or omit options).`,
              );
          }
          const clean = {
            number: question.number,
            prompt: question.prompt,
            answer: question.answer,
            alternatives: question.alternatives || [],
            explanation: question.explanation || "",
            evidence: question.evidence || "",
          };
          if (question.options !== undefined) clean.options = question.options;
          return clean;
        });
        const clean = {
          instruction: group.instruction,
          type: group.type,
          questions,
        };
        if (group.options !== undefined) clean.options = group.options;
        return clean;
      });
      return {
        part: section.part,
        title: section.title,
        passages,
        questionGroups: groups,
      };
    });
    if (expectedNumber !== 41)
      add(
        `Found ${expectedNumber - 1} questions. C19-1 must contain exactly 40 questions across three sections.`,
      );
    return errors.length
      ? { errors }
      : {
          errors: [],
          data: { id: raw.id, title: TITLE, durationMinutes: 60, sections },
        };
  }
  function parse(text) {
    if (text.length > 5 * 1024 * 1024)
      return { errors: ["This file is too large. Keep your JSON below 5 MB."] };
    try {
      return validate(JSON.parse(text.replace(/^\uFEFF/, "")));
    } catch (error) {
      return {
        errors: [
          `Could not read the JSON. Check quotes, commas, and brackets. ${error.message}`,
        ],
      };
    }
  }
  const flatten = (data) =>
    data.sections.flatMap((section) =>
      section.questionGroups.flatMap((group) =>
        group.questions.map((question) => ({
          ...question,
          part: section.part,
          type: group.type,
          options: getOptions(group, question),
        })),
      ),
    );
  const isCorrect = (question, response) =>
    !!normalize(response) &&
    [question.answer, ...(question.alternatives || [])].some(
      (answer) => normalize(answer) === normalize(response),
    );
  window.ReadingData = {
    LIBRARY,
    TITLE,
    TYPES,
    template,
    validate,
    parse,
    flatten,
    normalize,
    getOptions,
    isCorrect,
  };
})();
