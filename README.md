# ACD Bittu Hospital & Lab Cloud — V24

ACD Bittu Hospital & Lab Cloud is a browser-based hospital/laboratory management application with cloud-backed multi-lab access, offline support, and installable PWA support.

## Main features

- Patient registration and test entry
- Reports, billing, and sample tracking
- Hospital and laboratory workflows
- Multi-lab administration with Lab Admin and Super Admin roles
- Subscription and Razorpay payment workflow
- Offline session support and queued data synchronization
- Inventory management with cloud synchronization
- Printable reports and configurable print layout
- Installable Progressive Web App (PWA)

> Feature availability can depend on the account role, lab configuration, subscription, and backend setup.

## Project files

| File | Purpose |
|---|---|
| `index.html` | Sign-in, account registration, role selection, and subscription entry |
| `dashboard.html` | Main hospital/lab application |
| `offline-db.js` | IndexedDB storage and offline synchronization queue |
| `platform-mode.js` | Hospital/lab platform mode handling |
| `print-report.js` | Report printing logic |
| `print-report.css` | Report print styles |
| `subscription.html` | Subscription-related page |
| `verify.html` | Verification page |
| `sw.js` | Service worker and offline asset caching |
| `manifest.webmanifest` | PWA name, icons, and install metadata |
| `01_SUPABASE_HOSPITAL_LAB_UPGRADE.sql` | Database upgrade SQL for the V24 schema/policies |

## Requirements

- A modern browser (Chrome or Edge recommended).
- Hosting over **HTTPS**. Service workers and PWA installation require a secure context (localhost is suitable for local development).
- The configured Supabase project and required database objects.
- Any backend Edge Functions and payment-provider configuration used by the application.

## Deployment

1. Extract the project files.
2. Upload the application files to the root of your HTTPS static hosting site, preserving their relative paths.
3. Ensure the host serves `index.html` as the default page and does not block JavaScript, CSS, JSON, or web-manifest files.
4. Open the site in a supported browser and sign in with an account already configured in the backend.
5. To install the app, use the browser's **Install app** option (Chrome/Edge) or **Add to Home Screen** on supported mobile browsers.

Do not open the hosted app through an insecure HTTP URL. PWA installation and service-worker caching may not work correctly without HTTPS.

## Supabase setup and database upgrade

The frontend is configured to connect to the Supabase project embedded in the application source. The SQL file in this package is an upgrade script; it is not automatically executed by uploading the website.

1. Back up the database before making schema or policy changes.
2. Review `01_SUPABASE_HOSPITAL_LAB_UPGRADE.sql`.
3. In the Supabase Dashboard, open the SQL Editor for the intended project.
4. Run the reviewed SQL migration in that project.
5. Check the SQL execution results and verify the required tables, functions, indexes, and Row Level Security (RLS) policies.
6. Test access with the intended Super Admin and Lab Admin roles.

**Important:** Do not run the upgrade against a production database without a backup and review. Confirm that the SQL matches the current schema and existing policies first. The V24 SQL file is supplied for manual execution; this project package does not apply it to Supabase automatically.

The browser application should use only the Supabase publishable/anon key with correctly configured RLS. **Never put a Supabase `service_role` key or other server secret in HTML or JavaScript files.**

## Offline use and synchronization

- The app uses browser storage (including IndexedDB) for offline data and queued synchronization.
- When connectivity returns, queued changes can be synchronized with the cloud backend.
- Keep the same browser profile and device data while offline changes are waiting to sync.
- Do not clear browser site data, IndexedDB, or application storage until pending offline records have synchronized.
- Sign in online periodically so the application can refresh its session and synchronize pending work.

Offline behavior depends on the browser, available storage, user session, and network state. Offline mode is not a substitute for regular backups.

## Inventory

The V24 application includes inventory synchronization with the `hospital_inventory` backend table. Confirm that the database upgrade has been reviewed and applied, and test inventory add, adjustment, and delete operations using an authorized lab account before production use.

## Payment and subscription configuration

The application includes a Razorpay subscription/payment flow that calls backend functions such as:

- `razorpay-create-order`
- `razorpay-verify-payment`

These functions and their provider credentials must be configured securely in the Supabase project. Keep Razorpay secret credentials on the server side (for example, in Edge Function secrets); never add secret credentials to client-side files. Test payments in the provider's test mode before enabling live payments.

## Updating an existing deployment

1. Back up the currently deployed files and database.
2. Upload the new V24 application files, keeping filenames and folder structure unchanged.
3. Ensure the browser receives the updated `sw.js` and new cache version.
4. Close and reopen the app, then refresh it. If an old interface remains, close installed app windows and reload the site so the service worker can update.
5. Test login, role access, patient workflows, reports/printing, inventory, subscription flow, and offline synchronization.

Avoid deleting browser storage as a routine update step: it may contain offline records waiting to sync.

## V24 maintenance notes

V24 includes improvements to offline IndexedDB transaction handling and queue synchronization, inventory cloud synchronization, service-worker cache versioning, and the supplied Supabase upgrade SQL. Review the SQL migration separately; uploading the frontend does not apply database changes.

## Security and operational checklist

- Use HTTPS.
- Keep Supabase RLS enabled and verify tenant/lab isolation.
- Never expose service-role keys, payment secrets, or other server credentials in frontend files.
- Use strong account passwords and restrict Super Admin access.
- Back up the database regularly.
- Test changes with a non-production account before rollout.
- Verify pending offline changes have synchronized before clearing browser data or changing devices.

## Support / troubleshooting

- **Blank or outdated page:** hard-refresh the site and check that all project files were uploaded.
- **Login or permission error:** verify the Supabase project configuration, account status, membership, and RLS policies.
- **PWA install option missing:** use HTTPS and a supported browser; confirm the manifest and service worker load successfully.
- **Offline records not syncing:** reconnect to the internet, reopen the app, keep the same browser profile, and check for backend permission or network errors.
- **Print layout issue:** check browser print settings and the configured report layout.

---

**Version:** V24  
**Project:** ACD Bittu Hospital & Lab Cloud  
**Documentation:** This README describes the files and workflows included in the V24 project package. Backend configuration and production credentials must be verified in the target environment.
