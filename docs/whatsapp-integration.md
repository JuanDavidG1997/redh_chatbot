# WhatsApp Integration — Steps to Go Live

## Prerequisites

- A **Meta Developer account**: https://developers.facebook.com
- A **WhatsApp Business Account (WABA)** with a test phone number (Meta provides one for free)
- A server with a public HTTPS URL (or ngrok for local testing)
- Your **Anthropic API key**

---

## 1. Create a Meta App

1. Go to https://developers.facebook.com/apps and click **Create App**.
2. Choose **Business** as the app type.
3. Add the **WhatsApp** product to your app.
4. Meta will provision a **test phone number** and a **Phone Number ID** — save both.
5. Generate a **temporary access token** (valid 24 h) from the WhatsApp > API Setup page, or create a **System User token** for permanent use (recommended for production).

---

## 2. Fill in `.env`

Copy `.env.example` to `.env` and fill in every value:

```env
ANTHROPIC_API_KEY=sk-ant-...
WHATSAPP_TOKEN=<your permanent or temporary Meta token>
WHATSAPP_PHONE_NUMBER_ID=<Phone Number ID from Meta dashboard>
WHATSAPP_VERIFY_TOKEN=<any string you invent — used to verify the webhook>
PORT=3000
```

Optional overrides (defaults shown):
```env
AI_MODEL=claude-haiku-4-5-20251001
AI_TEMPERATURE=0.3
PROMPT_FILE=prompts/system.md
```

---

## 3. Local Testing with ngrok

### 3a. Start the bot
```bash
bun run src/index.ts
```
or via Docker:
```bash
docker compose up --build
```

### 3b. Expose it publicly
```bash
ngrok http 3000
```
Copy the `https://` forwarding URL (e.g. `https://abc123.ngrok.io`).

### 3c. Register the webhook in Meta
1. In your app dashboard: **WhatsApp > Configuration > Webhook**.
2. Click **Edit** and enter:
   - **Callback URL**: `https://abc123.ngrok.io/webhook`
   - **Verify token**: the value you set in `WHATSAPP_VERIFY_TOKEN`
3. Click **Verify and Save** — Meta will send a GET request that the bot handles automatically.
4. Under **Webhook fields**, subscribe to **messages**.

### 3d. Add a test recipient
In **WhatsApp > API Setup**, add your personal phone number to the allowed recipients list (required while the app is in Development mode).

### 3e. Send a message
Message your test number from WhatsApp and the bot should respond.

---

## 4. User Tips to Share

- **Share location**: Tap the clip (📎) → Location → Send Your Current Location. This is the most accurate way.
- **Type an address**: Always include the city name for reliable geocoding, e.g. `Carrera 57 # 159-11, Bogotá`. Without a city, results may be inaccurate.
- **Choose a result**: After the bot lists 3 options, reply `1`, `2`, or `3` to receive a map pin.

---

## 5. Go to Production

### 5a. Deploy the container
The repo ships a `Dockerfile` and `docker-compose.yml`. Any VPS or cloud service that runs Docker works. Minimum: 512 MB RAM.

Recommended providers: Railway, Render, Fly.io, DigitalOcean App Platform, AWS Lightsail.

```bash
# On your server
git clone <repo>
cp .env.example .env   # fill in values
docker compose up -d
```

### 5b. HTTPS
The server speaks plain HTTP. Put it behind a reverse proxy (nginx + Let's Encrypt, Caddy, or use a platform that handles TLS automatically).

### 5c. Point the webhook at your production URL
Update the webhook URL in the Meta dashboard to your production domain (e.g. `https://chatbot.turedh.com/webhook`). The verify token stays the same.

### 5d. Get a permanent System User token
Temporary tokens expire in 24 hours. In **Business Settings > System Users**, create a system user, assign it to your app with `whatsapp_business_messaging` permission, and generate a token with no expiry.

### 5e. Submit your app for review (optional, but needed for real users)
While in **Development** mode only approved test numbers can message the bot. To open it to all users, submit the app for Meta review and request the `whatsapp_business_messaging` permission. This requires a privacy policy URL and a brief description of the use case.

---

## 6. Checklist Before Going Live

- [ ] `.env` filled with production values (permanent token, correct phone number ID)
- [ ] Server running behind HTTPS
- [ ] Webhook registered and verified in Meta dashboard
- [ ] `messages` webhook field subscribed
- [ ] Test end-to-end: text message → bot responds; location pin → bot saves it; `1`/`2`/`3` → bot sends map pin
- [ ] System User token generated (no expiry)
- [ ] App submitted for Meta review if you need non-test recipients

---

## 7. Useful Links

| Resource | URL |
|---|---|
| Meta for Developers | https://developers.facebook.com |
| WhatsApp Cloud API docs | https://developers.facebook.com/docs/whatsapp/cloud-api |
| Webhook setup guide | https://developers.facebook.com/docs/whatsapp/cloud-api/guides/set-up-webhooks |
| System User token guide | https://developers.facebook.com/docs/whatsapp/business-management-api/get-started |
| ngrok | https://ngrok.com |
