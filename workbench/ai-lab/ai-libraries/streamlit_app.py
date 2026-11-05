"""Streamlit ticket-triage chat: session_state history, cached baseline, streamed reply and feedback.

Run:  streamlit run streamlit_app.py
"""
import streamlit as st

from triage import baseline, llm_triage, stream_reply

st.set_page_config(page_title="Ticket triage", page_icon=":ticket:")
st.title("Ticket triage")
st.caption("Paste a customer email. The script reruns on every interaction; state lives in st.session_state.")


@st.cache_resource                       # one fitted pipeline per process, shared by all sessions (no user data)
def get_baseline():
    return baseline()


get_baseline()

if "turns" not in st.session_state:      # per-session, survives reruns
    st.session_state.turns = []

for i, turn in enumerate(st.session_state.turns):
    with st.chat_message("user"):
        st.markdown(turn["email"])
    with st.chat_message("assistant"):
        t = turn["triage"]
        st.markdown(f"**{t['label']}** / {t['priority']}  \n_evidence:_ {t['evidence']}  \n_source:_ {t['source']}")
        st.markdown(turn["reply"])
        st.feedback("thumbs", key=f"fb_{i}")

if email := st.chat_input("Paste a customer email"):
    with st.chat_message("user"):
        st.markdown(email)
    with st.chat_message("assistant"):
        with st.status("Triaging...", expanded=False) as status:
            t = llm_triage(email)
            status.update(label=f"Triaged as {t.label} ({t.source})", state="complete")
        st.markdown(f"**{t.label}** / {t.priority}  \n_evidence:_ {t.evidence}")
        reply = st.write_stream(stream_reply(email, t))
    st.session_state.turns.append({"email": email, "triage": t.model_dump(), "reply": reply})
    st.rerun()                            # redraw so the new turn gets its feedback widget
