# WhatsApp Coexistence App Review

Agentic Bot uses the existing Studio workspace and Google/OTP sign-in. Each Studio can connect one WhatsApp Business app number with Meta Embedded Signup v5. A Studio admin manages the connection and agent. Active team members with write access can reply or record consent. Only the Studio owner can delete the workspace.

## Configure the Meta app

1. In the installed WhatsApp product, use a Facebook Login for Business Embedded Signup configuration for WhatsApp. Add the frontend HTTPS domain and allowed OAuth redirect URLs in the Meta dashboard. Set `META_WHATSAPP_CONFIG_ID`, `META_WHATSAPP_APP_ID`, and `META_WHATSAPP_APP_SECRET` in the backend environment.
2. Generate `META_WHATSAPP_TOKEN_KEY` using `openssl rand -hex 32`. Store it with your deployment secrets. Set a separate random `META_WHATSAPP_VERIFY_TOKEN` and enter the same value in the Meta webhook configuration.
3. Point Meta at `https://<api-domain>/webhook` and subscribe the WhatsApp Business Account object to `messages`, `account_update`, `history`, `smb_app_state_sync`, and `smb_message_echoes`.
4. Set `VITE_API_URL` to `https://<api-domain>/api` and the backend `CORS_ORIGIN` to the frontend HTTPS origin. Deploy the front end with SPA fallbacks and popup-compatible headers. Route Socket.IO traffic to the API. Configure a shared Socket.IO adapter if API replicas need immediate cross-replica refresh. Connected clients also refresh periodically.
5. Populate `VITE_POLICY_OPERATOR_NAME` and `VITE_POLICY_CONTACT_EMAIL` and confirm policies reflect actual retention, processors, deletion handling, and backup expiry. Use the public HTTPS `/privacy-policy` and `/data-deletion` URLs in the dashboard where Meta offers the deletion-instructions option. Login account and other data deletion requests go through the support channel.
6. Complete Meta's Tech Provider access verification and request Advanced Access for the permissions used, including `whatsapp_business_management` and `whatsapp_business_messaging`. Follow the Tech Provider onboarding instructions for any applicable customer payment setup in WhatsApp Manager. Supply reviewer credentials for a test Studio and a recording that demonstrates the permissions being requested.

[Meta Tech Providers](https://developers.facebook.com/docs/development/release/tech-providers/) · [Onboard as a Tech Provider](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-customers-as-a-tech-provider) · [Embedded Signup v5](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/version-5) · [Coexistence](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users/)

## Reviewer walkthrough

- Sign in as a Studio admin and open **Meta connections**. Complete signup with an eligible test business number. Verify the number appears and the contact/history requests start. Keep the Business app open during sync. Use **Resume setup or sync** if setup was interrupted. Meta's sync requests are one-time requests with a 24-hour initiation window.
- Send the test number a text message and verify it appears in **Inbox**. Reply in the open customer service window. Reply from the WhatsApp Business app too and verify the inbox mirrors it and pauses automation for that contact.
- To demonstrate the agent, configure the optional `WHATSAPP_AI_API_KEY` and `WHATSAPP_AI_MODEL` environment variables for Anthropic. Enable the agent with business facts and test a support question, a human handoff, and STOP. Keep the workflow scoped to the business and confirm the processor terms, retention, and permitted use before sending production conversations.
- In **Templates**, draft or enter a body-only template, submit it to Meta, and refresh status. In **Inbox**, choose the test contact and record their consent. Send the approved template and verify that opt-out prevents further sends. Test out-of-window free-form rejection.
- Use a disposable Studio to verify owner-only workspace deletion. Disconnect under **WhatsApp Business → Settings → Account → Business Platform** to revoke Cloud API use on Meta's side. In **Meta connections**, confirm using the workspace name. Verify the workspace and its locally stored WhatsApp credentials, chats, events and contacts are deleted. The app attempts to unsubscribe from WhatsApp webhooks during deletion. Sign-in accounts and billing records are separate.
- Set up and exercise production backup retention and recovery, alerting for exhausted webhook retries, and the public support/deletion request process before onboarding real clients.

[WhatsApp Business Messaging Policy](https://business.whatsapp.com/policy) · [WhatsApp Business Terms](https://www.whatsapp.com/legal/meta-terms-whatsapp-business) · [Meta public app requirements](https://developers.facebook.com/docs/fundraiser-api/create-an-app/)
