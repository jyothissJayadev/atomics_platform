import { useState } from "react";
import { Link, useOutletContext } from "react-router-dom";

const agents = ["Order support", "Appointment scheduling"];
const button = "rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50";
const panel = "mt-5 space-y-4 rounded-xl border border-slate-200 bg-white p-5";

export default function DemoPage({ section }) {
  const { connection, setConnection, agent, setAgent } = useOutletContext();
  const [result, setResult] = useState("");
  const title = { connections: "Meta connections", numbers: "WhatsApp numbers", agents: "Agents" }[section];

  return (
    <main className="mx-auto max-w-3xl px-5 py-8 sm:p-10">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-slate-600">Demo workspace. Uses sample data and does not connect to Meta or send messages.</p>
      {section === "connections" && (
        <div className={panel}>
          <h2 className="font-semibold">WhatsApp Business Coexistence</h2>
          <p className="text-sm text-slate-600">In a live workspace, Meta Embedded Signup authorizes your business and checks whether your existing WhatsApp Business app number can also use Cloud API.</p>
          <p role="status" className="text-sm">Demo status: {connection ? "Sample Meta account connected" : "No sample account connected"}</p>
          {connection ? (
            <div className="flex flex-wrap items-center gap-4">
              <Link to="/whatsapp/numbers" className="text-sm font-medium text-indigo-700 underline">Manage sample number</Link>
              <button className="rounded-lg border border-slate-300 px-4 py-2 text-sm" onClick={() => { setConnection(false); setAgent(""); }}>Disconnect demo account</button>
            </div>
          ) : (
            <button className={button} onClick={() => setConnection(true)}>Simulate Meta signup</button>
          )}
        </div>
      )}
      {section === "numbers" && (
        <div className={panel}>
          {connection ? (
            <>
              <h2 className="font-semibold">+1 202-555-0147</h2>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div><dt className="text-slate-500">Connection type</dt><dd>Business app + Cloud API</dd></div>
                <div><dt className="text-slate-500">Assigned agent</dt><dd>{agent || "Unassigned"}</dd></div>
              </dl>
              <Link to="/agents" className="inline-block text-sm font-medium text-indigo-700 underline">Manage agent assignment</Link>
            </>
          ) : <Link to="/connections" className="text-sm font-medium text-indigo-700 underline">Connect a sample Meta account first</Link>}
        </div>
      )}
      {section === "agents" && (
        <div className={panel}>
          <h2 className="font-semibold">Assign an agent to the sample number</h2>
          {connection ? (
            <>
              <label className="block text-sm font-medium" htmlFor="assigned-agent">Agent for +1 202-555-0147</label>
              <select id="assigned-agent" value={agent} className="w-full rounded-lg border border-slate-300 p-2 text-sm" onChange={(event) => { setAgent(event.target.value); setResult(""); }}>
                <option value="">Unassigned</option>
                {agents.map((name) => <option key={name}>{name}</option>)}
              </select>
              <p className="text-sm text-slate-600">If the customer asks for a person, the workflow hands the conversation to the business support team.</p>
              <button disabled={!agent} className={button} onClick={() => setResult(`${agent} preview: “I’ll hand this conversation to our support team.”`)}>Preview human handoff</button>
              {result && <p role="status" className="rounded-lg bg-slate-50 p-3 text-sm">{result}</p>}
            </>
          ) : <Link to="/connections" className="text-sm font-medium text-indigo-700 underline">Connect a sample Meta account first</Link>}
        </div>
      )}
      <Link to="/learn-more" className="mt-6 inline-block text-sm text-indigo-700 underline">Read the setup guide</Link>
    </main>
  );
}
