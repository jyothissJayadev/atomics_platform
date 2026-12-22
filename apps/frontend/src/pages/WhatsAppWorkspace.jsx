import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { io } from "socket.io-client";
import api from "../Api/api";
import { getMeApi } from "../Api/authApi";
import { setAuth } from "../store/authSlice";

const acceptedVersion = "2026-12-20";
const input = "block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm";
const button = "rounded-lg bg-indigo-700 px-4 py-2 text-sm text-white disabled:opacity-50";
const panel = "space-y-3 rounded-xl border border-slate-200 bg-white p-5";

function loadFacebook({ appId, version }) {
  if (window.FB) {
    window.FB.init({ appId, version, xfbml: false });
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://connect.facebook.net/en_US/sdk.js";
    script.async = true;
    script.onload = () => {
      if (!window.FB) return reject(new Error("The Meta SDK could not initialize"));
      window.FB.init({ appId, version, xfbml: false });
      resolve();
    };
    script.onerror = () => { script.remove(); reject(new Error("Could not load the Meta SDK")); };
    document.head.append(script);
  });
}

function Connections({ studio, state, base, refresh, run }) {
  const dispatch = useDispatch();
  const [ready, setReady] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [signupError, setSignupError] = useState("");
  const [authority, setAuthority] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [disconnectName, setDisconnectName] = useState("");
  const [signupBusy, setSignupBusy] = useState(false);
  const attempt = useRef(null);
  const finishSignup = useRef(null);
  const timer = useRef(null);
  const signup = state.signup;
  const { appId, version, configId } = signup || {};
  const connection = state.connection;

  useEffect(() => {
    if (!appId || !state.canManage) return;
    let active = true;
    loadFacebook({ appId, version }).then(() => { if (active) setReady(true); })
      .catch((error) => { if (active) setSignupError(error.message); });
    return () => { active = false; };
  }, [appId, version, state.canManage]);

  useEffect(() => {
    function finish() {
      const current = attempt.current;
      if (!current?.code || !current?.phoneNumberId || !current?.wabaId) return;
      attempt.current = null;
      clearTimeout(timer.current);
      run(async () => {
        try {
          await api.post(`${base}/connect`, current);
        } finally {
          setSignupBusy(false);
          await refresh();
        }
      });
    }
    function receive(event) {
      if (!attempt.current || !["https://www.facebook.com", "https://web.facebook.com"].includes(event.origin)) return;
      let message;
      try { message = typeof event.data === "string" ? JSON.parse(event.data) : event.data; }
      catch { return; }
      if (message?.type !== "WA_EMBEDDED_SIGNUP") return;
      const data = message.data;
      if (message.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING" && data?.is_on_biz_app && data.messaging_account_ids?.length === 1) {
        Object.assign(attempt.current, { phoneNumberId: data.phone_number_id, wabaId: data.messaging_account_ids[0] });
        finish();
      } else if (["FINISH", "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING", "CANCEL", "ERROR"].includes(message.event)) {
        attempt.current = null;
        clearTimeout(timer.current);
        setSignupBusy(false);
        setSignupError(message.event === "CANCEL" ? "Signup was cancelled." : "Select one existing WhatsApp Business app number in Meta.");
      }
    }
    finishSignup.current = finish;
    window.addEventListener("message", receive);
    return () => {
      finishSignup.current = null;
      window.removeEventListener("message", receive);
    };
  }, [base, refresh, run]);

  useEffect(() => () => clearTimeout(timer.current), []);

  function launch() {
    setSignupError("");
    setSignupBusy(true);
    attempt.current = { authority, acceptedVersion };
    timer.current = setTimeout(() => {
      attempt.current = null;
      setSignupError("Signup timed out. Start again.");
      setSignupBusy(false);
    }, 10 * 60_000);
    window.FB.login(({ authResponse }) => {
      if (attempt.current && authResponse?.code) {
        attempt.current.code = authResponse.code;
        finishSignup.current?.();
      }
    }, {
      config_id: configId, response_type: "code", override_default_response_type: true,
      extras: { version: "v5" },
    });
  }

  return <>
    <section className={panel}>
      <p>Status: {connection?.status || "Not connected"}</p>
      {connection?.displayPhone && <p>{connection.displayPhone}</p>}
      {connection?.status === "connected" && <p>{connection.historyDeclined ? "History sharing was declined." : `History import: ${connection.historyProgress || 0}%`}</p>}
      {connection?.syncError && <p role="alert">{connection.syncError}</p>}
      {(!connection || connection.status === "disconnected") && state.canManage && (
        signup ? <fieldset disabled={signupBusy} className="space-y-3 text-sm">
          <legend className="font-semibold">Connect your WhatsApp Business number</legend>
          <p>We request your account and number details, contacts, messages, delivery updates and templates. You choose whether to share up to six months of eligible individual chats in Meta. AI replies stay off until authorized.</p>
          <p>Meta may charge for API messages. Linked devices may need reconnecting. <a className="underline" href="/learn-more" target="_blank" rel="noreferrer">Review feature changes</a></p>
          <label className="block"><input type="checkbox" checked={authority} onChange={e => setAuthority(e.target.checked)} /> I can authorize access for {studio.name}.</label>
          <label className="block"><input type="checkbox" checked={accepted} onChange={e => setAccepted(e.target.checked)} /> I accept the <a href="/terms-of-service" target="_blank" rel="noreferrer" className="underline">terms</a> and <a href="/data-processing" target="_blank" rel="noreferrer" className="underline">data processing agreement</a> and understand the <a href="/privacy-policy" target="_blank" rel="noreferrer" className="underline">privacy policy</a> and <a href="/data-sharing" target="_blank" rel="noreferrer" className="underline">data sharing</a>.</label>
          <button className={button} disabled={!ready || !authority || !accepted} onClick={launch}>Connect WhatsApp Business</button>
        </fieldset>
          : <p>Meta Embedded Signup is awaiting configuration.</p>
      )}
      {["pending", "connected"].includes(connection?.status) && state.canManage && (
        <button className={button} onClick={() => run(async () => { await api.post(`${base}/sync`); await refresh(); })}>Resume setup or sync</button>
      )}
      {signupError && <p role="alert">{signupError}</p>}
      <p className="text-sm text-slate-600">Keep WhatsApp Business open during history import. To disconnect Cloud API, open WhatsApp Business and go to Settings → Account → Business Platform → Disconnect Account.</p>
    </section>
    {state.canManage && ["connected", "pending"].includes(connection?.status) && <details className={panel}>
      <summary className="cursor-pointer font-semibold">Disconnect WhatsApp</summary>
      <p className="text-sm">Stops local messaging, sync and AI. Stored conversations and contacts remain. Also disconnect in WhatsApp Business to revoke platform access. <Link className="underline" to="/data-deletion">Deletion options</Link></p>
      <label className="block text-sm">Type {studio.name} to disconnect
        <input className={input} value={disconnectName} onChange={e => setDisconnectName(e.target.value)} />
      </label>
      <button className={button} disabled={disconnectName !== studio.name} onClick={() => run(async () => {
        const { data } = await api.post(`${base}/disconnect`, { confirmation: disconnectName });
        setDisconnectName("");
        await refresh();
        if (!data.unsubscribed) throw new Error("Disconnected locally. We could not confirm webhook removal. Revoke access in WhatsApp Business.");
      }, "Disconnected locally. Finish revoking access in WhatsApp Business.")}>Disconnect locally</button>
    </details>}
    {studio.isOwner && <form className={panel} onSubmit={(event) => {
      event.preventDefault();
      run(async () => {
        await api.delete(`/studio/${studio._id}`, { data: { confirmation } });
        const { data } = await getMeApi();
        dispatch(setAuth(data));
      });
    }}>
      <h2 className="font-semibold">Delete workspace</h2>
      <p className="text-sm">This permanently removes the workspace, team memberships, invitations, and WhatsApp data stored here. Your sign-in account and billing records remain available. To remove the Cloud API connection in WhatsApp itself, disconnect in the WhatsApp Business app before deleting.</p>
      <label className="block text-sm">Type {studio.name} to confirm
        <input className={input} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
      </label>
      <button className="rounded-lg bg-red-700 px-4 py-2 text-sm text-white disabled:opacity-50" disabled={confirmation !== studio.name}>Delete workspace</button>
    </form>}
  </>;
}

