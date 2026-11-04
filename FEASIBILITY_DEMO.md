# CIS Content Studio: feasibility demo (CIS 457)

Three apps that run together on one laptop for the Website channel:

| Folder | What | Tech | Port | Owner |
| --- | --- | --- | --- | --- |
| `frontend_demo/dashboard/` | Faculty and Approver dashboard | React + Vite, Material UI | 5173 | Victoria |
| `frontend_demo/news-site/` | Public Gannon CIS News website | React + Vite, hand-coded CSS | 5174 | Victoria |
| `backend_demo/backend/` | REST API, workflow, fact-check, Claude calls | Java 21, Spring Boot, PostgreSQL, PDFBox, Claude API | 8080 | Phurba (security: Jaeven, Pal) |
| `demo/` | Sample research paper and prompt-injection test PDF | | | |

## Run the whole system (4 terminals)

```bash
# 1. Backend (see backend_demo/backend/README.md for one-time setup: Java 21, Maven, PostgreSQL, API key)
cd backend_demo/backend && export ANTHROPIC_API_KEY=sk-ant-... && mvn spring-boot:run

# 2. Dashboard, connected to the backend
cd frontend_demo/dashboard && npm install && printf 'VITE_USE_MOCK=false\nVITE_API_URL=http://localhost:8080\n' > .env && npm run dev

# 3. CIS News website, connected to the backend
cd frontend_demo/news-site && npm install && cp .env.example .env && npm run dev
```

Open http://localhost:5173 (dashboard) and http://localhost:5174 (news site).
Each app also runs alone on sample data with `VITE_USE_MOCK=true`.

## The demo path

1. Sign in as faculty@gannon.edu (password + authenticator code).
2. New request → Website → guided questions → template → **Use the sample paper**.
3. Watch the System Trace: PDFBox reads it, the redaction filter removes the student ID and email, Claude finds the key facts. Confirm them.
4. Create my posts: PostgreSQL full-text search finds the faculty profile, Claude writes the article, the Java fact-check colors every sentence.
5. Edit text: change "2026" to "2025" and save. The sentence turns red and "Publish to CIS News" locks. Click "Use the date from my paper".
6. Click **Publish to CIS News**: the Published screen shows the CIS News preview, the SHA-256 fingerprint and the System Trace. There is no Approver step on the Website channel.
7. Refresh the CIS News site: the article is live.

The sample paper and its author, journal and results are fictional.
