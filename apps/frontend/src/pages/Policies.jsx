import Home from "./Home";
import { Link } from "react-router-dom";

const messagingPolicy = "https://business.whatsapp.com/policy";
const solutionTerms = "https://www.whatsapp.com/legal/business-solution-terms/";
const coexistenceGuide = "https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users/";
const contact = import.meta.env.VITE_POLICY_CONTACT_EMAIL?.trim();
const operator = import.meta.env.VITE_POLICY_OPERATOR_NAME?.trim() || "the operator of Agentic Bot";

const env = import.meta.env;
const support = env.VITE_SUPPORT_EMAIL?.trim() || contact;
const ai = ["Optional AI processing", "With administrator authorization, Anthropic receives a template goal when you request a draft. If automatic replies are also enabled, we send business facts and up to 12 recent text messages with their direction, potentially including imported chats and personal information in the text. Keep sensitive data out of instructions. Clear authorization in Support agent and save to stop future AI requests. Manual messaging remains available."];
const retention = ["Retention and disconnection", env.VITE_RETENTION_NOTICE?.trim() || "Disconnecting stops local messaging and removes the stored integration token. Contacts, opt-out records and conversations can remain after disconnection. We remove local WhatsApp records on workspace deletion. Completed webhook payloads are cleared and queue records are scheduled to expire after seven days. Login, support and billing records are handled separately. Ask us about deletion of specific records, backup expiry and legal retention."];
const pages = {
  "/about": {
    title: "About Agentic Bot",
    sections: [
      ["Who we are", `Agentic Bot is operated by ${operator}. We help businesses manage customer enquiries using their existing WhatsApp Business number.`],
      ["How we work", "Each business chooses which staff can access its workspace, what information its assistant can use and when to transfer conversations to staff. Meta handles authorization of the business account."],
    ],
  },
  "/data-sharing": {
    title: "How data is shared",
    sections: [
      ["When you connect", "Meta provides authorized account and phone identifiers, a credential for API operations and updates about your connection. We request contact sync and eligible individual chat history. You choose history sharing during Meta signup. Imported contacts do not establish marketing consent."],
      ["When customers message you", "Our servers receive customer identifiers, profile names, messages, media references, timestamps and delivery events. Authorized members can access inbox data. We send replies, recipient details and submitted templates to Meta for delivery or review. Replies from the business phone may appear in the inbox."],
      ai, retention,
      ["Your customers", "Explain these uses to customers, obtain permissions where required and provide a human contact. To exercise your rights as a customer, identify the business you messaged when contacting us."],
    ],
  },
  "/subprocessors": {
    title: "Service providers and subprocessors",
    sections: [
      ["Meta and WhatsApp", "Provide account authorization, business messaging, contact and history synchronization and template review under their own applicable terms."],
      ["Google", "Handles Google sign-in when selected."],
      ai,
      ...[[env.VITE_HOSTING_PROVIDER, "Application hosting and request processing"], [env.VITE_DATABASE_PROVIDER, "Account, workspace and conversation storage"], [env.VITE_EMAIL_PROVIDER, "Authentication and service email"], [env.VITE_PAYMENT_PROVIDER, "Subscription payments"]]
        .filter(([name]) => name?.trim()).map(([name, purpose]) => [purpose, name]),
      ["Infrastructure and transfers", "Hosting, database, email and billing providers process information needed to deliver their services. Contact us for the current provider list, processing locations and applicable transfer arrangements."],
    ],
  },
  "/security": {
    title: "Security and access",
    sections: [
      ["Workspace controls", "Active members have role-based access. Workspace administrators manage connections and AI settings. Only the owner can delete a workspace. Remove access when staff leave."],
      ["Integration credentials", "The backend encrypts stored WhatsApp tokens and checks webhook signatures. Never send tokens, one-time codes or customer transcripts in a support request."],
      ["Report an issue", "Contact support with the time, affected workspace and a description. If you suspect unauthorized access, revoke the integration in WhatsApp Business."],
    ],
  },
  "/privacy-policy": {
    title: "Privacy policy",
    sections: [
      ["Scope and responsibility", `Agentic Bot is operated by ${operator}. We handle workspace account data to provide and administer the service. When a business connects WhatsApp, that business determines how to handle its customer conversations. We process that conversation data on its documented instructions to operate the integration.`],
      ["What we process", "We process account and work contact information, authentication and session data, workspace membership, billing records, support requests, and security logs. A live WhatsApp connection may add authorized business account and phone number identifiers, integration credentials, message content and attachments, delivery events, and agent routing and handoff records. If you authorize history sharing during Meta onboarding, the integration may receive the history Meta makes available for that connection."],
      ["How we use it", "We use account information to authenticate users, deliver and support the service, manage billing, prevent abuse, and comply with legal obligations. Where applicable, the basis is performing our agreement, legitimate interests in operating a secure service, legal obligations, or consent where required. We use WhatsApp data only to provide the business’s authorized messaging workflow. We do not sell that data or use it to train AI models."],
      ["Who may receive it", "Meta and WhatsApp operate their own services. Authorized workspace members and providers supporting hosting, identity, payments, or approved agent processing receive the data needed for their role. Providers handling WhatsApp Business Solution Data must operate under written instructions and applicable safeguards. We may disclose data where legally required. Where applicable, international transfers require appropriate safeguards."],
      ai, retention,
      ["Storage and choices", "We retain data as needed to provide the service, fulfill the business’s documented instructions, investigate misuse, and meet legal obligations. Browser storage keeps account sessions working. Where applicable, you may request access, correction, deletion, portability, or restriction, or object to processing. Contact the business you messaged about its own records and follow our data deletion instructions for data we hold."],
    ],
  },
  "/terms-of-service": {
    title: "Terms of service",
    sections: [
      ["Who may use the service", `These terms cover your business workspace with ${operator}. You must have authority to act for the business, connect its Meta assets, and assign its staff and agents. Keep account information accurate and protect your credentials.`],
      ["WhatsApp connections", "Meta controls eligibility, permissions, templates, rates, and WhatsApp access. Coexistence allows an eligible business to continue using its WhatsApp Business app while using Cloud API on the same number. Availability depends on Meta’s approval and the account’s status. You are responsible for applicable Meta charges and any service charges shown before purchase."],
      ["Customer messaging and agents", "You are responsible for recipient permissions, notices, message content, templates, opt-out handling, and a clear route to human support. Configure agents for defined business tasks with appropriate oversight. Follow our Acceptable Use Policy and all applicable WhatsApp terms."],
      ["Suspension and ending service", "We may suspend access to protect users, respond to abuse, comply with law, or honor platform restrictions. You can stop using the service, disconnect the integration, and request deletion. Applicable charges and obligations incurred before termination remain due."],
      ["Availability and legal rights", "Availability depends in part on third-party platforms. Nothing in these terms limits rights that applicable law makes non-waivable. Material changes will be communicated through the service or account contact where required."],
    ],
  },
  "/acceptable-use": {
    title: "Acceptable use policy",
    sections: [
      ["Permission and opt-out", "Message people who gave you their number and permission to receive your messages. Identify your business, honor requests to stop or block messages, and maintain consent records. Prohibited uses include spam, impersonation, deceptive outreach, and unlawful or restricted commerce."],
      ["Templates and response window", "Use an approved template when initiating a conversation or messaging outside the 24-hour customer service window. The window runs from the customer’s most recent message. Follow Meta’s template category, content, and approval rules."],
      ["Automation and human support", "Offer a clear, direct human escalation path when automating replies. Use agents for specific workflows such as order support and appointment help. WhatsApp Business Solution terms restrict providing AI as the primary functionality, subject to Meta’s determination and applicable regional provisions. Do not use WhatsApp data, including data derived from it, to train or improve models through this service."],
      ["Protect data and accounts", "Use only authorized accounts and numbers. Limit data collection to the task, protect credentials, and follow the rules that apply to sensitive data and restricted categories. Report suspected misuse through support."],
    ],
  },
  "/data-processing": {
    title: "Business data processing terms",
    sections: [
      ["Roles and instructions", "The customer business determines the purpose of processing its WhatsApp conversations. Agentic Bot processes those conversations to provide the authorized messaging, support, routing, and handoff services for the duration of the connection. The affected people include the business’s contacts and staff. Data may include contact identifiers, messages, attachments, and delivery information."],
      ai, retention,
      ["Business instructions", "The business must have authority to share customer information, give appropriate notices and document any required permissions. Enabling automation instructs us to process relevant conversations for that workspace. Revoke authorization in Support agent to stop future AI processing."],
      ["Safeguards and providers", "Access to business data must be limited to authorized personnel bound by confidentiality. The service operator must apply appropriate safeguards, require equivalent written obligations of providers, and use legally required transfer safeguards. Business Solution Data may only be used on the customer’s instructions for the requested service."],
      ["Assistance and return or deletion", "The operator will assist the customer with applicable rights requests, notify it without undue delay of a personal data breach affecting its data, and make reasonable compliance information available. On termination or instruction, the operator will return or delete the data as applicable, subject to legal retention duties. The customer can use the contact or data deletion page to submit an instruction."],
    ],
  },
  "/data-deletion": {
    title: "Data deletion instructions",
    sections: [
      ["Request deletion", "Workspace owners can open Meta connections, enter the workspace name and select Delete workspace. This removes workspace membership, invitations, WhatsApp connection credentials, synced contacts and conversations from our application. Your login account and applicable billing records are handled separately. To request deletion of your login account or other data, open Settings → Privacy and data. Include the email associated with your workspace and the data you want deleted. If you cannot sign in, contact the operator below with the subject Data deletion request. Never include passwords, API tokens, one-time codes, or message transcripts."],
      ["Disconnect WhatsApp", "An administrator can open Meta connections → Disconnect WhatsApp and confirm the workspace name. In WhatsApp Business open Settings → Account → Business Platform → Disconnect Account. You can also review and revoke the integration’s access in your Meta business settings. Revoking access and deleting stored data are separate actions."],
      ["What happens next", "We verify the requester’s identity and authority, then review account data and any WhatsApp data held on behalf of the business. We confirm the outcome and identify any records we must retain for a lawful reason. For data held independently by the business you messaged, contact that business. For data held by Meta or WhatsApp, use their privacy controls."],
    ],
  },
  "/contact": {
    title: "Contact and support",
    sections: [
      ["Workspace support", "For setup and abuse reports, open Settings → Get Help. For privacy and deletion requests, open Settings → Privacy and data after signing in. Include the workspace email and enough detail to identify the issue. Keep passwords, tokens, and customer messages out of support requests."],
    ],
  },
  "/learn-more": {
    title: "How WhatsApp Coexistence works",
    sections: [
      ["Connect Meta and your number", "Use Meta Embedded Signup to authorize the business assets you manage. With an eligible Coexistence connection, the same WhatsApp Business app number can also use Cloud API. Review the data-sharing choices Meta presents during setup."],
      ["Before you continue", "Meta may charge for API messages. Sharing history can import up to six months of eligible individual chats. Group chats are excluded. Linked devices may need reconnecting, broadcast lists become read-only and individual chats lose disappearing messages, view-once media and live location."],
      ["Assign an agent", "Choose an agent for a defined business task, review the data it needs, and set a human handoff path. Test the workflow before enabling automated replies."],
      ["Manage access", "Review connected numbers, assignments, and permissions. Pause automation or remove access when a workflow ends. Use the data deletion instructions to request removal of stored records."],
    ],
  },
};

