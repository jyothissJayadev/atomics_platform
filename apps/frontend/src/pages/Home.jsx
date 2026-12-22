import { createElement } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Inbox, MessagesSquare, Users, Workflow } from "lucide-react";

const features = [
  [Inbox, "One shared inbox", "Bring eligible individual chats into your workspace. See replies from the team and your connected phone."],
  [Workflow, "Answers from your business", "Add opening hours, services and policies. Choose whether to authorize AI and turn on automatic replies."],
  [Users, "Human support", "Take over a conversation, record a customer’s preferences and use approved message templates for follow-ups."],
];

export default function Home() {
  return <>
    <section className="grid gap-10 py-12 lg:grid-cols-[1.2fr_1fr] lg:items-center lg:py-20">
      <div>
        <p className="font-medium text-teal-800">Customer support for WhatsApp Business</p>
        <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">Keep your number. Give your team a shared inbox.</h1>
        <p className="my-6 text-lg leading-8 text-slate-600">Connect your existing WhatsApp Business app, automate routine questions and let your team step in when a customer needs help.</p>
        <div className="flex flex-wrap items-center gap-5">
          <Link className="inline-flex items-center gap-2 rounded-xl bg-teal-800 px-5 py-3 font-medium text-white hover:bg-teal-900" to="/connections">Open workspace <ArrowRight size={18}/></Link>
          <Link className="font-medium underline underline-offset-4" to="/learn-more">How connection works</Link>
        </div>
      </div>
      <figure className="rounded-3xl bg-teal-950 p-6 text-sm text-white shadow-lg">
        <figcaption className="mb-6 flex items-center gap-3 border-b border-teal-700 pb-4"><MessagesSquare/> Example conversation</figcaption>
        <p className="w-fit rounded-2xl rounded-bl-sm bg-white p-4 text-slate-800">Are you open on Saturday?</p>
        <p className="ml-auto mt-4 w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-teal-100 p-4 text-teal-950">Yes, we’re open from 10 am to 5 pm. Would you like to ask about a booking?</p>
        <p className="mt-4 w-fit rounded-2xl rounded-bl-sm bg-white p-4 text-slate-800">Can I speak to someone?</p>
        <p className="mt-5 text-center text-teal-100">Handed over to the team</p>
      </figure>
    </section>
    <section className="grid gap-7 border-t border-slate-200 py-9 sm:grid-cols-3">
      {features.map(([Icon, title, body]) => <div key={title}>
        {createElement(Icon, { className: "mb-4 text-teal-800" })}<h2 className="font-semibold">{title}</h2>
        <p className="mt-2 leading-7 text-slate-600">{body}</p>
      </div>)}
    </section>
    <p className="text-sm text-slate-600">Eligibility and API charges depend on Meta. Read <Link className="underline" to="/data-sharing">how data is shared</Link> before connecting.</p>
  </>;
}