function Agent({ state, base, run, refresh }) {
  const [businessInfo, setBusinessInfo] = useState(state.connection.businessInfo || "");
  const [authorizeAI, setAuthorizeAI] = useState(state.connection.aiAuthorized);
  const [agentEnabled, setAgentEnabled] = useState(state.connection.agentEnabled);
  return <form className={panel} onSubmit={(event) => {
    event.preventDefault();
    run(async () => { await api.patch(`${base}/agent`, { businessInfo, agentEnabled, authorizeAI, acceptedVersion }); await refresh(); }, "Agent settings saved.");
  }}>
    <label className="block text-sm">Facts the support agent may use
      <textarea className={input} rows={7} maxLength={12000} value={businessInfo} disabled={!state.canManage} onChange={(event) => setBusinessInfo(event.target.value)} />
    </label>
    <p className="text-sm">Anthropic receives the template goal when an administrator requests a draft. For automatic replies, we send business facts and up to 12 recent text messages, which can include imported chats. Keep sensitive information out of prompts. <Link className="underline" to="/data-sharing">Data sharing</Link></p>
    <label className="block text-sm"><input type="checkbox" checked={authorizeAI} disabled={!state.canManage} onChange={e => {
      setAuthorizeAI(e.target.checked);
      if (!e.target.checked) setAgentEnabled(false);
    }} /> Authorize Anthropic processing for drafts and enabled replies. Clear and save to revoke.</label>
    {!state.aiAvailable && <p className="text-sm">Set up the AI provider to enable automatic replies.</p>}
    <label className="block text-sm"><input type="checkbox" checked={agentEnabled} disabled={!state.canManage || !authorizeAI || (!state.aiAvailable && !agentEnabled)} onChange={(event) => setAgentEnabled(event.target.checked)} /> Enable customer support replies</label>
    {state.canManage && <button className={button}>Save agent settings</button>}
  </form>;
}