export function PublicLinks() {
  return (
    <nav aria-label="Policies and support" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
      {Object.entries(pages).map(([path, { title }]) => (
        <Link key={path} to={path} className="hover:underline">{title}</Link>
      ))}
    </nav>
  );
}

export function PublicPage({ path }) {
  const page = pages[path];
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-6xl px-6 py-10 sm:py-16">
        <header className="mb-8 flex items-center justify-between gap-4 text-sm">
          <Link to="/" className="font-semibold">Agentic Bot</Link>
          <nav className="flex flex-wrap justify-end gap-4 text-sm font-medium"><Link to="/about">About</Link><Link to="/contact">Contact</Link><Link to="/connections">Workspace</Link></nav>
        </header>
        {page ? <><h1 className="text-3xl font-semibold tracking-tight">{page.title}</h1>
          <p className="mt-2 text-sm text-slate-500">Updated 20 December 2026</p></> : <Home />}
        {page?.sections.map(([heading, body]) => (
          <section key={heading} className="mt-7 max-w-3xl">
            <h2 className="font-semibold">{heading}</h2>
            <p className="mt-2 leading-7 text-slate-600">{body}</p>
          </section>
        ))}
        {["/privacy-policy", "/contact", "/data-deletion", "/security", "/about", "/subprocessors"].includes(path) && (
          <section className="mt-7 space-y-2">
            <h2 className="font-semibold">Contact the operator</h2>
            {support && support !== contact && <p>Support <a className="underline" href={`mailto:${support}`}>{support}</a></p>}
            {env.VITE_BUSINESS_PHONE && <p>{env.VITE_BUSINESS_PHONE}</p>}
            {contact ? <a className="text-indigo-700 underline" href={`mailto:${contact}`}>{contact}</a> : <p className="text-slate-600"><Link to="/settings/help" className="text-indigo-700 underline">Open workspace support</Link>.</p>}
          </section>
        )}
        {["/terms-of-service", "/acceptable-use", "/learn-more"].includes(path) && (
          <div className="mt-8 flex flex-wrap gap-4 text-sm text-indigo-700">
            <a className="underline" href={messagingPolicy}>WhatsApp Business Messaging Policy</a>
            <a className="underline" href={solutionTerms}>WhatsApp Business Solution Terms</a>
            <a className="underline" href={coexistenceGuide}>Meta Coexistence guide</a>
          </div>
        )}
        <footer className="mt-12 border-t border-slate-200 pt-5 text-slate-600"><PublicLinks />
          <p className="mt-5">Agentic Bot · {operator}</p>
          {env.VITE_BUSINESS_ADDRESS && <address>{env.VITE_BUSINESS_ADDRESS}</address>}
        </footer>
      </div>
    </main>
  );
}


