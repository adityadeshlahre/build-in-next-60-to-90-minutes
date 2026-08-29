class Participant {
  constructor(id, phone, language) {
    this.id = id;
    this.phone = phone;
    this.language = language;
  }
}

class Question {
  constructor(id, text, topic, priority = 1) {
    this.id = id;
    this.text = text;
    this.topic = topic;
    this.priority = priority;
  }
}

class Response {
  constructor(questionId, transcript) {
    this.questionId = questionId;
    this.transcript = transcript;
  }
}

class Interview {
  constructor(id, participantId, questionPool) {
    this.id = id;
    this.participantId = participantId;
    this.questionPool = questionPool; // array of Question
    this.responses = []; // array of Response
    this.state = "IDLE"; // managed by InterviewStateMachine
  }
}

const TRANSITIONS = {
  IDLE: ["CALLING", "FAILED"],
  CALLING: ["INTERVIEWING", "FAILED"], // no answer / busy
  INTERVIEWING: ["TRANSCRIBING", "FAILED"], // dropped call
  TRANSCRIBING: ["ANALYZING"],
  ANALYZING: ["COMPLETED", "FAILED"],
  COMPLETED: [],
  FAILED: ["CALLING"], // retry
};

class InterviewStateMachine {
  constructor(interview) {
    this.interview = interview;
  }

  transition(next) {
    if (!TRANSITIONS[this.interview.state].includes(next)) {
      throw new Error(`Invalid transition: ${this.interview.state} -> ${next}`);
    }
    this.interview.state = next;
    return next;
  }
}

function nextQuestion(pool, responses, skipTopics = []) {
  const answered = new Set(responses.map((r) => r.questionId));
  return (
    pool
      .filter((q) => !answered.has(q.id) && !skipTopics.includes(q.topic))
      .sort((a, b) => b.priority - a.priority)[0] ?? null
  );
}

class WebhookProcessor {
  // prod: Redis SETNX key `call:{callId}:event:{eventId}` — Map is the demo stand-in
  constructor(seen = new Map()) {
    this.seen = seen;
  }

  handle(event) {
    const key = `${event.callId}:${event.type}`;
    if (this.seen.has(key)) return null; // duplicate delivery — drop
    this.seen.set(key, event);
    return event;
  }
}

function demo() {
  const iv = new Interview("iv-1", "p-1", [
    new Question("q1", "What do you buy online?", "shopping", 2),
    new Question("q2", "How do you pay?", "payments", 1),
  ]);
  const sm = new InterviewStateMachine(iv);

  sm.transition("CALLING");
  sm.transition("INTERVIEWING");
  iv.responses.push(new Response("q1", "Groceries on WhatsApp"));
  console.log("next:", nextQuestion(iv.questionPool, iv.responses).id); // q2 (q1 answered)
  console.log(
    "steer skip:",
    nextQuestion(iv.questionPool, iv.responses, ["payments"]),
  ); // null

  try {
    sm.transition("COMPLETED");
  } catch (e) {
    // invalid from INTERVIEWING
    console.log("guard ok:", e.message);
  }

  const wp = new WebhookProcessor();
  const evt = { callId: "iv-1", type: "call.ended", ts: 1 };
  wp.handle(evt);
  console.log("dup dropped:", wp.handle(evt) === null); // true
}
demo();
