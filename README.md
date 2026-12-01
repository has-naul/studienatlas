# Studienatlas — German CS & Tech Master’s Finder

Interactive explorer for **283 English-taught German Computer Science & Tech Master’s programmes** across **109 German universities**. Compare deadlines, application portals, VPD & NC status, minimum GPA & subject ECTS requirements, entrance exams/interviews, tuition/fees, application fees, and 2027 QS/THE rankings side by side.

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
npm run preview
```

## Deploying to GitHub Pages

This repository includes an automated GitHub Actions workflow (`.github/workflows/deploy.yml`) that builds `dist/` and publishes it to GitHub Pages on every push to `main`.

1. Push this directory to a new GitHub repository on branch `main`.
2. In GitHub, go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. *(Optional — enable email delivery for "Suggest program" & "Report issue")* In **Settings → Secrets and variables → Actions**:
   - Add a **Secret** `VITE_WEB3FORMS_ACCESS_KEY` (free key from [web3forms.com](https://web3forms.com/)) **or** `VITE_FORMSPREE_ENDPOINT`, and/or
   - Add a **Variable** `VITE_OWNER_EMAIL` for the fallback `mailto:` address.
4. Push a commit (or re-run the **Deploy Studienatlas to GitHub Pages** workflow) and your live site will be published at `https://<your-username>.github.io/<repo-name>/`.
