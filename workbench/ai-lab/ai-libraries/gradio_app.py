"""Gradio 6 ticket-triage app: Blocks layout, validated triage, a streaming suggested reply and thumbs feedback.

Run:  python gradio_app.py
"""
import json

import gradio as gr

from triage import llm_triage, stream_reply

FEEDBACK_LOG = "feedback.jsonl"


def triage(email, history):
    if not email.strip():
        raise gr.Error("Paste an email first.")
    t = llm_triage(email)
    history = history + [{"email": email, "triage": t.model_dump()}]          # per-session gr.State
    return f"{t.label} / {t.priority}", t.model_dump(), history


def reply(email, history):
    if not history:
        raise gr.Error("Run triage first.")
    from triage import Triage

    t = Triage.model_validate(history[-1]["triage"])
    partial = ""
    for chunk in stream_reply(email, t):
        partial += chunk
        yield partial                                    # yield the accumulated text: each yield replaces the output


def feedback(rating, history):
    if history:
        with open(FEEDBACK_LOG, "a", encoding="utf-8") as f:
            f.write(json.dumps({"rating": rating, **history[-1]}) + "\n")
    return f"Thanks, recorded: {rating}"


with gr.Blocks() as demo:
    gr.Markdown("# Ticket triage\nValidated LLM output with a baseline fallback. Works offline.")
    history = gr.State([])
    with gr.Row():
        email = gr.Textbox(label="Customer email", lines=8,
                           placeholder="I was charged twice this month...")
        with gr.Column():
            summary = gr.Textbox(label="Label / priority", interactive=False)
            detail = gr.JSON(label="Validated output")
    with gr.Row():
        triage_btn = gr.Button("Triage", variant="primary")
        reply_btn = gr.Button("Draft reply")
    draft = gr.Textbox(label="Suggested reply (streams)", lines=5)
    with gr.Row():
        up = gr.Button("Helpful")
        down = gr.Button("Not helpful")
    status = gr.Markdown()

    triage_btn.click(triage, [email, history], [summary, detail, history], concurrency_limit=4)
    reply_btn.click(reply, [email, history], draft, concurrency_limit=4)
    up.click(lambda h: feedback("up", h), history, status)
    down.click(lambda h: feedback("down", h), history, status)
    gr.Examples(["I was charged twice this month", "The app crashes when I open settings",
                 "Do you have a student discount?"], inputs=email)

if __name__ == "__main__":
    demo.queue().launch(theme=gr.themes.Soft())          # Gradio 6: theme is a launch() argument
