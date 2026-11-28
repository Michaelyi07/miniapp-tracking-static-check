// Sample FAQ page (fictional data only). All calls valid.
import { track } from "../tracking/trk";

Page({
  onAsk(question: string, hit: boolean) {
    track("faq_ask", { question_len: question.length, hit_faq: hit });
  },
  onFeedback(answerId: string, useful: boolean) {
    track("faq_feedback", { answer_id: answerId, useful });
  },
});
