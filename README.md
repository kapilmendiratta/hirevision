# Hirevision

An app for recruitment agencies that find candidates on Naukri.com. It follows each job from the client's requirement to the end of the replacement cover: requirement, resume import, call, CV to client, interview, offer, joining, invoice, payment and free replacement.

## Put it online

You need a GitHub account and a Vercel account.

1. **GitHub.** Make a new **private** repository. Choose "uploading an existing file", then drag in everything *inside* this folder, not the folder itself. `package.json` must be at the top level. Choose "Commit changes".
2. **Vercel.** Choose Add New, then Project. Pick your team, import the repository, and add one environment variable before you deploy:
   - `SETUP_CODE`: a secret of your own, at least 12 characters. The app asks for it once.
   Then choose Deploy. The app opens with "Connect a database". That is expected.
3. **Database.** In the Vercel project, open Storage, create a **Neon** database in the **Singapore** region, and connect it to this project. Vercel adds `DATABASE_URL` for you.
4. **Deploy again.** Open Deployments, then the menu on the latest one, and choose Redeploy. This makes the tables.
5. **First sign-in.** Open the app's address. Enter your setup code and make the owner's account.
6. **Settings.** Add your agency's address, GSTIN and bank details, then add your team.

After that, every change you commit on GitHub goes online by itself.

## Good to know

- **Naukri.com:** the app never signs in to Naukri or copies resumes from it. Your team searches there and adds the files it downloads (`.xlsx`, `.csv`, PDF or Word).
- **Messages:** the app does not send email or WhatsApp itself. Its buttons open a written message in your own mail app or WhatsApp.
- **Reminders** show on the Today page. None are sent.
- **Contract terms** are set for each client: fee, invoice day, days to pay, days of cover, and whether the cover starts again for a replacement.
- **Files** can be up to 4 MB each. They are stored in the database.
- **Privacy:** the app holds personal details. Keep the repository private, give each person their own sign-in, and never put real data in the code.
- **Tax:** have your accountant check the first invoice.

## Run it on a computer

Needs Node.js 22 or later and PostgreSQL. Copy `.env.example` to `.env`, fill it in, then:

    npm install
    node --env-file=.env scripts/migrate.mjs
    npm run dev

`npm test` checks the date, fee, GST, cover and import rules.

## Where things are

| Folder | What it holds |
| --- | --- |
| `app/(app)` | The pages |
| `app/actions` | Everything that changes data, with its role check |
| `lib/rules.js` | Fee, GST and cover rules |
| `lib/access.js` | What each role may do |
| `db` | The database tables. To change them, add a new numbered file |
