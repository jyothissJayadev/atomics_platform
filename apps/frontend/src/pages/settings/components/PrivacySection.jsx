import { Link } from "react-router-dom";

const choices = [
  ["/agents", "Manage AI processing", "Review authorization, turn off automatic replies or revoke AI processing and save."],
  ["/connections", "Manage WhatsApp data", "Disconnect locally or, as owner, permanently delete the workspace. Revoke platform access in WhatsApp Business separately."],
  ["/settings/help?privacy=deletion", "Request deletion", "Request deletion of your login, WhatsApp records or other personal data. Track the request in Get Help."],
  ["/settings/help?privacy=access", "Request access or correction", "Tell us which records you want to access, export or correct."],
  ["/data-sharing", "Review data sharing", "See which information Meta, your team and service providers receive."],
];

export default function PrivacySection() {
  return <section>
    <h1 className="text-xl font-semibold">Privacy and data</h1>
    {choices.map(([to, title, description]) => <div key={to} className="border-b py-5">
      <Link to={to} className="font-medium text-teal-800 underline">{title}</Link>
      <p className="mt-1 text-sm text-slate-600">{description}</p>
    </div>)}
  </section>;
}