function Inbox({ base, state, run }) {
  const [contacts, setContacts] = useState([]);
  const [messages, setMessages] = useState([]);
  const [recipient, setRecipient] = useState("");
  const [older, setOlder] = useState(false);
  const [reply, setReply] = useState("");
  const [evidence, setEvidence] = useState("");
  const [contactPages, setContactPages] = useState([]);
  const [media, setMedia] = useState(null);
  const contact = [...contacts, ...contactPages].find((item) => item.recipient === recipient);
  const thread = `${base}/contacts/${encodeURIComponent(recipient)}`;

  useEffect(() => {
    let active = true;
    const load = () => {
      api.get(`${base}/contacts`).then(({ data }) => { if (active) setContacts(data); }).catch(() => {});
      if (recipient && !older) api.get(`${thread}/messages`).then(({ data }) => { if (active) setMessages(data); }).catch(() => {});
    };
    load();
    const origin = (import.meta.env.VITE_API_URL || "http://localhost:5000/api").replace(/\/api\/?$/, "");
    const socket = io(origin || undefined, { auth: (done) => done({ token: localStorage.getItem("accessToken") }) });
    socket.on("connect", load);
    socket.on("whatsapp:inbox-changed", load);
    const timer = setInterval(load, 15000);
    return () => { active = false; clearInterval(timer); socket.disconnect(); };
  }, [base, recipient, thread, older]);

  useEffect(() => () => { if (media) URL.revokeObjectURL(media.url); }, [media]);

  const control = (changes) => run(async () => {
    const { data } = await api.patch(thread, changes);
    setContacts((items) => [data, ...items.filter((item) => item._id !== data._id)]);
  });

  return <section className={panel}>
    <label className="block text-sm">Conversation
      <select className={input} value={recipient} onChange={(event) => {
        setMessages([]); setOlder(false); setRecipient(event.target.value); setEvidence(""); setMedia(null);
      }}>
        <option value="">Choose a contact</option>
        {[...contacts, ...contactPages.filter((item) => !contacts.some((fresh) => fresh._id === item._id))].map((item) =>
          <option key={item._id} value={item.recipient}>{item.name || item.recipient}</option>)}
      </select>
    </label>
    {contacts.length === 50 && <button type="button" className="text-sm text-indigo-700" onClick={() => run(async () => {
      const { data } = await api.get(`${base}/contacts`, { params: { before: (contactPages.at(-1) || contacts.at(-1))._id } });
      setContactPages((items) => [...items, ...data]);
    })}>Load more contacts</button>}
    {contact && <>
      <p className="text-sm">Mode: {contact.handoff ? "Team" : "Agent eligible"} · Consent: {contact.consent}</p>
      {state.canReply && <div className="flex gap-3">
        <button className={button} onClick={() => control({ handoff: !contact.handoff })}>{contact.handoff ? "Return to agent" : "Take over"}</button>
      </div>}
      {messages.length >= 50 && <button className="text-sm text-indigo-700" onClick={() => run(async () => {
        setOlder(true);
        const { data } = await api.get(`${thread}/messages`, { params: { before: messages.at(-1)._id } });
        setMessages((items) => [...items, ...data]);
      })}>Load older messages</button>}
      <ol className="space-y-2">
        {[...messages].sort((a, b) => new Date(a.at) - new Date(b.at)).map((item) => (
          <li key={item._id} className="rounded-lg bg-slate-50 p-3 text-sm">
            <strong>{item.direction === "in" ? "Customer" : item.source}</strong> {item.text}
            {item.status && <small className="ml-2 text-slate-600">{item.status}</small>}
            {item.mediaId && <button className="ml-2 text-indigo-700 underline" onClick={() => run(async () => {
              const response = await api.get(`${base}/messages/${item._id}/media`, { responseType: "blob" });
              setMedia({ url: URL.createObjectURL(response.data), type: item.type });
            })}>Open attachment</button>}
          </li>
        ))}
      </ol>
      {media?.type === "image" && <img src={media.url} alt="WhatsApp attachment" className="max-h-64" />}
      {media?.type === "audio" && <audio src={media.url} controls />}
      {media?.type === "video" && <video src={media.url} controls className="max-h-64" />}
      {media && <a download="whatsapp-attachment" href={media.url} className="text-indigo-700 underline">Download attachment</a>}
      {state.canReply && <>
        <form className="space-y-2" onSubmit={(event) => {
          event.preventDefault();
          run(async () => {
            await api.post(`${thread}/reply`, { text: reply });
            setReply(""); setOlder(false);
            const { data } = await api.get(`${thread}/messages`);
            setMessages(data);
          });
        }}>
          <label className="block text-sm">Reply as the team<input className={input} value={reply} maxLength={4096} onChange={(event) => setReply(event.target.value)} /></label>
          <button className={button} disabled={!reply.trim()}>Send reply</button>
        </form>
        <label className="block text-sm">Consent evidence<input className={input} maxLength={500} value={evidence} onChange={(event) => setEvidence(event.target.value)} /></label>
        <div className="flex gap-2">
          <button className={button} disabled={!evidence.trim()} onClick={() => control({ consent: "opted-in", evidence })}>Record opt-in</button>
          <button className={button} disabled={!evidence.trim()} onClick={() => control({ consent: "opted-out", evidence })}>Record opt-out</button>
        </div>
      </>}
    </>}
  </section>;
}

