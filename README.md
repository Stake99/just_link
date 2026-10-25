# JustLink

Tap-to-share for businesses. A service provider holds their phone to a client's phone. The client's phone opens the company profile (description, contact buttons, **Save contact**). When the client sends an enquiry, they get an instant WhatsApp reply: *"we'll get back to you as soon as possible"*. The wording depends on whether the provider is marked available.

```
apps/provider/   Expo app for the provider (profile, Share screen, enquiries inbox)
  modules/nfc-share/   Local Expo module: phone acts as an NFC tag (Android HCE / iOS CardSession)
apps/web/        Client profile page at /c/<slug> (Next.js static export → Firebase Hosting)
functions/       Cloud Functions: submitEnquiry, onEnquiryCreated, whatsappWebhook, vcard
firestore.rules  Security rules
```

## How the tap works

The tap carries a link: `https://<your-site>/c/<slug>`. Android phones and iPhone XS or newer read NFC links in the background, so **the client needs no app**.

| Provider phone | How it shares |
| --- | --- |
| Android with NFC | The phone itself acts as an NFC tag (HCE) while the Share screen is open. |
| iPhone | Apple only allows phone-as-NFC-tag with its HCE entitlement, which is limited by region and approved case by case. Until it's granted, write your link to an **NFC sticker or MagSafe NFC card** (NTAG215/216) on the back of the phone using **Write link to NFC sticker**. The client still taps phone to phone. |
| Any | **Show QR code** fallback. |

If Apple grants the HCE entitlement, set `"iosHce": true` for `./modules/nfc-share/app.plugin.js` in `apps/provider/app.json` and rebuild. The `CardSession` code is already in place. Without the entitlement it never runs (Apple's `CardSession()` crashes the app if the entitlement is missing).

## Setup

### 1. Firebase
1. Create a Firebase project on the **Blaze** plan (Cloud Functions require it). Enable **Firestore** and **Authentication → Email/Password**. Add a **Web app** and copy its config.
2. Put the project id in `.firebaserc`.
3. `npm i -g firebase-tools && firebase login`

### 2. WhatsApp Cloud API
1. In [Meta for Developers](https://developers.facebook.com/), create an app with the WhatsApp product. Note the **Phone number ID**, the **App secret**, and create a permanent **System User access token**.
2. In WhatsApp Manager, create a *Utility* template named `enquiry_received` (language `en`) with the body:
   `Hi {{1}}, thanks for contacting {{2}}. {{3}}`
   ({{1}} is the client name, {{2}} the company name, {{3}} the available or unavailable auto-reply text.)
3. Configure the functions:
   ```sh
   firebase functions:secrets:set WHATSAPP_TOKEN
   firebase functions:secrets:set WHATSAPP_APP_SECRET
   firebase functions:secrets:set WHATSAPP_VERIFY_TOKEN   # any random string you choose
   ```
   Create `functions/.env` with:
   ```
   WHATSAPP_PHONE_ID=123456789012345
   PUBLIC_BASE_URL=https://<project>.web.app
   ```
4. After deploying, set the webhook in Meta to `https://<region>-<project>.cloudfunctions.net/whatsappWebhook`, using the same verify token. Subscribe to `messages`.

### 3. Deploy backend + web page
```sh
cd functions && npm install && cd ..
cp apps/web/.env.example apps/web/.env.local   # fill in Firebase config + business WhatsApp number
cd apps/web && npm install && cd ../..
firebase deploy                                # rules, indexes, functions, hosting
```

### 4. Provider app
```sh
cd apps/provider
cp .env.example .env             # Firebase config + EXPO_PUBLIC_BASE_URL
npx eas-cli init                 # sets extra.eas.projectId (needed for push notifications)
npx expo run:android             # or: npx expo run:ios  (a dev build is required; Expo Go has no NFC)
```

## Local development
The emulators need Java 21 or newer. Android Studio's bundled JDK works: `export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"`.
```sh
firebase emulators:start                       # auth, firestore, functions, hosting
cd apps/web && NEXT_PUBLIC_USE_EMULATORS=1 npm run dev   # open http://localhost:3000/c?s=<slug>
```
In the emulator, WhatsApp sends fail and are logged, unless you provide real credentials in `functions/.secret.local`.

Tests: `cd functions && npm test`.

## Testing on real phones
- Android provider, Share tab open: tap it against an iPhone and an Android phone. A notification appears and opens the profile.
- iPhone provider: write a sticker, then tap it against both kinds of phone.
- Send an enquiry from the profile page. The WhatsApp auto-reply arrives and the provider gets a push notification. Toggle **Unavailable** and confirm the reply wording changes.
- Tap the **WhatsApp** button on the profile page and send the prefilled message: one auto-reply is sent per client per 24h.
- **Save contact** imports correctly into iOS Contacts and Google Contacts.
