# WhatsApp review preparation

## Deployment

1. Set the public variables in frontend/.env.example in the frontend build environment. Use the registered operator and monitored privacy inbox. Include provider legal names and locations as appropriate. Describe the actual retention rules, including backup expiry, in VITE_RETENTION_NOTICE. Never put secrets in VITE variables.
2. Run `npm run check:public` in frontend. This is a project readiness check. It does not validate Meta approval or the completeness of your disclosures. Check optional support, address, payment and phone fields manually.
3. Deploy frontend and backend together. The authorization version in WhatsAppWorkspace.jsx must match whatsappPrivacy.js. Update both and the public policy date when changing the accepted terms. Existing connections retain manual access. Administrators need to authorize AI in Support agent before any AI requests resume.
4. Leave the backend retention variables blank until the business approves a deletion schedule. Setting either to positive whole days enables permanent daily cleanup at 03:15 India time. Message age starts at local ingestion. Contact cleanup excludes handoffs, recorded consent decisions and contacts with messages. Backup expiry is managed outside this job.
5. Test direct HTTPS navigation and refresh while logged out on /, /about, /privacy-policy, /terms-of-service, /data-processing, /data-sharing, /data-deletion, /contact, /subprocessors, /security, /acceptable-use and /learn-more. Check the public mailbox can receive and respond to a deletion request.

## Reviewer exercise

Use a dedicated Studio and a separate sign-in account that the reviewer can access independently. Do not share personal credentials, add OTP bypasses or use production customer data. Test with a clean browser.

- Open Meta connections and check the authorization choices and links. Connect an eligible test number when available. Verify both sharing and declining history.
- Show a message sent through Inbox and received by a test recipient. Show a template created and submitted to Meta. If customer signup is unavailable, follow the alternative recordings in [Meta's Tech Provider guide](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/get-started-for-tech-providers/).
- Verify an administrator can authorize AI drafting separately from automatic replies. Revoke authorization and confirm manual messaging still works. Test opt-out and handoff.
- In Settings → Privacy and data submit a deletion ticket. Verify identity and workspace authority before processing. Track completion through support and explain any retained records.
- Disconnect locally. Check Meta-side revocation in WhatsApp Business separately. Only exercise owner workspace deletion on a disposable Studio.