const blank = { name: "", body: "", category: "UTILITY", language: "en_US", examples: "" };
const split = (value) => value.split("|").map((part) => part.trim()).filter(Boolean);

function Templates({ base, state, run }) {
  const [form, setForm] = useState(blank);
  const [goal, setGoal] = useState("");
  const [items, setItems] = useState([]);
  const [next, setNext] = useState(null);
  const [selected, setSelected] = useState("");
  const [recipient, setRecipient] = useState("");
  const [params, setParams] = useState("");
  const chosen = items.find((item) => item.id === selected && item.status === "APPROVED");

  const load = async (after) => {
    const { data } = await api.get(`${base}/templates`, { params: { after } });
    setItems((current) => after ? [...current, ...data.items] : data.items);
    setNext(data.next);
  };
  const binding = (field) => ({ value: form[field], onChange: (event) => setForm({ ...form, [field]: event.target.value }) });

  return <>
    {state.canManage && <form className={panel} onSubmit={(event) => {
      event.preventDefault();
      run(async () => {
        await api.post(`${base}/templates`, { ...form, examples: split(form.examples) });
        await load();
      }, "Template submitted to Meta.");
    }}>
      <p className="text-sm">{state.connection.aiAuthorized ? "Drafting sends your goal to Anthropic. Exclude customer details." : <Link className="underline" to="/agents">Authorize AI in Support agent to draft with Anthropic, or write the template manually.</Link>}</p>
      <label className="block text-sm">Template goal<input className={input} value={goal} onChange={(event) => setGoal(event.target.value)} /></label>
      <button type="button" className={button} disabled={!state.connection.aiAuthorized || !state.aiAvailable || !goal.trim()} onClick={() => run(async () => {
        const { data } = await api.post(`${base}/templates/draft`, { goal });
        setForm({ ...blank, name: String(data.name || ""), body: String(data.body || ""), category: data.category,
          examples: Array.isArray(data.examples) ? data.examples.join(" | ") : "" });
      })}>Draft with AI</button>
      <label className="block text-sm">Name<input required className={input} {...binding("name")} /></label>
      <label className="block text-sm">Language code<input required className={input} {...binding("language")} /></label>
      <label className="block text-sm">Category<select className={input} {...binding("category")}><option>UTILITY</option><option>MARKETING</option></select></label>
      <label className="block text-sm">Message body<textarea required className={input} maxLength={1024} {...binding("body")} /></label>
      <label className="block text-sm">Example values separated by |<input className={input} {...binding("examples")} /></label>
      <button className={button}>Submit to Meta</button>
    </form>}
    <section className={panel}>
      <button className={button} onClick={() => run(() => load())}>Refresh template status</button>
      <ul className="space-y-1 text-sm">{items.map((item) => <li key={item.id}>{item.name} · {item.language} · {item.status}</li>)}</ul>
      {next && <button className={button} onClick={() => run(() => load(next))}>Load more templates</button>}
    </section>
    {state.canReply && <form className={panel} onSubmit={(event) => {
      event.preventDefault();
      if (!chosen) return;
      run(() => api.post(`${base}/contacts/${encodeURIComponent(recipient.trim())}/template`, {
        name: chosen.name, language: chosen.language, params: split(params),
      }), "Template sent.");
    }}>
      <label className="block text-sm">Approved template<select className={input} value={selected} onChange={(event) => setSelected(event.target.value)}>
        <option value="">Choose a template</option>
        {items.filter((item) => item.status === "APPROVED").map((item) => <option key={item.id} value={item.id}>{item.name} · {item.language}</option>)}
      </select></label>
      <label className="block text-sm">Opted-in contact’s number or WhatsApp user ID<input required className={input} value={recipient} onChange={(event) => setRecipient(event.target.value)} /></label>
      <label className="block text-sm">Template values separated by |<input className={input} value={params} onChange={(event) => setParams(event.target.value)} /></label>
      <button className={button} disabled={!chosen || !recipient.trim()}>Send approved template</button>
    </form>}
  </>;
}

