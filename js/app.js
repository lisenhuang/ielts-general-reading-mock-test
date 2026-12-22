(function () {
  "use strict";
  const D = window.ReadingData;
  const $ = (id) => document.getElementById(id);
  const KEYS = {
    content: "reading-room.c19-1.content.v1",
    active: "reading-room.c19-1.active.v1",
    history: "reading-room.c19-1.history.v1",
    settings: "reading-room.settings.v1",
  };
  let storageOK = true;
  function storageWarning() {
    storageOK = false;
    $("storage-warning").textContent =
      "Browser storage is unavailable or full. Changes are kept only in this open page. Export your loaded data before leaving; your latest answers and history may not survive a reload.";
    $("storage-warning").hidden = false;
    if ($("save-status"))
      $("save-status").textContent = "Not saved — browser storage unavailable";
  }
  function read(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value === null ? fallback : JSON.parse(value);
    } catch (_) {
      storageWarning();
      return fallback;
    }
  }
  function write(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) {
      storageWarning();
      return false;
    }
  }
  try {
    localStorage.setItem("reading-room.storage-check", "1");
    localStorage.removeItem("reading-room.storage-check");
  } catch (_) {
    storageWarning();
  }
  const restoredData = read(KEYS.content, null);
  const checkedData = restoredData ? D.validate(restoredData) : null;
  let data =
    checkedData && !checkedData.errors.length ? checkedData.data : null;
  let active = read(KEYS.active, null);
  let history = read(KEYS.history, []);
  if (!Array.isArray(history)) history = [];
  history = history.filter(
    (attempt) =>
      attempt &&
      typeof attempt.id === "string" &&
      Number.isInteger(attempt.number) &&
      Number.isFinite(attempt.score) &&
      Array.isArray(attempt.questions) &&
      attempt.questions.length === 40 &&
      attempt.questions.every(
        (q) =>
          q &&
          Number.isInteger(q.number) &&
          typeof q.prompt === "string" &&
          typeof q.correct === "boolean",
      ),
  );
  const plainObject = (value) =>
    value && typeof value === "object" && !Array.isArray(value);
  if (
    !data ||
    !active ||
    !Number.isFinite(active.deadline) ||
    !Number.isFinite(active.startedAt) ||
    typeof active.id !== "string" ||
    !plainObject(active.answers) ||
    !plainObject(active.flags) ||
    !Array.isArray(active.annotations)
  )
    active = null;
  if (active) {
    active.annotations = active.annotations.filter(
      (item) =>
        item &&
        typeof item.key === "string" &&
        Number.isInteger(item.start) &&
        Number.isInteger(item.end) &&
        typeof item.note === "string",
    );
    active.answers = Object.fromEntries(
      Object.entries(active.answers).filter(
        ([key, value]) =>
          /^[1-9]\d*$/.test(key) &&
          Number(key) <= 40 &&
          typeof value === "string",
      ),
    );
    active.current =
      Number.isInteger(active.current) &&
      active.current >= 1 &&
      active.current <= 40
        ? active.current
        : 1;
    active.part = data.sections.find((section) =>
      section.questionGroups.some((group) =>
        group.questions.some((question) => question.number === active.current),
      ),
    ).part;
  }
  if (active && history.some((attempt) => attempt.id === active.id)) {
    active = null;
    write(KEYS.active, null);
  }
  let result = null;
  let timerInterval = null;
  let view = "home";
  let selectedRange = null;
  let noteRange = null;
  let confirmResolve = null;
  let previousCoverFocus = null;
  let settings = read(KEYS.settings, {
    size: "standard",
    scheme: "light",
    split: 50,
  });
  if (!settings || typeof settings !== "object") settings = {};
  if (!["standard", "large", "extra-large"].includes(settings.size))
    settings.size = "standard";
  if (!["light", "dark", "yellow"].includes(settings.scheme))
    settings.scheme = "light";
  settings.split = Math.max(25, Math.min(75, Number(settings.split) || 50));
  const uid = () =>
    Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  const node = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };
  const announce = (text) => {
    $("announcement").textContent = text;
  };
  function saveActive() {
    if (active) {
      const saved = write(KEYS.active, active);
      $("save-status").textContent = saved
        ? "Saved on this browser"
        : "Not saved — browser storage unavailable";
    }
  }
  function showDialog(id) {
    const dialog = $(id);
    if (!dialog.open) dialog.showModal();
  }
  function confirmAction(title, message, label = "Confirm") {
    if (confirmResolve) return Promise.resolve(false);
    $("confirm-title").textContent = title;
    $("confirm-message").textContent = message;
    $("confirm-ok").textContent = label;
    showDialog("confirm-dialog");
    $("confirm-cancel").focus();
    return new Promise((resolve) => {
      confirmResolve = resolve;
    });
  }
  function settleConfirm(value) {
    $("confirm-dialog").close();
    if (confirmResolve) {
      const resolve = confirmResolve;
      confirmResolve = null;
      resolve(value);
    }
  }
  $("confirm-ok").addEventListener("click", () => settleConfirm(true));
  $("confirm-cancel").addEventListener("click", () => settleConfirm(false));
  $("confirm-dialog").addEventListener("cancel", (event) => {
    event.preventDefault();
    settleConfirm(false);
  });
  document
    .querySelectorAll("[data-close-dialog]")
    .forEach((button) =>
      button.addEventListener("click", () => button.closest("dialog").close()),
    );
  $("settings-open").addEventListener("click", () =>
    showDialog("settings-dialog"),
  );
  $("help-open").addEventListener("click", () => showDialog("help-dialog"));
  function applySettings() {
    document.documentElement.dataset.size = settings.size;
    document.documentElement.dataset.scheme = settings.scheme;
    $("text-size").value = settings.size;
    $("colour-scheme").value = settings.scheme;
    $("split-layout").style.setProperty("--split", `${settings.split}%`);
    $("divider").setAttribute("aria-valuenow", Math.round(settings.split));
  }
  $("text-size").addEventListener("change", (event) => {
    settings.size = event.target.value;
    applySettings();
    write(KEYS.settings, settings);
  });
  $("colour-scheme").addEventListener("change", (event) => {
    settings.scheme = event.target.value;
    applySettings();
    write(KEYS.settings, settings);
  });
  applySettings();

  function fullscreenState() {
    const on = !!document.fullscreenElement;
    $("fullscreen-label").textContent = on ? "Exit full screen" : "Full screen";
    $("fullscreen").title = on ? "Exit full screen" : "Enter full screen";
    $("fullscreen").setAttribute("aria-pressed", String(on));
  }
  if (
    !document.documentElement.requestFullscreen ||
    document.fullscreenEnabled === false
  )
    $("fullscreen").hidden = true;
  $("fullscreen").addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (_) {
      announce("Full screen is not available in this browser or window.");
      $("fullscreen-label").textContent = "Unavailable";
      $("fullscreen").disabled = true;
    }
  });
  document.addEventListener("fullscreenchange", fullscreenState);
  fullscreenState();
  $("hide-screen").addEventListener("click", () => {
    previousCoverFocus = document.activeElement;
    showDialog("screen-cover");
    $("show-screen").focus();
  });
  const uncover = () => {
    $("screen-cover").close();
    previousCoverFocus?.focus();
  };
  $("show-screen").addEventListener("click", uncover);
  $("screen-cover").addEventListener("cancel", (event) => {
    event.preventDefault();
    uncover();
  });

  function switchView(next) {
    view = next;
    ["home", "test", "results"].forEach(
      (name) =>
        ($(name === "home" ? "start-screen" : `${name}-screen`).hidden =
          name !== next),
    );
    document.body.classList.toggle("testing", next === "test");
    hideSelection();
    $("note-tooltip").hidden = true;
    if (next !== "test") {
      window.scrollTo(0, 0);
      updateClock(active ? remaining() : 3600, !!active);
    }
  }
  function renderHome() {
    $("content-status").classList.toggle("loaded", !!data);
    $("content-status").lastElementChild.textContent = data
      ? "C19-1 content loaded · Ready to practise"
      : "C19-1 content not loaded yet";
    $("start-test").disabled = !data;
    $("start-test").textContent = active ? "Resume test" : "Start Test";
    $("discard-attempt").hidden = !active;
    $("start-hint").textContent = active
      ? "Your saved answers are ready. The timer is still running."
      : "Load your content to begin. The timer starts when you do.";
    $("export-data").disabled = !data;
    $("clear-data").disabled = !data;
    renderHistory($("home-history"));
  }
  function loadMessage(errors, success) {
    const box = $("load-message");
    box.hidden = false;
    box.replaceChildren();
    box.className = errors ? "error" : "success";
    if (errors) {
      box.append(node("strong", "", "Your data needs a few changes:"));
      const list = node("ul");
      errors.forEach((error) => list.append(node("li", "", error)));
      box.append(list);
    } else box.textContent = success;
  }
  async function importText(text) {
    const checked = D.parse(text);
    if (checked.errors.length) {
      loadMessage(checked.errors);
      return;
    }
    if (
      data &&
      !(await confirmAction(
        "Replace loaded content?",
        `This replaces your C19-1 content${active ? " and discards your current unfinished attempt" : ""}. Submitted attempts and their original results will stay in history.`,
        "Replace content",
      ))
    )
      return;
    data = checked.data;
    active = null;
    clearInterval(timerInterval);
    write(KEYS.active, null);
    const saved = write(KEYS.content, data);
    $("json-editor").value = "";
    loadMessage(
      null,
      saved
        ? "C19-1 loaded successfully: 3 sections, 40 questions. You’re ready to start."
        : "C19-1 loaded for this session only. Browser storage could not save it.",
    );
    updateClock(3600, false);
    renderHome();
  }
  $("load-json").addEventListener("click", () =>
    importText($("json-editor").value),
  );
  $("file-input").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 5 * 1024 * 1024)
        loadMessage([
          "This file is too large. Choose a JSON file smaller than 5 MB.",
        ]);
      else await importText(await file.text());
    } catch (_) {
      loadMessage([
        "The selected file could not be read. Try choosing it again.",
      ]);
    }
    event.target.value = "";
  });
  function download(filename, value) {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(value, null, 2) + "\n"], {
        type: "application/json",
      }),
    );
    const link = node("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  $("download-template").addEventListener("click", () =>
    download("sample-data-template.json", D.template()),
  );
  $("export-data").addEventListener("click", () => {
    if (data) download("c19-1-my-loaded-data.json", data);
  });
  $("clear-data").addEventListener("click", async () => {
    if (
      !(await confirmAction(
        "Clear loaded data?",
        "Remove imported content and any unfinished attempt from this browser? Submitted history contains saved question data and is kept separately; use Delete history to remove that too.",
        "Clear loaded data",
      ))
    )
      return;
    data = null;
    active = null;
    clearInterval(timerInterval);
    write(KEYS.content, null);
    write(KEYS.active, null);
    $("json-editor").value = "";
    $("load-message").hidden = true;
    updateClock(3600, false);
    renderHome();
  });
  const preview = D.template();
  preview.sections = [preview.sections[0]];
  $("format-preview").textContent = JSON.stringify(preview, null, 2);

  function remaining() {
    return active
      ? Math.max(0, Math.ceil((active.deadline - Date.now()) / 1000))
      : 3600;
  }
  function updateClock(seconds, running) {
    const mins = String(Math.floor(seconds / 60)).padStart(2, "0");
    const secs = String(seconds % 60).padStart(2, "0");
    $("timer").textContent = `${mins}:${secs}`;
    $("timer-caption").textContent = running
      ? "TIME REMAINING"
      : "TIME AVAILABLE";
    $("clock").setAttribute(
      "aria-label",
      `Time remaining: ${Math.floor(seconds / 60)} minutes ${seconds % 60} seconds`,
    );
    $("clock").classList.toggle(
      "warning-ten",
      running && seconds <= 600 && seconds > 300,
    );
    $("clock").classList.toggle("red", running && seconds <= 600);
    $("clock").classList.toggle("warning-five", running && seconds <= 300);
  }
  function tick() {
    if (!active) return;
    const seconds = remaining();
    updateClock(seconds, true);
    if (
      (seconds === 600 || seconds === 300) &&
      active.lastWarning !== seconds
    ) {
      active.lastWarning = seconds;
      announce(`${seconds / 60} minutes remaining.`);
    }
    if (seconds === 0) submitAttempt(true);
  }
  function startTimer() {
    clearInterval(timerInterval);
    tick();
    if (active) timerInterval = setInterval(tick, 250);
  }
  function startAttempt() {
    if (!data) return;
    const now = Date.now();
    active = {
      id: uid(),
      startedAt: now,
      deadline: now + 3600000,
      answers: {},
      flags: {},
      part: 1,
      current: 1,
      annotations: [],
    };
    saveActive();
    switchView("test");
    renderPart();
    startTimer();
    $("passage-pane").focus();
  }
  $("start-test").addEventListener("click", () => {
    if (active) {
      switchView("test");
      renderPart();
      startTimer();
      if (active) jumpQuestion(active.current || 1);
    } else startAttempt();
  });
  $("discard-attempt").addEventListener("click", async () => {
    if (
      !(await confirmAction(
        "Discard saved attempt?",
        "Your unfinished answers, flags, notes, and timer will be cleared. Submitted history will remain.",
        "Discard attempt",
      ))
    )
      return;
    active = null;
    clearInterval(timerInterval);
    write(KEYS.active, null);
    updateClock(3600, false);
    renderHome();
  });
  const sectionQuestions = (section) =>
    section.questionGroups.flatMap((group) => group.questions);
  function renderPart() {
    if (!active || !data) return;
    const section =
      data.sections.find((item) => item.part === active.part) ||
      data.sections[0];
    active.part = section.part;
    const questions = sectionQuestions(section);
    $("active-part-label").textContent = `Part ${section.part}`;
    $("part-instruction").textContent =
      `Questions ${questions[0].number}–${questions[questions.length - 1].number}`;
    const passageContent = $("passage-content");
    passageContent.replaceChildren();
    passageContent.append(node("h1", "passage-heading", section.title));
    section.passages.forEach((passage, pi) => {
      const block = node("article", "passage-block");
      if (passage.heading) {
        const heading = node(
          "h2",
          "passage-heading passage-text",
          passage.heading,
        );
        heading.dataset.textKey = `${section.part}:${pi}:heading`;
        block.append(heading);
      }
      passage.paragraphs.forEach((paragraph, index) => {
        const p = node("p", "passage-text", paragraph);
        p.dataset.textKey = `${section.part}:${pi}:${index}`;
        block.append(p);
      });
      passageContent.append(block);
    });
    paintAnnotations();
    const questionContent = $("questions-content");
    questionContent.replaceChildren();
    section.questionGroups.forEach((group, gi) => {
      const container = node("section", "question-group");
      const instruction = node("div", "group-instruction");
      instruction.append(
        node(
          "h2",
          "",
          `Questions ${group.questions[0].number}–${group.questions.at(-1).number}`,
        ),
        node("p", "", group.instruction),
      );
      instruction.id = `group-${section.part}-${gi}`;
      container.setAttribute("aria-labelledby", instruction.id);
      container.append(instruction);
      if (group.options?.length && group.type === "matching") {
        const list = node("ul", "shared-options");
        group.options.forEach((option) => list.append(node("li", "", option)));
        container.append(list);
      }
      group.questions.forEach((question) => {
        const fieldset = node(
          "fieldset",
          `question${active.current === question.number ? " current" : ""}`,
        );
        fieldset.id = `question-${question.number}`;
        fieldset.dataset.number = question.number;
        fieldset.tabIndex = -1;
        fieldset.append(
          node("legend", "sr-only", `Question ${question.number}`),
        );
        const prompt = node("p", "question-prompt", question.prompt);
        prompt.prepend(node("strong", "question-index", `${question.number} `));
        prompt.id = `prompt-${question.number}`;
        fieldset.append(prompt);
        const response = active.answers[question.number] || "";
        const options = D.getOptions(group, question);
        if (group.type === "matching") {
          const select = node("select");
          select.setAttribute("aria-labelledby", prompt.id);
          select.dataset.answer = question.number;
          const empty = node("option", "", "Choose an answer");
          empty.value = "";
          select.append(empty);
          options.forEach((option) => {
            const el = node("option", "", option);
            el.value = option;
            select.append(el);
          });
          select.value = response;
          fieldset.append(select);
        } else if (
          [
            "multiple-choice",
            "true-false-notgiven",
            "yes-no-notgiven",
          ].includes(group.type)
        ) {
          options.forEach((option) => {
            const label = node("label", "choice-label");
            const input = node("input");
            input.type = "radio";
            input.name = `answer-${question.number}`;
            input.value = option;
            input.checked = response === option;
            input.dataset.answer = question.number;
            label.append(input, node("span", "", option));
            fieldset.append(label);
          });
          const clear = node("button", "text-button", "Clear answer");
          clear.type = "button";
          clear.dataset.clearAnswer = question.number;
          fieldset.append(clear);
        } else {
          const input = node("input");
          input.type = "text";
          input.autocomplete = "off";
          input.spellcheck = false;
          input.value = response;
          input.dataset.answer = question.number;
          input.setAttribute("aria-labelledby", prompt.id);
          input.placeholder = "Type your answer";
          fieldset.append(input);
        }
        container.append(fieldset);
      });
      questionContent.append(container);
    });
    $("passage-pane").scrollTop = 0;
    $("questions-pane").scrollTop = 0;
    renderTestNavigation();
  }
  function makeNavigation(container, sections, current, resultQuestions) {
    container.replaceChildren();
    sections.forEach((section) => {
      const part = node("div", "nav-part");
      const tab = node(
        "button",
        `part-tab${active && view === "test" && active.part === section.part ? " active" : ""}`,
        `Part ${section.part}`,
      );
      const numbers = resultQuestions
        ? resultQuestions
            .filter((q) => q.part === section.part)
            .map((q) => q.number)
        : sectionQuestions(section).map((q) => q.number);
      tab.addEventListener("click", () =>
        resultQuestions ? jumpResult(numbers[0]) : jumpQuestion(numbers[0]),
      );
      part.append(tab);
      const row = node("div", "number-row");
      numbers.forEach((number) => {
        const button = node("button", "question-number", String(number));
        button.dataset.navNumber = number;
        let state = "";
        if (resultQuestions) {
          const q = resultQuestions.find((item) => item.number === number);
          button.classList.add(q.correct ? "correct" : "incorrect");
          state = q.correct ? "correct" : "incorrect";
          if (result.flags?.[number]) {
            button.classList.add("flagged");
            state += ", flagged for review";
          }
        } else {
          const answered = !!D.normalize(active.answers[number]);
          button.classList.toggle("answered", answered);
          button.classList.toggle("flagged", !!active.flags[number]);
          state = `${answered ? "answered" : "unanswered"}${active.flags[number] ? ", flagged for review" : ""}`;
        }
        button.classList.toggle("current", current === number);
        if (current === number) button.setAttribute("aria-current", "true");
        button.setAttribute("aria-label", `Question ${number}, ${state}`);
        button.addEventListener("click", () =>
          resultQuestions ? jumpResult(number) : jumpQuestion(number),
        );
        row.append(button);
      });
      part.append(row);
      container.append(part);
    });
  }
  function renderTestNavigation() {
    if (!active) return;
    makeNavigation($("test-nav"), data.sections, active.current, null);
    updateNavState();
  }
  function updateNavState() {
    if (!active) return;
    const answered = Object.values(active.answers).filter((value) =>
      D.normalize(value),
    ).length;
    $("review-current").checked = !!active.flags[active.current];
    $("review-current").setAttribute(
      "aria-label",
      `Review question ${active.current}`,
    );
    $("answer-count").textContent = `${answered} of 40 answered`;
    $("test-nav")
      .querySelectorAll("[data-nav-number]")
      .forEach((button) => {
        const number = Number(button.dataset.navNumber);
        const hasAnswer = !!D.normalize(active.answers[number]);
        button.classList.toggle("answered", hasAnswer);
        button.classList.toggle("flagged", !!active.flags[number]);
        button.classList.toggle("current", active.current === number);
        if (active.current === number)
          button.setAttribute("aria-current", "true");
        else button.removeAttribute("aria-current");
        button.setAttribute(
          "aria-label",
          `Question ${number}, ${hasAnswer ? "answered" : "unanswered"}${active.flags[number] ? ", flagged for review" : ""}`,
        );
      });
    $("questions-content")
      .querySelectorAll(".question")
      .forEach((element) =>
        element.classList.toggle(
          "current",
          Number(element.dataset.number) === active.current,
        ),
      );
    $("previous-question").disabled = active.current <= 1;
    $("next-question").disabled = active.current >= 40;
  }
  function jumpQuestion(number) {
    if (!active || number < 1 || number > 40) return;
    const section = data.sections.find((item) =>
      sectionQuestions(item).some((question) => question.number === number),
    );
    active.current = number;
    if (active.part !== section.part) {
      active.part = section.part;
      hideSelection();
      renderPart();
    }
    const target = $(`question-${number}`);
    target.scrollIntoView({ block: "start", behavior: "auto" });
    target.focus({ preventScroll: true });
    updateNavState();
    saveActive();
  }
  $("review-current").addEventListener("change", (event) => {
    if (!active) return;
    active.flags[active.current] = event.target.checked;
    updateNavState();
    saveActive();
  });
  $("previous-question").addEventListener("click", () => {
    if (active) jumpQuestion(active.current - 1);
  });
  $("next-question").addEventListener("click", () => {
    if (active) jumpQuestion(active.current + 1);
  });
  $("questions-content").addEventListener("focusin", (event) => {
    const fieldset = event.target.closest("[data-number]");
    if (fieldset && active) {
      active.current = Number(fieldset.dataset.number);
      updateNavState();
      saveActive();
    }
  });
  $("questions-content").addEventListener("input", (event) => {
    if (!active) return;
    if (remaining() === 0) {
      submitAttempt(true);
      return;
    }
    const target = event.target;
    if (target.dataset.answer)
      active.answers[target.dataset.answer] = target.value;
    if (target.dataset.review)
      active.flags[target.dataset.review] = target.checked;
    saveActive();
    updateNavState();
  });
  $("questions-content").addEventListener("click", (event) => {
    const button = event.target.closest("[data-clear-answer]");
    if (!button || !active) return;
    if (remaining() === 0) {
      submitAttempt(true);
      return;
    }
    const number = button.dataset.clearAnswer;
    delete active.answers[number];
    $(`question-${number}`)
      .querySelectorAll("input[type=radio]")
      .forEach((input) => {
        input.checked = false;
      });
    saveActive();
    updateNavState();
  });

  function submitAttempt(auto) {
    if (!active) return;
    clearInterval(timerInterval);
    if (confirmResolve) settleConfirm(false);
    ["note-dialog", "help-dialog", "settings-dialog"].forEach((id) => {
      if ($(id).open) $(id).close();
    });
    const finished = active;
    const questions = D.flatten(data).map((question) => ({
      ...question,
      response: finished.answers[question.number] || "",
      correct: D.isCorrect(question, finished.answers[question.number]),
    }));
    const attempt = {
      id: finished.id,
      number: Math.max(0, ...history.map((item) => item.number)) + 1,
      testId: data.id,
      title: data.title,
      submittedAt: new Date(
        Math.min(Date.now(), finished.deadline),
      ).toISOString(),
      startedAt: new Date(finished.startedAt).toISOString(),
      timeUsedSeconds: Math.min(
        3600,
        Math.max(0, Math.floor((Date.now() - finished.startedAt) / 1000)),
      ),
      score: questions.filter((q) => q.correct).length,
      revealed: false,
      autoSubmitted: auto,
      questions,
      flags: { ...finished.flags },
    };
    history.push(attempt);
    const saved = write(KEYS.history, history);
    active = null;
    // Keep the saved draft as a recovery source if the history write fails.
    if (saved) write(KEYS.active, null);
    showResult(attempt);
    announce(
      auto
        ? "Time is up. Your test has been submitted automatically."
        : "Test submitted. Your score is ready.",
    );
  }
  $("submit-test").addEventListener("click", async () => {
    if (!active) return;
    const attemptId = active.id;
    const unanswered =
      40 -
      Object.values(active.answers).filter((value) => D.normalize(value))
        .length;
    if (
      (await confirmAction(
        "Submit your test?",
        `${unanswered} of 40 questions are unanswered. Submitting ends this attempt and checks your answers. Correct answers will stay hidden. The timer continues while this message is open.`,
        "Submit test",
      )) &&
      active?.id === attemptId
    )
      submitAttempt(false);
  });
  function showResult(attempt) {
    result = attempt;
    switchView("results");
    $("result-meta").textContent =
      `Attempt ${attempt.number} · ${new Date(attempt.submittedAt).toLocaleString()}`;
    $("result-score").textContent = `${attempt.score} / 40 correct`;
    $("result-message").textContent =
      `${attempt.autoSubmitted ? "Time expired. Your test was submitted automatically. " : ""}${attempt.revealed ? "Answers revealed for this attempt. Read the loaded explanations below." : "Your answers have been checked. Correct answers are hidden."}`;
    $("reveal-answers").hidden = attempt.revealed;
    $("retake-test").disabled = !data;
    $("retake-test").title = data
      ? "Start a fresh 60-minute attempt"
      : "Load C19-1 content on the start screen to retake";
    makeNavigation(
      $("result-nav"),
      [{ part: 1 }, { part: 2 }, { part: 3 }],
      null,
      attempt.questions,
    );
    const list = $("result-list");
    list.replaceChildren();
    attempt.questions.forEach((question) => {
      const row = node(
        "article",
        `result-row ${question.correct ? "correct" : "incorrect"}`,
      );
      row.id = `result-question-${question.number}`;
      row.tabIndex = -1;
      const head = node("div", "result-row-head");
      head.append(
        node(
          "strong",
          "",
          `Question ${question.number} · Part ${question.part}`,
        ),
        node(
          "span",
          "result-verdict",
          question.correct ? "✓ Correct" : "✕ Incorrect",
        ),
      );
      row.append(head, node("p", "result-prompt", question.prompt));
      const response = node("p");
      response.append(
        node("strong", "", "Your answer: "),
        document.createTextNode(question.response || "Unanswered"),
      );
      row.append(response);
      // No correct answers, alternatives, evidence or explanations enter the DOM before reveal.
      if (attempt.revealed) {
        const answer = node("p");
        answer.append(
          node("strong", "", "Correct answer: "),
          document.createTextNode(question.answer),
        );
        row.append(answer);
        if (question.alternatives?.length)
          row.append(
            node(
              "p",
              "",
              `Also accepted: ${question.alternatives.join(" / ")}`,
            ),
          );
        const why = node("div", "result-explanation");
        why.append(
          node(
            "p",
            "",
            question.explanation?.trim()
              ? question.explanation
              : "No explanation loaded for this question yet",
          ),
        );
        if (question.evidence?.trim()) {
          const evidence = node("p");
          evidence.append(
            node("strong", "", "Passage evidence: "),
            document.createTextNode(question.evidence),
          );
          why.append(evidence);
        }
        row.append(why);
      }
      list.append(row);
    });
    renderHistory($("results-history"));
  }
  function jumpResult(number) {
    const target = $(`result-question-${number}`);
    target?.scrollIntoView({ block: "start", behavior: "auto" });
    target?.focus({ preventScroll: true });
    $("result-nav")
      .querySelectorAll("[data-nav-number]")
      .forEach((button) => {
        const current = Number(button.dataset.navNumber) === number;
        button.classList.toggle("current", current);
        if (current) button.setAttribute("aria-current", "true");
        else button.removeAttribute("aria-current");
      });
  }
  $("reveal-answers").addEventListener("click", async () => {
    const target = result;
    if (!target || target.revealed) return;
    if (
      !(await confirmAction(
        "Reveal answers and explanations?",
        "Seeing the correct answers can affect future retake scores and makes comparisons less independent. This attempt will be permanently marked “Revealed”. Continue?",
        "Reveal answers",
      ))
    )
      return;
    target.revealed = true;
    target.revealedAt = new Date().toISOString();
    write(KEYS.history, history);
    showResult(target);
  });
  $("retake-test").addEventListener("click", () => {
    if (active) {
      switchView("test");
      renderPart();
      startTimer();
    } else startAttempt();
  });
  $("back-home").addEventListener("click", () => {
    switchView("home");
    renderHome();
  });
  function formatTime(seconds) {
    return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`;
  }
  const change = (value) => (value > 0 ? `+${value}` : String(value));
  function renderHistory(container) {
    container.replaceChildren();
    const heading = node("div", "section-heading");
    heading.append(node("h2", "", "Your progress"));
    const deleteButton = node(
      "button",
      "text-button danger-text",
      "Delete history",
    );
    deleteButton.disabled = !history.length;
    deleteButton.addEventListener("click", deleteHistory);
    heading.append(deleteButton);
    container.append(heading);
    if (!history.length) {
      const empty = node("div", "history-empty");
      const description = node("div");
      description.append(
        node("h3", "", "Your first attempt is a fresh start."),
        node(
          "p",
          "",
          "Finish a test to see your score, compare retakes, and track your progress.",
        ),
      );
      empty.append(node("span", "empty-chart", "▥"), description);
      container.append(empty);
      return;
    }
    const latest = history[history.length - 1];
    const first = history[0];
    const previous = history[history.length - 2];
    const stats = node("div", "history-stats");
    [
      [`${Math.max(...history.map((item) => item.score))} / 40`, "Best score"],
      [
        previous ? change(latest.score - previous.score) : "—",
        "Latest vs previous",
      ],
      [
        history.length > 1 ? change(latest.score - first.score) : "—",
        "Latest vs first",
      ],
    ].forEach(([value, label]) => {
      const item = node("div");
      item.append(node("strong", "", value), document.createTextNode(label));
      stats.append(item);
    });
    container.append(stats);
    const chartWrap = node("div", "chart-wrap");
    const chart = node("div", "history-chart");
    chart.setAttribute("role", "img");
    chart.setAttribute(
      "aria-label",
      `Scores by attempt: ${history.map((item) => `Attempt ${item.number}: ${item.score} of 40`).join("; ")}`,
    );
    history.forEach((attempt) => {
      const column = node("div", "chart-column");
      const track = node("div", "chart-bar-track");
      const bar = node("div", "chart-bar");
      bar.style.height = `${(attempt.score / 40) * 100}%`;
      bar.append(node("span", "chart-score", String(attempt.score)));
      track.append(bar);
      column.append(track, node("span", "", `Attempt ${attempt.number}`));
      chart.append(column);
    });
    chartWrap.append(chart);
    container.append(chartWrap);
    const tableWrap = node("div", "table-wrap");
    const table = node("table");
    const caption = node(
      "caption",
      "sr-only",
      "Submitted attempts and score comparison",
    );
    table.append(caption);
    const thead = node("thead");
    const headerRow = node("tr");
    [
      "Attempt",
      "Date & time",
      "Score",
      "Time used",
      "vs previous",
      "vs first",
      "Answers",
      "",
    ].forEach((label) => {
      const th = node("th", "", label || "View");
      th.scope = "col";
      headerRow.append(th);
    });
    thead.append(headerRow);
    table.append(thead);
    const tbody = node("tbody");
    history.forEach((attempt, index) => {
      const row = node("tr");
      [
        String(attempt.number),
        new Date(attempt.submittedAt).toLocaleString(),
        `${attempt.score} / 40`,
        formatTime(attempt.timeUsedSeconds),
        index ? change(attempt.score - history[index - 1].score) : "—",
        index ? change(attempt.score - first.score) : "—",
        attempt.revealed ? "Revealed" : "Not revealed",
      ].forEach((value) =>
        row.append(
          node("td", value === "Revealed" ? "revealed-tag" : "", value),
        ),
      );
      const cell = node("td");
      const button = node("button", "text-button", "View results →");
      button.setAttribute(
        "aria-label",
        `View attempt ${attempt.number} results`,
      );
      button.addEventListener("click", () => showResult(attempt));
      cell.append(button);
      row.append(cell);
      tbody.append(row);
    });
    table.append(tbody);
    tableWrap.append(table);
    container.append(
      tableWrap,
      node(
        "p",
        "history-note",
        "Scores reflect your loaded answer key. Revealing answers or changing loaded content can affect retake comparisons.",
      ),
    );
  }
  async function deleteHistory() {
    if (
      !(await confirmAction(
        "Delete all attempt history?",
        "This permanently deletes all submitted attempts, their saved question data, scores, and reveal records from this browser. Loaded content and an unfinished attempt are kept.",
        "Delete history",
      ))
    )
      return;
    history = [];
    result = null;
    write(KEYS.history, null);
    switchView("home");
    renderHome();
  }

  // Draggable split, with keyboard and touch support on desktop-sized layouts.
  const divider = $("divider");
  let dragging = false;
  function resizeTo(clientX) {
    const rect = $("split-layout").getBoundingClientRect();
    settings.split = Math.max(
      25,
      Math.min(75, ((clientX - rect.left) / rect.width) * 100),
    );
    applySettings();
  }
  divider.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    dragging = true;
    divider.setPointerCapture(event.pointerId);
    document.body.classList.add("resizing");
    event.preventDefault();
  });
  divider.addEventListener("pointermove", (event) => {
    if (dragging) resizeTo(event.clientX);
  });
  const finishResize = () => {
    if (!dragging) return;
    dragging = false;
    document.body.classList.remove("resizing");
    write(KEYS.settings, settings);
  };
  divider.addEventListener("pointerup", finishResize);
  divider.addEventListener("pointercancel", finishResize);
  divider.addEventListener("lostpointercapture", finishResize);
  divider.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    settings.split =
      event.key === "Home"
        ? 25
        : event.key === "End"
          ? 75
          : Math.max(
              25,
              Math.min(
                75,
                settings.split + (event.key === "ArrowLeft" ? -2 : 2),
              ),
            );
    applySettings();
    write(KEYS.settings, settings);
  });

  // Annotations use text offsets, never HTML; imported text remains inert.
  function hideSelection() {
    $("selection-menu").hidden = true;
    selectedRange = null;
  }
  function selectionParts(range) {
    const parts = [];
    $("passage-content")
      .querySelectorAll("[data-text-key]")
      .forEach((element) => {
        if (!range.intersectsNode(element)) return;
        const before = document.createRange();
        before.selectNodeContents(element);
        const after = before.cloneRange();
        let start = 0;
        let end = element.textContent.length;
        if (element.contains(range.startContainer)) {
          before.setEnd(range.startContainer, range.startOffset);
          start = before.toString().length;
        }
        if (element.contains(range.endContainer)) {
          after.setEnd(range.endContainer, range.endOffset);
          end = after.toString().length;
        }
        if (end > start)
          parts.push({ key: element.dataset.textKey, start, end });
      });
    return parts;
  }
  function captureSelection(event) {
    if (view !== "test" || !active || $("note-dialog").open) return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) {
      hideSelection();
      return;
    }
    const range = selection.getRangeAt(0);
    if (!$("passage-content").contains(range.commonAncestorContainer)) {
      hideSelection();
      return;
    }
    const parts = selectionParts(range);
    if (!parts.length) {
      hideSelection();
      return;
    }
    selectedRange = { parts };
    const rect = range.getBoundingClientRect();
    const menu = $("selection-menu");
    menu.hidden = false;
    menu.style.left = `${Math.max(8, Math.min(window.innerWidth - menu.offsetWidth - 8, event?.clientX || rect.left))}px`;
    menu.style.top = `${Math.max(8, Math.min(window.innerHeight - menu.offsetHeight - 8, event?.clientY || rect.bottom + 8))}px`;
  }
  $("passage-content").addEventListener("contextmenu", (event) => {
    captureSelection(event);
    if (selectedRange) event.preventDefault();
  });
  $("passage-pane").addEventListener("keydown", (event) => {
    if (event.shiftKey && event.key === "F10") {
      captureSelection();
      if (selectedRange) {
        event.preventDefault();
        $("highlight-selection").focus();
      }
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") hideSelection();
  });
  $("selection-menu").addEventListener("pointerdown", (event) =>
    event.preventDefault(),
  );
  document.addEventListener("pointerdown", (event) => {
    if (
      !event.target.closest("#selection-menu, #passage-content, #note-dialog")
    )
      hideSelection();
    if (!event.target.closest(".has-note, #note-tooltip"))
      $("note-tooltip").hidden = true;
  });
  $("passage-pane").addEventListener("scroll", () => {
    hideSelection();
    $("note-tooltip").hidden = true;
  });
  window.addEventListener("resize", () => {
    hideSelection();
    $("note-tooltip").hidden = true;
  });
  function eraseOverlap(parts) {
    parts.forEach((part) => {
      active.annotations = active.annotations.flatMap((annotation) => {
        if (
          annotation.key !== part.key ||
          annotation.end <= part.start ||
          annotation.start >= part.end
        )
          return [annotation];
        const remaining = [];
        if (annotation.start < part.start)
          remaining.push({ ...annotation, end: part.start });
        if (annotation.end > part.end)
          remaining.push({ ...annotation, start: part.end });
        return remaining;
      });
    });
  }
  function annotate(note, removeOnly) {
    if (!active || !selectedRange) return;
    const parts = selectedRange.parts;
    eraseOverlap(parts);
    if (!removeOnly)
      parts.forEach((part) => active.annotations.push({ ...part, note }));
    saveActive();
    window.getSelection()?.removeAllRanges();
    hideSelection();
    paintAnnotations();
  }
  $("highlight-selection").addEventListener("click", () => annotate("", false));
  $("clear-selection").addEventListener("click", () => annotate("", true));
  $("note-selection").addEventListener("click", () => {
    if (!selectedRange) return;
    $("selection-menu").hidden = true;
    noteRange = selectedRange;
    $("note-title").textContent = "Passage note";
    $("note-delete").hidden = true;
    $("note-editor").value = "";
    $("note-editor").setCustomValidity("");
    showDialog("note-dialog");
    $("note-editor").focus();
  });
  $("note-delete").addEventListener("click", () => {
    $("note-dialog").close();
    selectedRange = noteRange;
    annotate("", false);
    noteRange = null;
  });
  $("clear-all-selection").addEventListener("click", () => {
    hideSelection();
    $("clear-highlights").click();
  });
  $("note-save").addEventListener("click", () => {
    const note = $("note-editor").value.trim();
    if (!note) {
      $("note-editor").setCustomValidity("Write a note before saving.");
      $("note-editor").reportValidity();
      return;
    }
    $("note-dialog").close();
    selectedRange = noteRange;
    annotate(note, false);
    noteRange = null;
  });
  $("note-editor").addEventListener("input", () =>
    $("note-editor").setCustomValidity(""),
  );
  $("note-cancel").addEventListener("click", () => {
    $("note-dialog").close();
    hideSelection();
  });
  $("note-dialog").addEventListener("cancel", hideSelection);
  $("clear-highlights").addEventListener("click", async () => {
    if (!active?.annotations.length) {
      announce("There are no highlights to clear.");
      return;
    }
    const id = active.id;
    if (
      (await confirmAction(
        "Clear all highlights and notes?",
        "Remove all passage highlights and notes in this attempt, across all three parts?",
        "Clear highlights",
      )) &&
      active?.id === id
    ) {
      active.annotations = [];
      saveActive();
      paintAnnotations();
    }
  });
  function paintAnnotations() {
    if (!active) return;
    $("passage-content")
      .querySelectorAll("[data-text-key]")
      .forEach((element) => {
        const text = element.textContent;
        const annotations = active.annotations
          .filter(
            (item) =>
              item.key === element.dataset.textKey &&
              item.start >= 0 &&
              item.end <= text.length &&
              item.end > item.start,
          )
          .sort((a, b) => a.start - b.start);
        element.replaceChildren();
        let cursor = 0;
        annotations.forEach((annotation) => {
          if (annotation.start < cursor) return;
          element.append(
            document.createTextNode(text.slice(cursor, annotation.start)),
          );
          const mark = node(
            "mark",
            `annotation${annotation.note ? " has-note" : ""}`,
            text.slice(annotation.start, annotation.end),
          );
          mark.dataset.start = annotation.start;
          mark.dataset.end = annotation.end;
          if (annotation.note) {
            mark.tabIndex = 0;
            mark.dataset.note = annotation.note;
            mark.title = annotation.note;
            mark.setAttribute(
              "aria-label",
              `${mark.textContent}. Note: ${annotation.note}`,
            );
          }
          element.append(mark);
          cursor = annotation.end;
        });
        element.append(document.createTextNode(text.slice(cursor)));
      });
  }
  function showNote(event) {
    const mark = event.target.closest(".has-note");
    if (!mark) return;
    if (event.type === "click" || event.type === "keydown") {
      if (!active || !window.getSelection()?.isCollapsed) return;
      selectedRange = {
        parts: [
          {
            key: mark.closest("[data-text-key]").dataset.textKey,
            start: Number(mark.dataset.start),
            end: Number(mark.dataset.end),
          },
        ],
      };
      noteRange = selectedRange;
      $("note-editor").value = mark.dataset.note;
      $("note-editor").setCustomValidity("");
      $("note-title").textContent = "Edit passage note";
      $("note-delete").hidden = false;
      $("note-tooltip").hidden = true;
      showDialog("note-dialog");
      return;
    }
    const tooltip = $("note-tooltip");
    tooltip.textContent = mark.dataset.note;
    tooltip.hidden = false;
    const rect = mark.getBoundingClientRect();
    tooltip.style.left = `${Math.max(8, Math.min(window.innerWidth - tooltip.offsetWidth - 8, rect.left))}px`;
    tooltip.style.top = `${Math.max(8, Math.min(window.innerHeight - tooltip.offsetHeight - 8, rect.bottom + 5))}px`;
  }
  ["pointerover", "click", "focusin"].forEach((type) =>
    $("passage-content").addEventListener(type, showNote),
  );
  $("passage-content").addEventListener("keydown", (event) => {
    if (event.key === "Escape") $("note-tooltip").hidden = true;
    if (event.key === "Enter" || event.key === " ") {
      if (event.target.closest(".has-note")) {
        event.preventDefault();
        showNote(event);
      }
    }
  });
  $("passage-content").addEventListener("pointerout", (event) => {
    if (
      event.target.closest(".has-note") &&
      !event.relatedTarget?.closest?.("#note-tooltip")
    )
      $("note-tooltip").hidden = true;
  });
  $("note-tooltip").addEventListener("pointerleave", () => {
    $("note-tooltip").hidden = true;
  });

  document.addEventListener("visibilitychange", () => {
    if (active) {
      saveActive();
      if (!document.hidden) tick();
    }
  });
  window.addEventListener("pagehide", saveActive);
  // Avoid competing writers: a second tab changing this test makes this tab read-only until reload.
  window.addEventListener("storage", (event) => {
    if (
      ![KEYS.content, KEYS.active, KEYS.history].includes(event.key) &&
      event.key !== null
    )
      return;
    clearInterval(timerInterval);
    active = null;
    if (confirmResolve) settleConfirm(false);
    if ($("note-dialog").open) $("note-dialog").close();
    hideSelection();
    $("storage-warning").textContent =
      "This test changed in another tab. Reload this page before continuing so you use the latest saved content and answers.";
    $("storage-warning").hidden = false;
    document
      .querySelectorAll("main button, main input, main textarea, main select")
      .forEach((element) => {
        element.disabled = true;
      });
  });
  renderHome();
  switchView("home");
  if (restoredData && !data)
    loadMessage([
      "Saved content is invalid. Please import your C19-1 JSON again.",
    ]);
  if (active) startTimer();
})();