export default function WhatsAppWorkspace({ section }) {
  const studio = useSelector((store) => store.auth.studio);
  return <Workspace key={studio?._id} studio={studio} section={section} />;
}

function Workspace({ studio, section }) {
  const [state, setState] = useState(null);
  const [notice, setNotice] = useState(null);
  const base = studio ? `/studio/${studio._id}/whatsapp` : null;
  const run = useCallback(async (work, message) => {
    setNotice(null);
    try {
      await work();
      if (message) setNotice({ message });
    } catch (error) {
      setNotice({ error: true, message: error.response?.data?.error || error.message });
    }
  }, []);
  const refresh = useCallback(async () => {
    if (!base) return;
    const { data } = await api.get(base);
    setState(data);
  }, [base]);

  useEffect(() => {
    if (!base) return;
    const kickoff = setTimeout(() => void run(refresh), 0);
    const timer = setInterval(() => void refresh().catch(() => {}), 8000);
    return () => { clearTimeout(kickoff); clearInterval(timer); };
  }, [base, refresh, run]);

  const title = { connections: "Meta connections", numbers: "WhatsApp number", agents: "Support agent", inbox: "WhatsApp inbox", templates: "Message templates" }[section];
  return <main className="mx-auto max-w-3xl space-y-5 px-5 py-8 sm:p-10">
    <h1 className="text-2xl font-semibold">{title}</h1>
    {notice && <p role={notice.error ? "alert" : "status"} className={notice.error ? "text-red-700" : "text-emerald-700"}>{notice.message}</p>}
    {!studio && <Link className="text-indigo-700 underline" to="/settings">Create a workspace in Settings</Link>}
    {studio && !state && !notice && <p>Loading workspace…</p>}
    {studio && section === "connections" && <Connections studio={studio} state={state || {}} base={base} refresh={refresh} run={run} />}
    {studio && state && section !== "connections" && (state.connection?.status !== "connected"
      ? <Link className="text-indigo-700 underline" to="/connections">Connect WhatsApp Business</Link>
      : <>
        {section === "numbers" && <section className={panel}><p>{state.connection.displayPhone}</p><p>WhatsApp Business app and Cloud API</p></section>}
        {section === "agents" && <Agent key={String(state.connection.aiAuthorized) + state.connection.agentEnabled} state={state} base={base} run={run} refresh={refresh} />}
        {section === "inbox" && <Inbox base={base} state={state} run={run} />}
        {section === "templates" && <Templates base={base} state={state} run={run} />}
      </>)}
  </main>;
}
